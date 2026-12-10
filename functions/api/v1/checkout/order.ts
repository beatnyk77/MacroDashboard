/**
 * Creates a Razorpay order for the API subscription.
 *
 * The key secret stays on the server: the browser only ever receives the public
 * key id and the order id, which is exactly what Razorpay Checkout expects.
 */
import { ApiEnv, Handler, apiError, guardMethod, json } from '../_lib/core';
import { PRODUCT, checkoutUnavailable, createOrder, razorpayKeys } from '../_lib/razorpay';

export const onRequest: Handler<ApiEnv> = async ({ request, env }) => {
    const blocked = await guardMethod(request, ['POST']);
    if (blocked) return blocked;

    const keys = razorpayKeys(env);
    if (!keys) return checkoutUnavailable();

    let email: string | null = null;
    try {
        const body = (await request.json()) as { email?: unknown };
        if (typeof body?.email === 'string' && body.email.includes('@')) email = body.email.trim();
    } catch {
        // An empty body is fine: Razorpay Checkout collects the email.
    }

    try {
        const { order, mode } = await createOrder(env, keys, `gq_${PRODUCT.id}_${Date.now()}`);
        return json(
            {
                order_id: order.id,
                key_id: keys.keyId,
                amount: order.amount,
                currency: order.currency,
                mode,
                product: {
                    id: PRODUCT.id,
                    name: PRODUCT.name,
                    description: PRODUCT.description,
                    days: PRODUCT.days,
                    requests_per_day: PRODUCT.requestsPerDay,
                },
                prefill: email ? { email } : undefined,
            },
            { cache: null },
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return apiError(502, 'razorpay_order_failed', 'Could not create the payment order.', {
            detail: message.slice(0, 200),
        });
    }
};
