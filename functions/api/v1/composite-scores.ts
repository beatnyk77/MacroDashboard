import { ApiEnv, Handler, apiError, guardMethod, json } from './_lib/core';
import { authenticate, quotaHeaders } from './_lib/auth';
import { getCompositeScores } from './_lib/queries';

export const onRequest: Handler<ApiEnv> = async ({ request, env }) => {
    const blocked = await guardMethod(request);
    if (blocked) return blocked;

    const auth = await authenticate(request, env);
    if (!auth.ok) return auth.response;

    try {
        const payload = await getCompositeScores(env);
        return json(payload, { headers: quotaHeaders(auth) });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return apiError(502, 'upstream_error', 'Could not read composite scores.', { detail: message.slice(0, 200) });
    }
};
