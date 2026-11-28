export type SupportedCurrency = 'USD' | 'INR' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'SGD';

export type PlanKind = 'pass' | 'subscription' | 'one_time' | 'credits';

export interface ProPlan {
  id: string;
  kind: PlanKind;
  name: string;
  targetAudience: string;
  subLabel: string;
  priceUsd: number;
  priceInr: number;
  priceUsdMinor?: number;
  priceInrMinor?: number;
  billingInterval: 'month' | 'year' | null;
  durationDays: number | null;
  creditsGranted: number;
  featured?: boolean;
  active?: boolean;
  highlights: string[];
}

export const CURRENCY_OPTIONS: {
  code: SupportedCurrency;
  symbol: string;
  label: string;
  regionHint: string;
}[] = [
  { code: 'USD', symbol: '$', label: 'USD ($)', regionHint: 'International' },
  { code: 'INR', symbol: '₹', label: 'INR (₹)', regionHint: 'India (UPI / Cards)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)', regionHint: 'Europe' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)', regionHint: 'United Kingdom' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$)', regionHint: 'Canada' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$)', regionHint: 'Australia' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$)', regionHint: 'Singapore' },
];

export function formatMoney(priceUsd: number, priceInr: number, currency: SupportedCurrency): string {
  if (currency === 'INR') {
    return `₹${Math.round(priceInr).toLocaleString('en-IN')}`;
  }
  const formatted = Number.isInteger(priceUsd) ? String(priceUsd) : priceUsd.toFixed(2);
  if (currency === 'USD') return `$${formatted}`;
  return `$${formatted} USD`;
}

export function formatBillingSuffix(plan: Pick<ProPlan, 'kind' | 'billingInterval' | 'durationDays'>): string {
  if (plan.kind === 'subscription' && plan.billingInterval === 'month') return '/ month';
  if (plan.kind === 'subscription' && plan.billingInterval === 'year') return '/ year';
  if (plan.kind === 'pass') return `for ${plan.durationDays || 7} days`;
  if (plan.kind === 'credits') return 'one-time pack';
  return 'one-time';
}

export const PRO_PLANS: ProPlan[] = [
  {
    id: 'pass-7d',
    kind: 'pass',
    name: '7-Day Pass',
    targetAudience: 'For one-off projects',
    subLabel: 'Single non-recurring payment · Nothing to cancel',
    priceUsd: 2.99,
    priceInr: 149,
    billingInterval: null,
    durationDays: 7,
    creditsGranted: 0,
    highlights: [
      'Full 7-day Pro access across all 43 tools',
      'Sponsor-free focused workspace',
      'Unlimited multi-file PDF & media batches',
      'Instant recovery key · Zero auto-renewal',
    ],
  },
  {
    id: 'monthly',
    kind: 'subscription',
    name: 'Monthly Pro',
    targetAudience: 'For regular creators & teams',
    subLabel: 'Flexible monthly plan · Cancel anytime',
    priceUsd: 5.99,
    priceInr: 299,
    billingInterval: 'month',
    durationDays: 30,
    creditsGranted: 0,
    highlights: [
      'Everything in 7-Day Pass, continuously active',
      'Zero sponsor frames on Home & all tool pages',
      'High-DPI export presets & priority batch queue',
      'Merchant of Record tax/GST invoice included',
    ],
  },
  {
    id: 'yearly',
    kind: 'subscription',
    name: 'Yearly Pro',
    targetAudience: 'For daily power workflows',
    subLabel: 'Best value · Save over 40% vs monthly',
    priceUsd: 39.99,
    priceInr: 2499,
    billingInterval: 'year',
    durationDays: 365,
    creditsGranted: 0,
    featured: true,
    highlights: [
      'Lowest effective monthly rate — save 44%',
      'Ad-free & sponsor-free workspace all year',
      'Commercial use license + tax-compliant invoice',
      'Cross-device recovery key (no account required)',
    ],
  },
  {
    id: 'lifetime',
    kind: 'one_time',
    name: 'Lifetime Pro',
    targetAudience: 'One-time permanent license',
    subLabel: 'Pay once · Permanent Pro access forever',
    priceUsd: 79,
    priceInr: 4999,
    billingInterval: null,
    durationDays: null,
    creditsGranted: 0,
    highlights: [
      'Single one-time purchase — never billed again',
      'Permanent sponsor-free workspace across devices',
      'All future browser utilities & batch presets included',
      'Commercial invoice + lifetime recovery key',
    ],
  },
  {
    id: 'credits-100',
    kind: 'credits',
    name: '100 Pro Credits',
    targetAudience: 'Pay-as-you-go heavy batches',
    subLabel: 'One-time top-up · Credits never expire',
    priceUsd: 4.99,
    priceInr: 249,
    billingInterval: null,
    durationDays: null,
    creditsGranted: 100,
    highlights: [
      '100 usage-based credits for high-volume batch exports',
      'Never expires — stacks onto your existing recovery key',
      'Unlocks sponsor-free sessions while credits remain',
      'Instant Dodo Payments delivery',
    ],
  },
  {
    id: 'credits-500',
    kind: 'credits',
    name: '500 Pro Credits',
    targetAudience: 'Teams & high-volume studios',
    subLabel: 'Bulk credit pack · 40% lower per-credit cost',
    priceUsd: 14.99,
    priceInr: 799,
    billingInterval: null,
    durationDays: null,
    creditsGranted: 500,
    featured: true,
    highlights: [
      '500 non-expiring credits for bulk document & media pipelines',
      'Shareable recovery key across up to 5 workstations',
      'Commercial tax/GST receipt from Dodo Payments MoR',
      'Sponsor-free workspace included',
    ],
  },
];

export const PRO_FAQS: { question: string; answer: string }[] = [
  {
    question: 'Do I need to create an account or password to buy WebUtilo Pro?',
    answer:
      'No. Just enter your email during Dodo Payments checkout. Once your payment is verified via signed webhook, WebUtilo generates a unique recovery key (WBLO-XXXX-XXXX-XXXX) and emails it to you so you can restore Pro on any browser or device.',
  },
  {
    question: 'Can I pay in INR (UPI/Cards) or USD?',
    answer:
      'Yes. Dodo Payments acts as our Merchant of Record with dedicated INR pricing for Indian customers (supporting UPI, RuPay, and local cards with GST invoicing) and dedicated USD pricing for international customers (supporting global cards and Apple Pay, plus local currencies where supported).',
  },
  {
    question: 'Does the 7-Day Pass, Lifetime License, or Credit Pack auto-renew?',
    answer:
      'Never. Only Monthly Pro and Yearly Pro are recurring subscriptions (cancellable anytime). 7-Day Passes, Lifetime Pro, and Credit Packs are single one-time payments.',
  },
  {
    question: 'Are my files still processed 100% locally on WebUtilo Pro?',
    answer:
      'Yes. Both free and Pro users keep 100% browser-local processing—your PDFs, images, videos, and audio tracks never leave your device.',
  },
];
