import { describe, it, expect } from 'vitest';
import { buildNotebookPayload, plainTextFromPayload } from '../regime-digest/notebook';

const regime = { label: 'RISK_OFF' as const, confidence: 74, daysInRegime: 35, compositeScore: 40 };

describe('monthly regime notebook: month-on-month claims', () => {
    it('compares against the previous month, not against itself', () => {
        const payload = buildNotebookPayload({
            yearMonth: '2026-12',
            now: new Date('2026-12-02T00:00:00Z'),
            points: [
                { id: 'DXY_INDEX', value: 101.96, asOf: '2026-11-01' },
                { id: 'DXY_INDEX', value: 104.01, asOf: '2026-12-01' },
                { id: 'GOLD_PRICE_USD', value: 3885, asOf: '2026-11-01' },
                { id: 'GOLD_PRICE_USD', value: 3669, asOf: '2026-12-01' },
            ],
            regime,
            history: [],
            briefLinks: [],
            editionNumber: 12,
        });

        const gold = payload.thesis.find((l) => l.startsWith('Gold'));
        const dxy = payload.thesis.find((l) => l.startsWith('DXY'));

        // November printed 3,885 and December 3,669: a fall, not "unchanged ... (+0.00%)".
        expect(gold).toContain('fell');
        expect(gold).toContain('-5.56%');
        expect(dxy).toContain('rose');
        expect(payload.thesis.join(' ')).not.toContain('was unchanged');
        expect(payload.movers.down.map((m) => m.id)).toContain('GOLD_PRICE_USD');
    });

    it('says the prior month is unavailable instead of claiming no change', () => {
        const payload = buildNotebookPayload({
            yearMonth: '2026-12',
            now: new Date('2026-12-02T00:00:00Z'),
            points: [
                { id: 'DXY_INDEX', value: 104.01, asOf: '2026-12-01' },
                { id: 'GOLD_PRICE_USD', value: 3669, asOf: '2026-12-01' },
            ],
            regime,
            history: [],
            briefLinks: [],
            editionNumber: 12,
        });

        expect(payload.thesis.join(' ')).toContain('prior month unavailable');
        expect(payload.thesis.join(' ')).not.toContain('was unchanged');

        const text = plainTextFromPayload(payload);
        expect(text).not.toContain('Biggest movers (up):');
        expect(text).toContain('no metric had a comparable prior month');
    });
});
