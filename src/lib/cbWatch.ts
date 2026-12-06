// Central Bank Watch: pure helpers. No defaults: a missing input stays missing and the card says so.
import { METRIC_IDS as MID } from '@/constants/metricIds';

export type BankCode = 'FED' | 'ECB' | 'BOJ' | 'BOE' | 'RBI' | 'PBOC';

export interface CbMeeting {
    bank_code: BankCode;
    event_kind: 'policy_decision' | 'lpr_fixing';
    meeting_start: string | null;
    decision_date: string; // YYYY-MM-DD, the announcement day
    has_projections: boolean | null;
    date_basis: 'published' | 'rule_based';
    status: 'scheduled' | 'removed_at_source';
    source_name: string;
    source_url: string;
    verified_at: string;
}

export interface BankConfig {
    code: BankCode;
    name: string;
    country: string;
    /** Policy rate metrics. One value = a rate; two = a range (lower, upper). */
    rateMetrics: string[];
    rateLabel: string;
    rateNote?: string;
    extraRates?: { label: string; metric: string }[];
    moneyMetric: string;
    moneyLabel: string;
    /** Divide the stored value by this to get trillions in the money's own currency. */
    moneyToTrillions: number;
    moneyCurrency: string;
    goldMetric: string;
    goldLabel: string;
    modelNote: string;
}

export const BANKS: BankConfig[] = [
    {
        code: 'FED', name: 'Federal Reserve', country: 'US',
        rateMetrics: [MID.CBW_FED_TARGET_LOWER, MID.CBW_FED_TARGET_UPPER], rateLabel: 'Fed funds target range',
        moneyMetric: MID.US_M2, moneyLabel: 'M2', moneyToTrillions: 1000, moneyCurrency: 'US$',
        goldMetric: MID.CBW_GOLD_TONNES_US, goldLabel: 'Official gold',
        modelNote: 'Taylor rule (balanced approach) on public FRED inputs.',
    },
    {
        code: 'ECB', name: 'European Central Bank', country: 'EA',
        rateMetrics: [MID.CBW_ECB_DFR], rateLabel: 'Deposit facility rate',
        extraRates: [{ label: 'Main refinancing rate', metric: MID.CBW_ECB_MRO }],
        moneyMetric: MID.CBW_ECB_M2_MEUR, moneyLabel: 'Euro area M2', moneyToTrillions: 1_000_000, moneyCurrency: '€',
        goldMetric: MID.CBW_GOLD_TONNES_EA, goldLabel: 'Eurosystem gold (ECB + national banks)',
        modelNote: 'Not published yet. Needs euro area inputs.',
    },
    {
        code: 'BOJ', name: 'Bank of Japan', country: 'JP',
        rateMetrics: [MID.CBW_BOJ_CALL_RATE], rateLabel: 'Overnight call rate (realised average)',
        rateNote: 'The BoJ announces a target level for this rate. The figure shown is the realised daily average.',
        moneyMetric: MID.CBW_BOJ_M2_TRJPY, moneyLabel: 'M2 (monthly average)', moneyToTrillions: 1, moneyCurrency: '¥',
        goldMetric: MID.CBW_GOLD_TONNES_JP, goldLabel: 'Official gold',
        modelNote: 'Not published yet. Needs Japan inputs.',
    },
    {
        code: 'BOE', name: 'Bank of England', country: 'GB',
        rateMetrics: [MID.CBW_BOE_BANK_RATE], rateLabel: 'Bank Rate',
        moneyMetric: MID.CBW_BOE_M4EX_MN_GBP, moneyLabel: 'M4ex (not M2)', moneyToTrillions: 1_000_000, moneyCurrency: '£',
        goldMetric: MID.CBW_GOLD_TONNES_GB, goldLabel: 'Official gold',
        modelNote: 'Not published yet. Needs UK inputs.',
    },
    {
        code: 'RBI', name: 'Reserve Bank of India', country: 'IN',
        rateMetrics: [MID.IN_REPO_RATE], rateLabel: 'Repo rate',
        moneyMetric: MID.CBW_IN_M3_TRINR, moneyLabel: 'M3 (not M2)', moneyToTrillions: 1, moneyCurrency: '₹',
        goldMetric: MID.CBW_GOLD_TONNES_IN, goldLabel: 'Official gold',
        modelNote: 'Not published yet. Needs India inputs.',
    },
    {
        code: 'PBOC', name: "People's Bank of China", country: 'CN',
        rateMetrics: [MID.CBW_PBOC_RR7D], rateLabel: '7-day reverse repo rate',
        extraRates: [{ label: '1-year LPR', metric: MID.CBW_PBOC_LPR_1Y }, { label: '5-year LPR', metric: MID.CBW_PBOC_LPR_5Y }],
        moneyMetric: MID.CBW_CN_M2_TRCNY, moneyLabel: 'M2', moneyToTrillions: 1, moneyCurrency: '¥',
        goldMetric: MID.CBW_GOLD_TONNES_CN, goldLabel: 'Official gold',
        modelNote: 'Not published yet. Needs China inputs.',
    },
];

const DAY_MS = 86_400_000;

/** Whole calendar days from `today` (YYYY-MM-DD) to `date` (YYYY-MM-DD). Both are treated as plain dates. */
export function daysUntil(date: string, today: string): number {
    return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
}

export function todayISO(now: Date = new Date()): string {
    return now.toISOString().slice(0, 10);
}

/** Next scheduled decision on or after `today`. Dates removed at the source are ignored. */
export function nextMeeting(bank: BankCode, meetings: CbMeeting[], today: string): CbMeeting | null {
    return meetings
        .filter((m) => m.bank_code === bank && m.status === 'scheduled' && m.decision_date >= today)
        .sort((a, b) => a.decision_date.localeCompare(b.decision_date))[0] ?? null;
}

export function countdownText(days: number): string {
    if (days === 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    return `In ${days} days`;
}

export function formatDecisionDate(date: string): string {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
        .format(new Date(`${date}T00:00:00Z`));
}

export type Stance = 'Restrictive' | 'Neutral' | 'Accommodative';
export const STANCE_BAND_BP = 50;

/** Stance = policy rate against the model rate, with a stated dead band. Returns null if either input is missing. */
export function stanceFrom(policyRate: number | null | undefined, modelRate: number | null | undefined, bandBp: number = STANCE_BAND_BP): { stance: Stance; gapBp: number } | null {
    if (policyRate == null || modelRate == null || !Number.isFinite(policyRate) || !Number.isFinite(modelRate)) return null;
    const gapBp = Math.round((policyRate - modelRate) * 100);
    const stance: Stance = gapBp > bandBp ? 'Restrictive' : gapBp < -bandBp ? 'Accommodative' : 'Neutral';
    return { stance, gapBp };
}

export function formatRate(lower: number, upper?: number): string {
    return upper !== undefined && upper !== lower ? `${lower.toFixed(2)}-${upper.toFixed(2)}%` : `${lower.toFixed(2)}%`;
}

export function formatTrillions(value: number, divisor: number, currency: string): string {
    const t = value / divisor;
    return `${currency}${t >= 100 ? t.toFixed(0) : t.toFixed(1)} tn`;
}

const PROVIDERS: Record<string, string> = {
    fred: 'FRED',
    ecb: 'ECB Data Portal',
    boe_iadb: 'Bank of England',
    boj: 'Bank of Japan',
    imf_irfcl: 'IMF IRFCL',
    rbi_dbie: 'RBI DBIE (via dbie.rbihub.in)',
    'chinadata.live': 'chinadata.live (republishes PBC data)',
    rbi: 'RBI',
};

/**
 * Provider and series from a metric_observations.source_ref such as "live_api:fred:DFEDTARU".
 * Returns null when the ref is missing, so the card says so instead of inventing a source.
 */
export function describeSourceRef(ref: string | null | undefined): string | null {
    if (!ref) return null;
    const parts = ref.split(':');
    const kind = parts[0] === 'live_api' || parts[0] === 'computed' ? parts.shift() : null;
    const provider = parts.shift() ?? '';
    const label = PROVIDERS[provider] ?? provider;
    const series = parts.join(':');
    const tail = series.length > 60 ? `${series.slice(0, 60)}…` : series;
    return `${kind === 'computed' ? 'Computed from ' : ''}${label}${tail ? ` · ${tail}` : ''}`;
}
