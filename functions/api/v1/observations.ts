import { ApiEnv, Handler, apiError, clampInt, guardMethod, json } from './_lib/core';
import { authenticate, quotaHeaders } from './_lib/auth';
import { getObservations } from './_lib/queries';

export const onRequest: Handler<ApiEnv> = async ({ request, env }) => {
    const blocked = await guardMethod(request);
    if (blocked) return blocked;

    const auth = await authenticate(request, env);
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    const metricId = url.searchParams.get('metric_id');
    if (!metricId) {
        return apiError(400, 'missing_metric_id', 'Pass ?metric_id=<id>. List ids with GET /api/v1/metrics.', {
            docs: 'https://graphiquestor.com/api-docs/',
        });
    }

    try {
        const payload = await getObservations(env, {
            metricId,
            from: url.searchParams.get('from'),
            to: url.searchParams.get('to'),
            limit: clampInt(url.searchParams.get('limit'), 90, 1, 730),
        });
        return json(payload, { headers: quotaHeaders(auth) });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return apiError(502, 'upstream_error', 'Could not read observations for that metric.', {
            detail: message.slice(0, 200),
        });
    }
};
