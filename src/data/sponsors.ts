import type { SupportedCurrency } from './proPlans.ts';

export interface SponsorCreative {
  campaignId?: string;
  brandName: string;
  tagline: string;
  logoText?: string;
  logoUrl?: string;
  accentColor?: string;
  destinationUrl: string; // Automatically tagged with ?ref=webutilo
  ctaLabel?: string;
  activeUntil?: string;
}

export interface SponsorFrame {
  id: string;
  number: string; // 'TOP' | '01'..'08'
  tier: 'banner' | 'featured' | 'standard';
  priceUsd: number;
  priceInr: number;
  priceUsdMinor?: number;
  priceInrMinor?: number;
  sponsor?: SponsorCreative;
}

export const OWNER_SPONSOR_EMAIL = 'workwithamatya@gmail.com';

export const TOP_BANNER_FRAME: SponsorFrame = {
  id: 'frame-top',
  number: 'TOP',
  tier: 'banner',
  priceUsd: 49,
  priceInr: 3499,
};

/**
 * 1 Full-Width Top Banner Frame ($49 USD) + 8 Standard Sponsor Frames ($15 first month USD).
 * Live availability, approved sponsor creative, and pricing are synced from /api/sponsors
 * and configurable anytime inside the /admin dashboard.
 */
export const SPONSOR_FRAMES: SponsorFrame[] = [
  TOP_BANNER_FRAME,
  { id: 'frame-01', number: '01', tier: 'featured', priceUsd: 15, priceInr: 1299 },
  { id: 'frame-02', number: '02', tier: 'featured', priceUsd: 15, priceInr: 1299 },
  { id: 'frame-03', number: '03', tier: 'featured', priceUsd: 15, priceInr: 1299 },
  { id: 'frame-04', number: '04', tier: 'featured', priceUsd: 15, priceInr: 1299 },
  { id: 'frame-05', number: '05', tier: 'featured', priceUsd: 15, priceInr: 1299 },
  { id: 'frame-06', number: '06', tier: 'featured', priceUsd: 15, priceInr: 1299 },
  { id: 'frame-07', number: '07', tier: 'featured', priceUsd: 15, priceInr: 1299 },
  { id: 'frame-08', number: '08', tier: 'featured', priceUsd: 15, priceInr: 1299 },
];

export function formatFramePrice(frame: SponsorFrame, currency: SupportedCurrency = 'USD'): string {
  if (currency === 'INR') return `₹${Math.round(frame.priceInr).toLocaleString('en-IN')}/mo INR`;
  return `$${frame.priceUsd}/mo ${currency === 'USD' ? 'USD' : currency}`;
}

export function formatFramePriceShort(frame: SponsorFrame, currency: SupportedCurrency = 'USD'): string {
  if (currency === 'INR') return `₹${Math.round(frame.priceInr).toLocaleString('en-IN')} first month`;
  return `$${frame.priceUsd} first month`;
}

export function appendReferralParam(url: string): string {
  try {
    const parsed = new URL(url);
    if (!parsed.searchParams.has('ref')) {
      parsed.searchParams.set('ref', 'webutilo');
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * Picks 2 standard frames to display alongside a tool workbench while users process files.
 * Prioritizes approved active sponsors first, then deterministically rotates across the 8 frames.
 */
export function getToolSponsorPair(
  slug: string,
  frames: SponsorFrame[] = SPONSOR_FRAMES
): [SponsorFrame, SponsorFrame] {
  const standardOnly = frames.filter((f) => f.id !== 'frame-top');
  const fallbackStandard = SPONSOR_FRAMES.filter((f) => f.id !== 'frame-top');
  const pool = standardOnly.length >= 2 ? standardOnly : fallbackStandard;
  const filled = pool.filter((f) => Boolean(f.sponsor));

  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = ((hash * 31 + slug.charCodeAt(i)) >>> 0);
  }

  if (filled.length >= 2) {
    return [filled[hash % filled.length], filled[(hash + 1) % filled.length]];
  }
  if (filled.length === 1) {
    const open = pool.filter((f) => !f.sponsor);
    return [filled[0], open[hash % open.length] || pool[0]];
  }

  const idxA = hash % pool.length;
  const idxB = (idxA + 1) % pool.length;
  return [pool[idxA], pool[idxB]];
}
