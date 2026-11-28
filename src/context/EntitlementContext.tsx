import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { SupportedCurrency } from '../data/proPlans';
import { SPONSOR_FRAMES, type SponsorFrame } from '../data/sponsors';

export interface ActiveEntitlement {
  id: string;
  provider: 'dodo' | 'stripe';
  planId: string;
  planName: string;
  entitlementType: 'pass' | 'subscription' | 'one_time' | 'credits';
  status: string;
  active: boolean;
  creditsBalance: number;
  creditsTotal: number;
  expiresAt: string | null;
  licenseKeyPreview: string;
  customerEmail: string;
  deviceCount: number;
}

interface EntitlementContextValue {
  currency: SupportedCurrency;
  setCurrency: (c: SupportedCurrency) => void;
  entitlement: ActiveEntitlement | null;
  activeRecoveryKey: string | null;
  isPro: boolean;
  sponsorFrames: SponsorFrame[];
  refreshSponsors: () => Promise<void>;
  activateByKey: (rawKey: string) => Promise<{ ok: boolean; error?: string }>;
  clearEntitlement: () => void;
}

const EntitlementContext = createContext<EntitlementContextValue | null>(null);

const KEY_STORAGE = 'webutilo_pro_recovery_key';
const DEVICE_STORAGE = 'webutilo_device_id';
const CURRENCY_STORAGE = 'webutilo_currency_v2';

function readStorageWithLegacy(nextKey: string, legacyKey: string): string | null {
  try {
    const current = localStorage.getItem(nextKey);
    if (current !== null) return current;
    const legacy = localStorage.getItem(legacyKey);
    if (legacy !== null) {
      localStorage.setItem(nextKey, legacy);
      return legacy;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function detectDefaultCurrency(): SupportedCurrency {
  const saved = readStorageWithLegacy(CURRENCY_STORAGE, 'toolivo_currency_v2') as SupportedCurrency | null;
  if (saved && ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD'].includes(saved)) {
    return saved;
  }
  return 'USD';
}

function getOrCreateDeviceId(): string {
  try {
    let id = readStorageWithLegacy(DEVICE_STORAGE, 'toolivo_device_id');
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(DEVICE_STORAGE, id);
    }
    return id;
  } catch {
    return 'dev_ephemeral';
  }
}

export const EntitlementProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currency, setCurrencyState] = useState<SupportedCurrency>(detectDefaultCurrency);
  const [entitlement, setEntitlement] = useState<ActiveEntitlement | null>(null);
  const [activeRecoveryKey, setActiveRecoveryKey] = useState<string | null>(() =>
    readStorageWithLegacy(KEY_STORAGE, 'toolivo_pro_recovery_key')
  );
  const [sponsorFrames, setSponsorFrames] = useState<SponsorFrame[]>(SPONSOR_FRAMES);

  const setCurrency = useCallback((next: SupportedCurrency) => {
    setCurrencyState(next);
    try {
      localStorage.setItem(CURRENCY_STORAGE, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const refreshSponsors = useCallback(async () => {
    try {
      const res = await fetch('/api/sponsors');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.frames) && data.frames.length > 0) {
        setSponsorFrames(data.frames);
      }
    } catch {
      // Keep default frames if offline
    }
  }, []);

  const activateByKey = useCallback(async (rawKey: string) => {
    const cleaned = rawKey.trim().toUpperCase();
    if (!cleaned) return { ok: false, error: 'Enter a recovery key.' };

    try {
      const res = await fetch('/api/pro/entitlement/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey: cleaned,
          deviceId: getOrCreateDeviceId(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.active || !data.entitlement) {
        return { ok: false, error: data.error || 'Key is not active.' };
      }

      setEntitlement(data.entitlement);
      setActiveRecoveryKey(cleaned);
      try {
        localStorage.setItem(KEY_STORAGE, cleaned);
      } catch {
        // Ignore storage errors
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not reach license server. Check your connection.' };
    }
  }, []);

  const clearEntitlement = useCallback(() => {
    setEntitlement(null);
    setActiveRecoveryKey(null);
    try {
      localStorage.removeItem(KEY_STORAGE);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Revalidate saved recovery key & fetch live sponsor frames on mount
  useEffect(() => {
    refreshSponsors();
    let savedKey: string | null = null;
    try {
      savedKey = localStorage.getItem(KEY_STORAGE);
    } catch {
      savedKey = null;
    }
    if (savedKey) {
      activateByKey(savedKey).then((res) => {
        if (!res.ok) {
          try {
            localStorage.removeItem(KEY_STORAGE);
          } catch {
            // Ignore
          }
          setActiveRecoveryKey(null);
        }
      });
    }
  }, [activateByKey, refreshSponsors]);

  return (
    <EntitlementContext.Provider
      value={{
        currency,
        setCurrency,
        entitlement,
        activeRecoveryKey,
        isPro: Boolean(entitlement?.active),
        sponsorFrames,
        refreshSponsors,
        activateByKey,
        clearEntitlement,
      }}
    >
      {children}
    </EntitlementContext.Provider>
  );
};

export function useEntitlement(): EntitlementContextValue {
  const ctx = useContext(EntitlementContext);
  if (!ctx) {
    throw new Error('useEntitlement must be used inside EntitlementProvider');
  }
  return ctx;
}
