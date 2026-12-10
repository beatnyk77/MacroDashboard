/**
 * Public health endpoint. No API key: it is the one endpoint a buyer (or a
 * status monitor) can hit to check that the API and its data are actually up.
 */
import { ApiEnv, Handler, apiError, guardMethod, isoDate, json, supabaseCreds } from './v1/_lib/core';

interface Check {
    ok: boolean;
    detail?: string;
    count?: number;
    latency_ms?: number;
}

async function timed<T>(work: () => Promise<T>): Promise<{ result: T | null; latency: number; error?: string }> {
    const started = Date.now();
    try {
        return { result: await work(), latency: Date.now() - started };
    } catch (error) {
        return { result: null, latency: Date.now() - started, error: error instanceof Error ? error.message : String(error) };
    }
}

async function countRows(env: ApiEnv, path: string): Promise<number> {
    const { url, key } = supabaseCreds(env);
    const response = await fetch(`${url}/rest/v1${path}`, {
        method: 'HEAD',
        headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            Prefer: 'count=exact',
            Range: '0-0',
        },
    });
    if (!response.ok) throw new Error(`supabase ${response.status}`);
    const range = response.headers.get('content-range') ?? '';
    const total = Number.parseInt(range.split('/')[1] ?? '', 10);
    return Number.isFinite(total) ? total : 0;
}

export const onRequest: Handler<ApiEnv> = async ({ request, env }) => {
    const blocked = await guardMethod(request);
    if (blocked) return blocked;

    const checks: Record<string, Check> = {};

    const metrics = await timed(() => countRows(env, '/vw_latest_metrics?select=metric_id'));
    checks.metrics = { ok: metrics.result !== null, count: metrics.result ?? undefined, latency_ms: metrics.latency, detail: metrics.error };

    const regime = await timed(() => countRows(env, '/vw_latest_daily_signal?select=signal_date'));
    checks.regime_signal = { ok: regime.result !== null, count: regime.result ?? undefined, latency_ms: regime.latency, detail: regime.error };

    const india = await timed(() => countRows(env, '/vw_india_macro?select=metric_id'));
    checks.india_macro = { ok: india.result !== null, count: india.result ?? undefined, latency_ms: india.latency, detail: india.error };

    const calendar = await timed(() => countRows(env, `/cb_meetings?select=bank_code&decision_date=gte.${isoDate(new Date())}`));
    checks.central_bank_calendar = {
        ok: calendar.result !== null,
        count: calendar.result ?? undefined,
        latency_ms: calendar.latency,
        detail: calendar.error,
    };

    const healthy = Object.values(checks).every((check) => check.ok);
    const payload = {
        status: healthy ? 'ok' : 'degraded',
        time: new Date().toISOString(),
        version: 'v1',
        checks,
        endpoints: [
            '/api/v1/metrics',
            '/api/v1/observations',
            '/api/v1/regime/current',
            '/api/v1/composite-scores',
            '/api/v1/india/summary',
            '/api/v1/events',
        ],
    };

    if (!healthy) return apiError(503, 'degraded', 'One or more data sources did not respond.', payload);
    return json(payload, { cache: 'public, max-age=30, s-maxage=60' });
};
