import { ApiEnv, Handler, apiError, clampInt, guardMethod, json } from '../_lib/core';
import { authenticate, quotaHeaders } from '../_lib/auth';
import { listMetrics } from '../_lib/queries';

export const onRequest: Handler<ApiEnv> = async ({ request, env }) => {
    const blocked = await guardMethod(request);
    if (blocked) return blocked;

    const auth = await authenticate(request, env);
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    try {
        const payload = await listMetrics(env, {
            country: url.searchParams.get('country'),
            category: url.searchParams.get('category'),
            limit: clampInt(url.searchParams.get('limit'), 50, 1, 400),
        });
        return json(payload, { headers: quotaHeaders(auth) });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return apiError(502, 'upstream_error', 'Could not read the metric catalog.', { detail: message.slice(0, 200) });
    }
};
