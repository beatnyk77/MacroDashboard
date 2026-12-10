/**
 * Shared plumbing for the public GraphiQuestor REST API.
 *
 * Every handler is a Cloudflare Pages Function, so the runtime is Workers
 * (fetch, crypto.subtle, no Node APIs). Data is read from the same Supabase
 * PostgREST endpoints the terminal itself uses, with the public anon key, so
 * row-level security applies exactly as it does for the website.
 */

export interface ApiEnv {
    SUPABASE_URL?: string;
    VITE_SUPABASE_URL?: string;
    SUPABASE_ANON_KEY?: string;
    VITE_SUPABASE_ANON_KEY?: string;
    /** Service role key: only used to mint API keys after a verified payment. */
    SUPABASE_SERVICE_ROLE_KEY?: string;
    RAZORPAY_KEY_ID?: string;
    RAZORPAY_KEY_SECRET?: string;
    RAZORPAY_WEBHOOK_SECRET?: string;
}

export interface PagesContext<E> {
    request: Request;
    env: E;
    params: Record<string, string | string[]>;
}

export type Handler<E> = (context: PagesContext<E>) => Promise<Response>;

/**
 * Public project URL and anon key, kept identical to the values already shipped
 * in `functions/api/v1/metrics/[slug]/export.ts` so existing deployments keep
 * working when the environment variables are not set. Both are public by
 * design (they ship in the browser bundle); env vars take precedence.
 */
const FALLBACK_SUPABASE_URL = 'https://debdriyzfcwvgrhzzzre.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlYmRyaXl6ZmN3dmdyaHp6enJlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk0NDczOTAsImV4cCI6MjA4NTAyMzM5MH0.jhSYCXDWIScrRgVqt947i_ggAotYn_NN2qxFXQOhplc';

export interface SupabaseCreds {
    url: string;
    key: string;
}

export function supabaseCreds(env: ApiEnv): SupabaseCreds {
    return {
        url: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || FALLBACK_SUPABASE_URL).replace(/\/$/, ''),
        key: env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || FALLBACK_SUPABASE_ANON_KEY,
    };
}

export function serviceCreds(env: ApiEnv): SupabaseCreds | null {
    const { url } = supabaseCreds(env);
    if (!env.SUPABASE_SERVICE_ROLE_KEY) return null;
    return { url, key: env.SUPABASE_SERVICE_ROLE_KEY };
}

export const CORS_HEADERS: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
};

const DATA_CACHE = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600';

export function json(
    body: unknown,
    init: { status?: number; cache?: string | null; headers?: Record<string, string> } = {},
): Response {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json; charset=utf-8',
        ...CORS_HEADERS,
        ...(init.headers ?? {}),
    };
    if (init.cache === null) headers['Cache-Control'] = 'no-store';
    else headers['Cache-Control'] = init.cache ?? DATA_CACHE;
    return new Response(JSON.stringify(body), { status: init.status ?? 200, headers });
}

export function apiError(status: number, code: string, message: string, extra: Record<string, unknown> = {}): Response {
    return json({ error: code, message, ...extra }, { status, cache: null });
}

export function preflight(): Response {
    return new Response(null, { status: 204, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } });
}

/** GET-only guard that also answers CORS preflight. */
export async function guardMethod(request: Request, allowed: string[] = ['GET', 'HEAD']): Promise<Response | null> {
    if (request.method === 'OPTIONS') return preflight();
    if (!allowed.includes(request.method)) {
        return apiError(405, 'method_not_allowed', `Use ${allowed.join(' or ')} on this endpoint.`, {
            allow: allowed,
        });
    }
    return null;
}

/** Thin PostgREST reader. Path is everything after `/rest/v1`. */
export async function sbSelect<T>(env: ApiEnv, path: string, init: RequestInit = {}): Promise<T> {
    const { url, key } = supabaseCreds(env);
    const response = await fetch(`${url}/rest/v1${path}`, {
        ...init,
        headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            Accept: 'application/json',
            ...(init.headers as Record<string, string> | undefined),
        },
    });
    if (!response.ok) {
        const detail = await response.text();
        throw new Error(`supabase ${response.status}: ${detail.slice(0, 300)}`);
    }
    return (await response.json()) as T;
}

/** PostgREST RPC call. */
export async function sbRpc<T>(env: ApiEnv, fn: string, body: unknown, creds?: SupabaseCreds): Promise<T> {
    const { url, key } = creds ?? supabaseCreds(env);
    const response = await fetch(`${url}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify(body),
    });
    if (!response.ok) {
        const detail = await response.text();
        throw new Error(`rpc ${fn} ${response.status}: ${detail.slice(0, 300)}`);
    }
    return (await response.json()) as T;
}

export function clampInt(raw: string | null, fallback: number, min: number, max: number): number {
    if (raw === null || raw.trim() === '') return fallback;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(Math.max(parsed, min), max);
}

export function isoDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}

export function isoDaysAgo(days: number, from: Date = new Date()): string {
    const copy = new Date(from.getTime());
    copy.setUTCDate(copy.getUTCDate() - days);
    return isoDate(copy);
}

export function isoDaysAhead(days: number, from: Date = new Date()): string {
    return isoDaysAgo(-days, from);
}

export function round(value: unknown, digits = 4): number | null {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return null;
    return Number(n.toFixed(digits));
}

export function apiMetricId(liveId: string): string {
    return LIVE_TO_API[liveId] ?? liveId;
}

/**
 * APIDocs snake_case ids → live metric ids. Kept in sync with
 * `mcp/graphiquestor/src/lib/metricAliases.ts`; the docs promise these ids and
 * the warehouse stores the live ones.
 */
// Every entry resolves to an id that exists in vw_latest_metrics. Ids the docs
// once promised but the warehouse has never stored (India credit-to-GDP ratio,
// India manufacturing PMI, India GST collections, India 10Y yield, US M2 YoY,
// net liquidity level, China manufacturing PMI, India fiscal deficit) are absent
// on purpose: a mapping to a missing id answers 404 and reads as an outage
// rather than as "not published".
export const API_TO_LIVE: Record<string, string> = {
    india_rbi_rate: 'IN_REPO_RATE',
    india_cpi_yoy: 'IN_CPI_YOY',
    india_gdp_yoy: 'IN_GDP_GROWTH_YOY',
    india_fx_reserves_usd_bn: 'IN_FX_RESERVES',
    india_inr_usd: 'USD_INR_RATE',
    india_gst_collections: 'IN_GST_COLLECTIONS_INR_CR',
    india_bank_credit_growth_yoy: 'IN_BANK_CREDIT_GROWTH_YOY',
    india_policy_rate: 'IN_POLICY_RATE',
    india_wpi_yoy: 'IN_WPI_YOY',
    india_iip_yoy: 'IN_IIP_YOY',
    india_vix: 'IN_INDIA_VIX',
    us_fed_funds_rate: 'FED_FUNDS_RATE',
    us_cpi_yoy: 'US_CPI_YOY',
    us_10y_yield: 'UST_10Y_YIELD',
    us_dxy_index: 'DXY_INDEX',
    china_fx_reserves_usd_bn: 'CN_FX_RESERVES',
    gold_spot_usd: 'GOLD_PRICE_USD',
    brent_crude_usd: 'OIL_BRENT_PRICE_USD',
};

export const LIVE_TO_API: Record<string, string> = Object.fromEntries(
    Object.entries(API_TO_LIVE).map(([api, live]) => [live, api]),
);

export function resolveMetricId(input: string): string {
    const trimmed = input.trim();
    return API_TO_LIVE[trimmed] ?? trimmed;
}

const COUNTRY_PREFIXES: Record<string, string[]> = {
    IN: ['IN_', 'USD_INR', 'RUPEE_'],
    US: ['US_', 'FED_', 'UST_', 'RRP_', 'TGA_', 'SOFR_', 'DXY_', 'PMI_US'],
    CN: ['CN_'],
    UK: ['UK_', 'GB_'],
    JP: ['JP_'],
    DE: ['DE_'],
};

export function countryMatcher(country?: string | null): ((metricId: string) => boolean) | null {
    if (!country) return null;
    const code = country.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return null;
    const prefixes = COUNTRY_PREFIXES[code] ?? [`${code}_`];
    return (metricId: string) => prefixes.some((prefix) => metricId.startsWith(prefix));
}

export function stalenessLabel(flag: string | null | undefined): string {
    switch ((flag ?? '').toLowerCase()) {
        case 'fresh':
            return 'fresh';
        case 'lagged':
            return 'lagged';
        case 'very_lagged':
        case 'stale':
            return 'very_lagged';
        case 'missing':
        case 'no_data':
            return 'missing';
        default:
            return 'unknown';
    }
}
