/**
 * Client side of the API subscription checkout (Razorpay).
 *
 * Test and live are the same flow: the server decides the mode from the Razorpay
 * key pair it holds, so there is no token, price id or environment switch in the
 * client.
 */

export interface CheckoutProduct {
    id: string;
    name: string;
    description: string;
    days: number;
    requests_per_day: number;
}

export interface CheckoutOrder {
    order_id: string;
    key_id: string;
    amount: number;
    currency: string;
    mode: 'test' | 'live';
    product: CheckoutProduct;
    prefill?: { email?: string };
}

export interface IssuedKey {
    api_key: string;
    key_prefix: string;
    email: string;
    plan: string;
    requests_per_day: number;
    expires_at: string;
    payment_id: string;
    mode: 'test' | 'live';
    usage: string;
    warning: string;
}

export interface RazorpaySuccess {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
}

export class CheckoutError extends Error {
    code: string;
    status: number;

    constructor(code: string, message: string, status = 0) {
        super(message);
        this.name = 'CheckoutError';
        this.code = code;
        this.status = status;
    }
}

const ORDER_ENDPOINT = '/api/v1/checkout/order';
const VERIFY_ENDPOINT = '/api/v1/checkout/verify';
const CHECKOUT_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

async function readError(response: Response, fallback: string): Promise<CheckoutError> {
    try {
        const body = (await response.json()) as { error?: string; message?: string };
        return new CheckoutError(body.error ?? 'request_failed', body.message ?? fallback, response.status);
    } catch {
        return new CheckoutError('request_failed', fallback, response.status);
    }
}

export async function createOrder(email: string): Promise<CheckoutOrder> {
    const response = await fetch(ORDER_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
    });
    if (!response.ok) {
        throw await readError(response, 'Could not start the checkout.');
    }
    return (await response.json()) as CheckoutOrder;
}

export async function verifyPayment(payload: RazorpaySuccess & { email: string }): Promise<IssuedKey> {
    const response = await fetch(VERIFY_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        throw await readError(response, 'Could not confirm the payment.');
    }
    return (await response.json()) as IssuedKey;
}

export function loadRazorpayScript(): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    if (window.Razorpay) return Promise.resolve(true);

    return new Promise((resolve) => {
        const existing = document.querySelector<HTMLScriptElement>(`script[src="${CHECKOUT_SCRIPT}"]`);
        if (existing) {
            existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
            existing.addEventListener('error', () => resolve(false));
            return;
        }
        const script = document.createElement('script');
        script.src = CHECKOUT_SCRIPT;
        script.async = true;
        script.onload = () => resolve(Boolean(window.Razorpay));
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
}

export interface OpenCheckoutArgs {
    order: CheckoutOrder;
    email: string;
    onSuccess: (response: RazorpaySuccess) => void;
    onDismiss: () => void;
}

export function openCheckout({ order, email, onSuccess, onDismiss }: OpenCheckoutArgs): void {
    const Razorpay = window.Razorpay;
    if (!Razorpay) throw new CheckoutError('checkout_script_missing', 'Razorpay Checkout did not load.');

    const checkout = new Razorpay({
        key: order.key_id,
        order_id: order.order_id,
        amount: order.amount,
        currency: order.currency,
        name: 'GraphiQuestor',
        description: order.product.description,
        prefill: { email },
        notes: { product: order.product.id },
        theme: { color: '#3b82f6' },
        handler: (response: RazorpaySuccess) => onSuccess(response),
        modal: { ondismiss: () => onDismiss() },
    });
    checkout.open();
}

declare global {
    interface Window {
        Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
    }
}
