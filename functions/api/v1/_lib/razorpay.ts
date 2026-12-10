/**
 * Razorpay payment plumbing.
 *
 * Test and live are the same code path: the mode follows the key pair in the
 * environment (rzp_test_... / rzp_live_...), so switching on live payments is a
 * secret change, not a code change. There is no stored price id: the product and
 * its price are defined once in PRODUCT below.
 */
import { ApiEnv, apiError } from './core';

export const PRODUCT = {
    id: 'api_pro_30d',
    amount: 2800, // USD cents = $28
    currency: 'USD',
    name: 'GraphiQuestor API — Professional',
    description: '30 days of API access, 10,000 requests/day, full history',
    days: 30,
    requestsPerDay: 10000,
} as const;

const RAZORPAY_API = 'https://api.razorpay.com/v1';

export interface RazorpayKeys {
    keyId: string;
    keySecret: string;
    mode: 'test' | 'live';
}

export function razorpayKeys(env: ApiEnv): RazorpayKeys | null {
    const keyId = env.RAZORPAY_KEY_ID?.trim();
    const keySecret = env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) return null;
    return { keyId, keySecret, mode: keyId.startsWith('rzp_live_') ? 'live' : 'test' };
}

export function checkoutUnavailable(): Response {
    return apiError(503, 'checkout_unavailable', 'Card checkout is not configured on this deployment yet.', {
        contact: 'api@graphiquestor.com',
    });
}

function basicAuth(keys: RazorpayKeys): string {
    return `Basic ${btoa(`${keys.keyId}:${keys.keySecret}`)}`;
}

export interface RazorpayOrder {
    id: string;
    amount: number;
    currency: string;
    status: string;
    receipt?: string | null;
}

export interface RazorpayPayment {
    id: string;
    order_id: string | null;
    status: string;
    amount: number;
    currency: string;
    email?: string | null;
    captured?: boolean;
}

export async function createOrder(
    env: ApiEnv,
    keys: RazorpayKeys,
    receipt: string,
): Promise<{ order: RazorpayOrder; mode: 'test' | 'live' }> {
    const response = await fetch(`${RAZORPAY_API}/orders`, {
        method: 'POST',
        headers: {
            Authorization: basicAuth(keys),
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            amount: PRODUCT.amount,
            currency: PRODUCT.currency,
            receipt,
            notes: { product: PRODUCT.id },
        }),
    });

    if (!response.ok) {
        const detail = await response.text();
        throw new Error(`razorpay order ${response.status}: ${detail.slice(0, 300)}`);
    }

    return { order: (await response.json()) as RazorpayOrder, mode: keys.mode };
}

export async function fetchPayment(keys: RazorpayKeys, paymentId: string): Promise<RazorpayPayment> {
    const response = await fetch(`${RAZORPAY_API}/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: basicAuth(keys) },
    });
    if (!response.ok) {
        const detail = await response.text();
        throw new Error(`razorpay payment ${response.status}: ${detail.slice(0, 300)}`);
    }
    return (await response.json()) as RazorpayPayment;
}

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
    );
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
    return Array.from(new Uint8Array(signature))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}

/** Razorpay's documented checkout signature: HMAC_SHA256(order_id|payment_id, secret). */
export async function verifyCheckoutSignature(
    keys: RazorpayKeys,
    orderId: string,
    paymentId: string,
    signature: string,
): Promise<boolean> {
    const expected = await hmacSha256Hex(keys.keySecret, `${orderId}|${paymentId}`);
    return timingSafeEqual(expected, signature.trim().toLowerCase());
}

export async function verifyWebhookSignature(
    secret: string,
    rawBody: string,
    signature: string | null,
): Promise<boolean> {
    if (!signature) return false;
    const expected = await hmacSha256Hex(secret, rawBody);
    return timingSafeEqual(expected, signature.trim().toLowerCase());
}

export function timingSafeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let mismatch = 0;
    for (let index = 0; index < a.length; index += 1) {
        mismatch |= a.charCodeAt(index) ^ b.charCodeAt(index);
    }
    return mismatch === 0;
}

export function newApiKey(): { key: string; prefix: string } {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const body = Array.from(bytes)
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    return { key: `gq_${body}`, prefix: `gq_${body.slice(0, 6)}` };
}

export async function sha256Hex(value: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}

