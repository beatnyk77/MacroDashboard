/**
 * Cloudflare Pages middleware: server-side trailing-slash 301s for crawlers.
 *
 * Production runs on Cloudflare Pages, where the Netlify `seo-routing` edge function does not
 * exist. Without this, the `/* /index.html 200` SPA fallback makes Pages answer a request such
 * as /labs/sovereign-stress with a 308 to "/", which Search Console reports as
 * "Page with redirect" / server errors. Same decision logic as the Netlify edge function.
 */
import { decideRoute } from '../netlify/edge-functions/lib/routing-rules';
import {
    APP_ROUTE_PATTERNS,
    PASS_THROUGH_ROUTE_PATTERNS,
} from '../netlify/edge-functions/lib/known-routes.generated';

type PagesContext = { request: Request; next: () => Promise<Response> };

export function slashRedirect(request: Request): Response | null {
    if (request.method !== 'GET' && request.method !== 'HEAD') return null;
    const url = new URL(request.url);
    if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/api/')) return null;
    const decision = decideRoute(url.pathname, APP_ROUTE_PATTERNS, PASS_THROUGH_ROUTE_PATTERNS);
    if (decision.type !== 'redirect') return null;
    return new Response(null, {
        status: 301,
        headers: { Location: `${decision.location}${url.search}` },
    });
}

export const onRequest = async (context: PagesContext): Promise<Response> =>
    slashRedirect(context.request) ?? context.next();
