/**
 * Verifies a completed Razorpay checkout and issues the API key.
 *
 * Two independent checks: the checkout signature (proves Razorpay produced the
 * response for this order) and the payment object fetched from Razorpay (proves
 * it was actually captured, for the right amount). Only then is a key minted,
 * and the plaintext key is returned once and never stored.
 */
import { ApiEnv, Handler, apiError, guardMethod, json, serviceCreds } from '../_lib/core';
import { PRODUCT, fetchPayment, newApiKey, razorpayKeys, sha256Hex, verifyCheckoutSignature } from '../_lib/razorpay';

interface VerifyBody {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    email?: string;
}

export const onRequest: Handler<ApiEnv> = async ({ request, env }) => {
    const blocked = await guardMethod(request, ['POST']);
    if (blocked) return blocked;

    const keys = razorpayKeys(env);
    if (!keys) return apiError(503, 'checkout_unavailable', 'Card checkout is not configured on this deployment yet.');

    let body: VerifyBody;
    try {
        body = (await request.json()) as VerifyBody;
    } catch {
        return apiError(400, 'invalid_body', 'Send JSON with razorpay_order_id, razorpay_payment_id and razorpay_signature.');
    }

    const orderId = body.razorpay_order_id?.trim();
    const paymentId = body.razorpay_payment_id?.trim();
    const signature = body.razorpay_signature?.trim();
    if (!orderId || !paymentId || !signature) {
        return apiError(400, 'missing_fields', 'razorpay_order_id, razorpay_payment_id and razorpay_signature are required.');
    }

    if (!(await verifyCheckoutSignature(keys, orderId, paymentId, signature))) {
        return apiError(400, 'signature_mismatch', 'The payment signature did not verify. No key was issued.');
    }

    let payment;
    try {
        payment = await fetchPayment(keys, paymentId);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return apiError(502, 'razorpay_lookup_failed', 'Could not confirm the payment with Razorpay.', {
            detail: message.slice(0, 200),
        });
    }

    if (payment.order_id && payment.order_id !== orderId) {
        return apiError(400, 'order_mismatch', 'That payment belongs to a different order.');
    }
    if (!['captured', 'authorized'].includes(payment.status)) {
        return apiError(402, 'payment_not_captured', `Payment status is "${payment.status}". No key was issued.`);
    }
    if (payment.amount !== PRODUCT.amount || payment.currency !== PRODUCT.currency) {
        return apiError(402, 'amount_mismatch', 'The paid amount does not match the product price.');
    }

    const creds = serviceCreds(env);
    if (!creds) {
        return apiError(
            503,
            'key_issuing_not_configured',
            'Payment verified, but API key issuing is not configured (SUPABASE_SERVICE_ROLE_KEY missing). Contact api@graphiquestor.com.',
            { payment_id: paymentId },
        );
    }

    const email = (body.email ?? payment.email ?? '').trim().toLowerCase();
    if (!email.includes('@')) {
        return apiError(400, 'email_required', 'An email address is required to issue the key.');
    }

    const existing = await fetch(
        `${creds.url}/rest/v1/api_keys?select=id,status&razorpay_payment_id=eq.${encodeURIComponent(paymentId)}&limit=1`,
        { headers: { apikey: creds.key, Authorization: `Bearer ${creds.key}` } },
    );
    if (existing.ok) {
        const rows = (await existing.json()) as Array<{ id: string }>;
        if (rows.length > 0) {
            return apiError(409, 'key_already_issued', 'A key was already issued for this payment.', {
                payment_id: paymentId,
                contact: 'api@graphiquestor.com',
            });
        }
    }

    const { key, prefix } = newApiKey();
    const keyHash = await sha256Hex(key);
    const expiresAt = new Date(Date.now() + PRODUCT.days * 24 * 60 * 60 * 1000).toISOString();

    const insert = await fetch(`${creds.url}/rest/v1/api_keys`, {
        method: 'POST',
        headers: {
            apikey: creds.key,
            Authorization: `Bearer ${creds.key}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
        },
        body: JSON.stringify({
            key_hash: keyHash,
            key_prefix: prefix,
            email,
            plan: 'pro',
            status: 'active',
            daily_limit: PRODUCT.requestsPerDay,
            expires_at: expiresAt,
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            payment_mode: keys.mode,
        }),
    });

    if (!insert.ok) {
        const detail = await insert.text();
        return apiError(502, 'key_issue_failed', 'Payment verified but the key could not be stored. Contact api@graphiquestor.com.', {
            detail: detail.slice(0, 200),
            payment_id: paymentId,
        });
    }

    return json(
        {
            api_key: key,
            key_prefix: prefix,
            email,
            plan: 'pro',
            requests_per_day: PRODUCT.requestsPerDay,
            expires_at: expiresAt,
            payment_id: paymentId,
            mode: keys.mode,
            usage: 'Authorization: Bearer <api_key> against https://graphiquestor.com/api/v1',
            warning: 'This key is shown once. Store it now; it cannot be retrieved later.',
        },
        { cache: null },
    );
};
