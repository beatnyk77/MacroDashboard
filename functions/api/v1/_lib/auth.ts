/**
 * API key authentication.
 *
 * Keys are stored as SHA-256 hashes in `public.api_keys`. Validation, the daily
 * quota and the usage counter live in one SECURITY DEFINER function
 * (`api_key_check`) so this Worker never needs a service key to read the table,
 * and the plaintext key never reaches the database.
 */
import { ApiEnv, apiError, sbRpc } from './core';

export interface KeyCheck {
    valid: boolean;
    reason?: string;
    plan?: string;
    limit?: number;
    remaining?: number;
    expires_at?: string | null;
}

export interface Authorised {
    ok: true;
    plan: string;
    limit: number;
    remaining: number;
    expires_at: string | null;
}

export type AuthResult = Authorised | { ok: false; response: Response };

export function bearerToken(request: Request): string | null {
    const header = request.headers.get('Authorization') ?? request.headers.get('authorization');
    if (!header) return null;
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    return match ? match[1].trim() : null;
}

export async function authenticate(request: Request, env: ApiEnv): Promise<AuthResult> {
    const token = bearerToken(request);
    if (!token) {
        return {
            ok: false,
            response: apiError(401, 'missing_api_key', 'Send the key from /api-access as `Authorization: Bearer <key>`.', {
                docs: 'https://graphiquestor.com/api-docs/',
            }),
        };
    }

    let result: KeyCheck;
    try {
        result = await sbRpc<KeyCheck>(env, 'api_key_check', { p_key: token });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        // PGRST202: the function does not exist yet (migration not applied).
        if (/PGRST202|does not exist|Could not find the function/i.test(message)) {
            return {
                ok: false,
                response: apiError(
                    503,
                    'api_keys_not_provisioned',
                    'API keys are not provisioned on this deployment yet. The api_keys migration has not been applied.',
                ),
            };
        }
        return { ok: false, response: apiError(502, 'auth_backend_error', 'Could not validate the API key.') };
    }

    if (!result || typeof result.valid !== 'boolean') {
        return { ok: false, response: apiError(502, 'auth_backend_error', 'Could not validate the API key.') };
    }

    if (!result.valid) {
        if (result.reason === 'rate_limited') {
            return {
                ok: false,
                response: apiError(429, 'rate_limited', 'Daily request quota reached for this key.', {
                    limit: result.limit ?? null,
                    plan: result.plan ?? null,
                }),
            };
        }
        if (result.reason === 'expired') {
            return {
                ok: false,
                response: apiError(402, 'subscription_expired', 'This API key has expired. Renew at /api-access.', {
                    expires_at: result.expires_at ?? null,
                }),
            };
        }
        return {
            ok: false,
            response: apiError(401, 'invalid_api_key', 'That API key is not recognised.', {
                docs: 'https://graphiquestor.com/api-docs/',
            }),
        };
    }

    return {
        ok: true,
        plan: result.plan ?? 'free',
        limit: result.limit ?? 100,
        remaining: result.remaining ?? 0,
        expires_at: result.expires_at ?? null,
    };
}

export function quotaHeaders(auth: Authorised): Record<string, string> {
    return {
        'X-RateLimit-Limit': String(auth.limit),
        'X-RateLimit-Remaining': String(auth.remaining),
        'X-RateLimit-Plan': auth.plan,
    };
}
