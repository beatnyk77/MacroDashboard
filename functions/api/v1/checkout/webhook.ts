/**
 * Razorpay webhook. Signature-verified acknowledgement of payment events.
 *
 * Deliberately does not issue keys yet: a key minted here could not reach the
 * buyer (there is no transactional email wired up), and issuing without
 * delivery would burn the payment. Key delivery happens in /checkout/verify;
 * this handler exists so Razorpay has a verified endpoint to call and so
 * capture events are visible in the logs.
 */
import { ApiEnv, Handler, apiError, guardMethod, json } from '../_lib/core';
import { verifyWebhookSignature } from '../_lib/razorpay';

export const onRequest: Handler<ApiEnv> = async ({ request, env }) => {
    const blocked = await guardMethod(request, ['POST']);
    if (blocked) return blocked;

    const secret = env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!secret) return apiError(503, 'webhook_not_configured', 'RAZORPAY_WEBHOOK_SECRET is not set.');

    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature');
    if (!(await verifyWebhookSignature(secret, rawBody, signature))) {
        return apiError(401, 'invalid_signature', 'Webhook signature did not verify.');
    }

    let event: { event?: string; payload?: { payment?: { entity?: { id?: string; status?: string; order_id?: string } } } };
    try {
        event = JSON.parse(rawBody);
    } catch {
        return apiError(400, 'invalid_body', 'Webhook body was not JSON.');
    }

    const payment = event.payload?.payment?.entity;
    console.log(
        JSON.stringify({
            source: 'razorpay_webhook',
            event: event.event ?? null,
            payment_id: payment?.id ?? null,
            order_id: payment?.order_id ?? null,
            status: payment?.status ?? null,
        }),
    );

    return json({ received: true, event: event.event ?? null, key_issued: false }, { cache: null });
};
