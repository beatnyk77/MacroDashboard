import { ApiEnv, Handler, apiError, guardMethod, json } from './_lib/core';
import { authenticate, quotaHeaders } from './_lib/auth';
import { getEvents } from './_lib/queries';

export const onRequest: Handler<ApiEnv> = async ({ request, env }) => {
    const blocked = await guardMethod(request);
    if (blocked) return blocked;

    const auth = await authenticate(request, env);
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    try {
        const payload = await getEvents(env, {
            from: url.searchParams.get('from'),
            to: url.searchParams.get('to'),
            type: url.searchParams.get('type'),
        });
        return json(payload, { headers: quotaHeaders(auth) });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return apiError(502, 'upstream_error', 'Could not read the event calendar.', { detail: message.slice(0, 200) });
    }
};
