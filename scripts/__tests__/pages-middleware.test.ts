import { describe, it, expect } from 'vitest';
import { slashRedirect } from '../../functions/_middleware';

const req = (path: string, method = 'GET') => new Request(`https://graphiquestor.com${path}`, { method });

describe('Cloudflare Pages trailing-slash middleware', () => {
    it('301s a known app route without a trailing slash to the slashed URL', () => {
        const res = slashRedirect(req('/labs/sovereign-stress?x=1'));
        expect(res?.status).toBe(301);
        expect(res?.headers.get('Location')).toBe('/labs/sovereign-stress/?x=1');
    });
    it('passes through slashed routes, the homepage, assets and api calls', () => {
        expect(slashRedirect(req('/labs/sovereign-stress/'))).toBeNull();
        expect(slashRedirect(req('/'))).toBeNull();
        expect(slashRedirect(req('/assets/index.js'))).toBeNull();
        expect(slashRedirect(req('/api/v1/metrics/UST_10Y_YIELD/export'))).toBeNull();
    });
    it('does not redirect unknown paths (they fall through to the 404 page)', () => {
        expect(slashRedirect(req('/definitely-not-a-page'))).toBeNull();
    });
    it('does not redirect POST requests', () => {
        expect(slashRedirect(req('/labs/sovereign-stress', 'POST'))).toBeNull();
    });
});
