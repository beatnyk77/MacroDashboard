import { describe, expect, it } from 'vitest';
import { fromBojMonetaryBase, fromFredJpnAssets } from './boj.ts';

describe('BoJ balance sheet ingestion', () => {
    it('converts FRED JPNASSETS (100 million JPY) to trillion JPY', () => {
        expect(fromFredJpnAssets([
            { date: '2026-09-01', value: '6250253' },
            { date: '2026-08-01', value: '.' },
        ])).toEqual([{
            metric_id: 'BOJ_TOTAL_ASSETS_TRJPY',
            as_of_date: '2026-09-01',
            value: 625.0253,
            provenance: 'api_live',
            source_ref: 'live_api:fred:JPNASSETS',
        }]);
    });

    it('maps the BoJ MABS1AN11 response to monthly trillion-JPY rows', () => {
        const body = {
            STATUS: 200,
            RESULTSET: [{
                SERIES_CODE: 'MABS1AN11',
                UNIT: '100 million yen',
                VALUES: { SURVEY_DATES: [202608, 202609, 202610], VALUES: [5430070, 5328464, null] },
            }],
        };
        expect(fromBojMonetaryBase(body)).toEqual([
            { metric_id: 'BOJ_MONETARY_BASE_TRJPY', as_of_date: '2026-08-01', value: 543.007, provenance: 'api_live', source_ref: 'live_api:boj:MABS1AN11' },
            { metric_id: 'BOJ_MONETARY_BASE_TRJPY', as_of_date: '2026-09-01', value: 532.8464, provenance: 'api_live', source_ref: 'live_api:boj:MABS1AN11' },
        ]);
    });

    it('refuses to write when the BoJ unit is not 100 million yen', () => {
        const body = { RESULTSET: [{ SERIES_CODE: 'MABS1AN11', UNIT: 'billion yen', VALUES: { SURVEY_DATES: [202609], VALUES: [532] } }] };
        expect(() => fromBojMonetaryBase(body)).toThrow(/unit changed/);
    });
});

import { REER_SERIES, summarizeSources } from './sources.ts';

describe('central bank source bookkeeping', () => {
    it('uses the BIS broad REER series that exist on FRED', () => {
        expect(REER_SERIES.map((s) => s.fred_id)).toEqual(['RBINBIS', 'RBCNBIS', 'RBBRBIS', 'RBTRBIS']);
        expect(REER_SERIES.map((s) => s.id)).toEqual(['REER_INDEX_IN', 'REER_INDEX_CN', 'REER_INDEX_BR', 'REER_INDEX_TR']);
    });

    it('reports a source that wrote nothing as empty', () => {
        expect(summarizeSources([
            { source: 'boj', upserted: 120 },
            { source: 'bis', upserted: 0 },
        ])).toEqual({ counts: { boj: 120, bis: 0 }, empty: ['bis'], total: 120 });
    });

    it('has no empty sources when everything wrote rows', () => {
        expect(summarizeSources([{ source: 'ecb', upserted: 4 }]).empty).toEqual([]);
    });
});

import { parseBoeCsv } from './sources.ts';
describe('BoE IADB parsing', () => {
    it('parses the CSV into ISO dates', () => {
        expect(parseBoeCsv('DATE,RPQB75A\n31 Mar 2025,861868\n30 Jun 2025,855389\n', 'RPQB75A')).toEqual([
            { date: '2025-03-31', value: 861868 },
            { date: '2025-06-30', value: 855389 },
        ]);
    });
    it('returns nothing for an error page or another series', () => {
        expect(parseBoeCsv('<!DOCTYPE html><html>', 'RPQB75A')).toEqual([]);
        expect(parseBoeCsv('DATE,OTHER\n31 Mar 2025,1\n', 'RPQB75A')).toEqual([]);
    });
});

import { m2YoyFromSeries } from './sources.ts';
describe('China M2 growth', () => {
    it('computes year-on-year from monthly levels', () => {
        expect(m2YoyFromSeries([
            { date: '2025-10', value: '3300000' },
            { date: '2026-10', value: '3590550.61' },
        ])).toEqual({ value: 8.8, date: '2026-10-01' });
    });
    it('returns null without a year-ago point', () => {
        expect(m2YoyFromSeries([{ date: '2026-10', value: '1' }])).toBeNull();
        expect(m2YoyFromSeries([])).toBeNull();
    });
});
