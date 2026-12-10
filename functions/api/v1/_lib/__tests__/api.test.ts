/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countryMatcher, resolveMetricId, apiMetricId } from '../core';
import {
    getCompositeScores,
    getEvents,
    getIndiaSummary,
    getObservations,
    getRegimeCurrent,
    listMetrics,
    normaliseValue,
} from '../queries';
import { PRODUCT, newApiKey, timingSafeEqual, verifyCheckoutSignature, verifyWebhookSignature } from '../razorpay';

const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon' };

interface Call {
    url: string;
    init?: RequestInit;
}

let calls: Call[] = [];

function mockSupabase(routes: Array<{ match: RegExp; body: unknown }>): void {
    calls = [];
    vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            calls.push({ url, init });
            const route = routes.find((candidate) => candidate.match.test(url));
            if (!route) return new Response('[]', { status: 200 });
            return new Response(JSON.stringify(route.body), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        }),
    );
}

beforeEach(() => {
    calls = [];
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('metric id mapping', () => {
    it('maps the documented snake_case ids to the live warehouse ids', () => {
        expect(resolveMetricId('india_rbi_rate')).toBe('IN_REPO_RATE');
        expect(apiMetricId('IN_REPO_RATE')).toBe('india_rbi_rate');
        expect(apiMetricId('NOT_MAPPED_ID')).toBe('NOT_MAPPED_ID');
    });

    it('filters by country prefix', () => {
        const matchIndia = countryMatcher('IN')!;
        expect(matchIndia('IN_REPO_RATE')).toBe(true);
        expect(matchIndia('USD_INR_RATE')).toBe(true);
        expect(matchIndia('US_CPI_YOY')).toBe(false);
        expect(countryMatcher(null)).toBeNull();
        expect(countryMatcher('not-a-code')).toBeNull();
    });
});

describe('normaliseValue', () => {
    it('converts India FX reserves out of USD millions so the unit label is true', () => {
        expect(normaliseValue('IN_FX_RESERVES', 631719.8419716847)).toEqual({ value: 631.7, unitAdjusted: true });
    });

    it('leaves ordinary metrics alone', () => {
        expect(normaliseValue('IN_REPO_RATE', 6)).toEqual({ value: 6, unitAdjusted: false });
        expect(normaliseValue('IN_FX_RESERVES', 631.7)).toEqual({ value: 631.7, unitAdjusted: false });
        expect(normaliseValue('IN_REPO_RATE', null)).toEqual({ value: null, unitAdjusted: false });
    });
});

describe('GET /api/v1/metrics', () => {
    it('returns documented ids, applies the country filter and honours the limit', async () => {
        mockSupabase([
            {
                match: /vw_latest_metrics/,
                body: [
                    { metric_id: 'IN_REPO_RATE', metric_name: 'RBI Policy Repo Rate', unit: '%', value: 6, as_of_date: '2026-12-10', staleness_flag: 'fresh', source_name: 'RBI', z_score: 1.234, category: 'funding' },
                    { metric_id: 'US_CPI_YOY', metric_name: 'US CPI', unit: '%', value: 3.1, as_of_date: '2026-11-01', staleness_flag: 'fresh', source_name: 'BLS', z_score: null, category: 'macro_regime' },
                ],
            },
        ]);

        const payload = await listMetrics(ENV, { country: 'IN', limit: 50 });

        expect(payload.total).toBe(1);
        expect(payload.country).toBe('IN');
        expect(payload.data[0]).toMatchObject({
            metric_id: 'india_rbi_rate',
            live_metric_id: 'IN_REPO_RATE',
            value: 6,
            unit: '%',
            staleness: 'fresh',
            source: 'RBI',
            methodology_url: '/methods/india-credit-cycle-clock',
        });
        expect(payload.data[0].z_score).toBe(1.23);
    });

    it('caps the limit at the documented maximum', async () => {
        mockSupabase([{ match: /vw_latest_metrics/, body: [] }]);
        await listMetrics(ENV, { limit: 5000 });
        expect(calls[0].url).toContain('limit=540');
    });
});

describe('GET /api/v1/observations', () => {
    it('returns ascending history and resolves the documented metric id', async () => {
        mockSupabase([
            { match: /vw_latest_metrics/, body: [{ metric_id: 'IN_REPO_RATE', metric_name: 'RBI Policy Repo Rate', unit: '%', staleness_flag: 'fresh' }] },
            {
                match: /metric_observations/,
                body: [
                    { as_of_date: '2026-12-10', value: 6 },
                    { as_of_date: '2026-12-09', value: 6 },
                ],
            },
        ]);

        const payload = await getObservations(ENV, { metricId: 'india_rbi_rate' });

        expect(calls[1].url).toContain('metric_id=eq.IN_REPO_RATE');
        expect(payload.metric_id).toBe('india_rbi_rate');
        expect(payload.label).toBe('RBI Policy Repo Rate');
        expect(payload.observations).toEqual([
            { date: '2026-12-09', value: 6 },
            { date: '2026-12-10', value: 6 },
        ]);
    });
});

describe('GET /api/v1/regime/current', () => {
    it('maps the stored regime to the documented label and components', async () => {
        mockSupabase([
            {
                match: /vw_latest_daily_signal/,
                body: [
                    {
                        signal_date: '2026-12-10',
                        regime: 'RISK_ON',
                        score: 61.4,
                        confidence_pct: 74,
                        score_delta: 2.3,
                        component_scores: { vol: 82, rates: 42, dollar: 5, metals: 95, liquidity: 34.89 },
                        key_driver: 'liquidity',
                        watch_item: 'FOMC',
                        computed_at: '2026-12-10T06:30:10.073+00:00',
                    },
                ],
            },
        ]);

        const payload = await getRegimeCurrent(ENV);

        expect(payload?.regime_label).toBe('Expansion');
        expect(payload?.regime_score).toBe(61.4);
        expect(payload?.confidence_interval).toBe(0.74);
        expect(payload?.signal_components).toEqual({
            volatility: 82,
            rates: 42,
            dollar: 5,
            metals: 95,
            liquidity: 34.9,
        });
    });

    it('returns null when no signal exists', async () => {
        mockSupabase([{ match: /vw_latest_daily_signal/, body: [] }]);
        expect(await getRegimeCurrent(ENV)).toBeNull();
    });
});

describe('GET /api/v1/composite-scores', () => {
    it('names the composites that have no stored series instead of inventing them', async () => {
        mockSupabase([
            { match: /vw_latest_metrics/, body: [] },
            { match: /vw_net_liquidity/, body: [{ z_score: 0.82, as_of_date: '2026-12-10', alarm_status: 'nominal' }] },
        ]);

        const payload = await getCompositeScores(ENV);

        expect(payload.missing).toEqual([
            'india_macro_composite',
            'gq_dedollarization_index',
            'g20_sovereign_stress_avg',
        ]);
        expect(payload.scores.gq_net_liquidity_zscore).toMatchObject({ value: 0.82, regime: 'Expanding' });
    });
});

describe('GET /api/v1/india/summary', () => {
    it('reports which documented metrics have no data', async () => {
        mockSupabase([
            {
                match: /vw_latest_metrics/,
                body: [
                    { metric_id: 'IN_REPO_RATE', metric_name: 'RBI Policy Repo Rate', value: 6, unit: '%', as_of_date: '2026-12-10', staleness_flag: 'fresh' },
                    { metric_id: 'IN_FX_RESERVES', metric_name: 'India FX Reserves', value: 631719.84, unit_label: 'USD bn', as_of_date: '2026-09-01', staleness_flag: 'fresh' },
                ],
            },
            {
                match: /vw_india_macro/,
                body: [
                    { metric_id: 'IN_REPO_RATE', metric_name: 'RBI Policy Repo Rate', value: 6, unit: '%', as_of_date: '2026-12-10', staleness_flag: 'fresh' },
                    { metric_id: 'IN_CPI_YOY', metric_name: 'India CPI', value: 6.09, unit_label: 'percent', as_of_date: '2026-10-01', staleness_flag: 'fresh' },
                ],
            },
        ]);

        const payload = await getIndiaSummary(ENV);

        expect(payload.metrics.india_rbi_rate.value).toBe(6);
        expect(payload.metrics.india_fx_reserves_usd_bn).toMatchObject({ value: 631.7, unit: 'USD bn' });
        // The four series the docs used to promise but the warehouse never
        // stored (credit-to-GDP, manufacturing PMI, GST collections, 10Y yield)
        // are no longer requested at all, so they cannot appear here. What is
        // reported is the real series this fixture does not carry.
        expect(payload.missing).toEqual([
            'india_gdp_yoy',
            'india_gst_collections',
            'india_bank_credit_growth_yoy',
            'india_policy_rate',
            'india_wpi_yoy',
            'india_iip_yoy',
            'india_inr_usd',
        ]);
        expect(payload.as_of).toBe('2026-12-10');
    });
});

describe('GET /api/v1/events', () => {
    it('serves central-bank decisions from the calendar and filters by type', async () => {
        mockSupabase([
            { match: /vw_upcoming_events/, body: [] },
            {
                match: /cb_meetings/,
                body: [
                    { bank_code: 'FED', event_kind: 'policy_decision', meeting_start: null, decision_date: '2027-01-27', date_basis: 'published', status: 'scheduled', source_name: 'Federal Reserve', source_url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' },
                    { bank_code: 'RBI', event_kind: 'policy_decision', meeting_start: null, decision_date: '2027-02-05', date_basis: 'published', status: 'scheduled', source_name: 'RBI', source_url: 'https://www.rbi.org.in' },
                ],
            },
        ]);

        const all = await getEvents(ENV, { from: '2026-12-10', to: '2027-03-01' });
        expect(all.total).toBe(2);
        expect(all.events[0]).toMatchObject({ type: 'FOMC', country: 'US', impact: 'high', date: '2027-01-27' });

        const fomc = await getEvents(ENV, { from: '2026-12-10', to: '2027-03-01', type: 'FOMC' });
        expect(fomc.total).toBe(1);
        expect(fomc.events[0].title).toBe('Federal Reserve policy decision');
    });
});

describe('razorpay', () => {
    const keys = { keyId: 'rzp_test_abc', keySecret: 'secret123', mode: 'test' as const };

    it('verifies the documented checkout signature and rejects a wrong one', async () => {
        // HMAC_SHA256("order_1|pay_1", "secret123")
        const signature = '324446927ee3a3234365b3f60f2442d17396da0e6e1872eecdb0ab3ab5e26ebf';
        expect(await verifyCheckoutSignature(keys, 'order_1', 'pay_1', signature)).toBe(true);
        expect(await verifyCheckoutSignature(keys, 'order_1', 'pay_1', signature.toUpperCase())).toBe(true);
        expect(await verifyCheckoutSignature(keys, 'order_2', 'pay_1', signature)).toBe(false);
        expect(await verifyCheckoutSignature(keys, 'order_1', 'pay_1', 'deadbeef')).toBe(false);
    });

    it('verifies webhook signatures over the raw body', async () => {
        // HMAC_SHA256('{"a":1}', "whsec")
        const signature = '19373ef0e8c66f206e49d251e4402291615bbce6ef00922e94a47a213fb76ee1';
        expect(await verifyWebhookSignature('whsec', '{"a":1}', signature)).toBe(true);
        expect(await verifyWebhookSignature('whsec', '{"a":2}', signature)).toBe(false);
        expect(await verifyWebhookSignature('whsec', '{"a":1}', null)).toBe(false);
        expect(await verifyWebhookSignature('whsec', '{"a":1}', 'nope')).toBe(false);
    });

    it('compares in constant time', () => {
        expect(timingSafeEqual('abc', 'abc')).toBe(true);
        expect(timingSafeEqual('abc', 'abd')).toBe(false);
        expect(timingSafeEqual('abc', 'abcd')).toBe(false);
    });

    it('mints prefixed keys without collisions in a small sample', () => {
        const keysOut = new Set<string>();
        for (let index = 0; index < 200; index += 1) {
            const { key, prefix } = newApiKey();
            expect(key.startsWith('gq_')).toBe(true);
            expect(key.length).toBe(3 + 48);
            expect(key.startsWith(prefix)).toBe(true);
            keysOut.add(key);
        }
        expect(keysOut.size).toBe(200);
    });

    it('keeps the documented price', () => {
        expect(PRODUCT.amount).toBe(2800);
        expect(PRODUCT.currency).toBe('USD');
        expect(PRODUCT.requestsPerDay).toBe(10000);
    });
});
