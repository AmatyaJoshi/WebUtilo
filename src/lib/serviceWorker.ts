import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { TOOL_MODULE_LOADERS, warmAllToolModules } from '../tools/registry';

const TOOL_LOGIC_CACHE_NAME = 'webutilo-tool-logic-v1';
const UPDATE_INTERVAL_MS = 60 * 60 * 1000;

export interface ServiceWorkerState {
  isSupported: boolean;
  isRegistered: boolean;
  isOfflineReady: boolean;
  updateAvailable: boolean;
  isCachingTools: boolean;
  cachedModules: number;
  totalModules: number;
}

const initialState: ServiceWorkerState = {
  isSupported: typeof window !== 'undefined' && 'serviceWorker' in navigator,
  isRegistered: false,
  isOfflineReady: false,
  updateAvailable: false,
  isCachingTools: false,
  cachedModules: 0,
  totalModules: TOOL_MODULE_LOADERS.length,
};

let state: ServiceWorkerState = { ...initialState };
let initialized = false;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let warmPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(patch: Partial<ServiceWorkerState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ServiceWorkerState {
  return state;
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

function shouldAutoWarmOnIdle(): boolean {
  if (typeof navigator === 'undefined' || !navigator.onLine) return false;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (conn?.saveData) return false;
  if (conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') return false;
  return true;
}

function scheduleIdleTask(cb: () => void, timeoutMs = 4500) {
  if (typeof window === 'undefined') return;
  const win = window as Window & {
    requestIdleCallback?: (handler: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(cb, { timeout: timeoutMs });
  } else {
    window.setTimeout(cb, 2500);
  }
}

async function cachePdfWorkerScript(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const pdfHelper = await import('../tools/pdfHelper');
    const workerUrl = pdfHelper.pdfjsLib.GlobalWorkerOptions.workerSrc;
    if (!workerUrl) return;
    const cache = await caches.open(TOOL_LOGIC_CACHE_NAME);
    const existing = await cache.match(workerUrl);
    if (!existing) {
      const response = await fetch(workerUrl, { credentials: 'same-origin' });
      if (response.ok) {
        await cache.put(workerUrl, response.clone());
      }
    }
  } catch {
    // Non-fatal: PDF worker is also precached by Workbox in production builds
  }
}

/**
 * Warms all 7 lazy-loaded tool bundles (43 utilities) and the PDF.js worker script
 * so every tool executes reliably even if the user disconnects before visiting it.
 */
export async function warmOfflineToolCache(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!navigator.onLine) return;
  if (!force && state.cachedModules >= state.totalModules) return;
  if (warmPromise) return warmPromise;

  emit({ isCachingTools: true });

  warmPromise = (async () => {
    try {
      const result = await warmAllToolModules((loaded, total) => {
        emit({ cachedModules: loaded, totalModules: total });
      });
      await cachePdfWorkerScript();
      emit({
        cachedModules: result.loaded,
        totalModules: result.total,
        isOfflineReady: state.isOfflineReady || result.loaded === result.total,
      });
    } finally {
      emit({ isCachingTools: false });
      warmPromise = null;
    }
  })();

  return warmPromise;
}

/**
 * Registers the Workbox service worker once and kicks off low-priority idle warming
 * for offline tool execution.
 */
export function initServiceWorker(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (!('serviceWorker' in navigator)) {
    emit({ isSupported: false });
    return;
  }

  try {
    updateSWFn = registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        emit({ isRegistered: true });

        if (registration) {
          // Periodically check for updated tool bundles while online
          window.setInterval(() => {
            if (navigator.onLine && !registration.installing) {
              registration.update().catch(() => {});
            }
          }, UPDATE_INTERVAL_MS);
        }

        if (shouldAutoWarmOnIdle()) {
          scheduleIdleTask(() => {
            void warmOfflineToolCache(false);
          });
        }
      },
      onOfflineReady() {
        emit({ isOfflineReady: true, isRegistered: true });
      },
      onNeedRefresh() {
        emit({ updateAvailable: true });
      },
      onRegisterError() {
        // Keep app fully functional even in restricted iframe contexts
      },
    });
  } catch {
    // Graceful fallback if SW registration is blocked by browser privacy settings
  }
}

export async function applyServiceWorkerUpdate(): Promise<void> {
  if (updateSWFn) {
    await updateSWFn(true);
  } else if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

export function dismissServiceWorkerUpdate(): void {
  emit({ updateAvailable: false });
}

export function useServiceWorkerState(): ServiceWorkerState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
