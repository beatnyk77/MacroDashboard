import { describe, expect, it } from 'vitest';
import { countdownText, daysUntil, formatDecisionDate, formatRate, formatTrillions, describeSourceRef, nextMeeting, stanceFrom, type CbMeeting } from '../cbWatch';

const m = (bank: CbMeeting['bank_code'], d: string, status: CbMeeting['status'] = 'scheduled'): CbMeeting => ({
    bank_code: bank, event_kind: 'policy_decision', meeting_start: null, decision_date: d, has_projections: null,
    date_basis: 'published', status, source_name: 'x', source_url: 'https://x', verified_at: '2026-12-06T10:00:00Z',
});

describe('cbWatch helpers', () => {
    it('picks the next scheduled decision and ignores removed dates', () => {
        const list = [m('FED', '2026-12-09', 'removed_at_source'), m('FED', '2027-01-27'), m('FED', '2026-12-20'), m('ECB', '2026-12-17')];
        expect(nextMeeting('FED', list, '2026-12-06')?.decision_date).toBe('2026-12-20');
        expect(nextMeeting('BOE', list, '2026-12-06')).toBeNull();
    });
    it('counts calendar days', () => {
        expect(daysUntil('2026-12-09', '2026-12-06')).toBe(3);
        expect(countdownText(0)).toBe('Today');
        expect(countdownText(1)).toBe('Tomorrow');
        expect(countdownText(3)).toBe('In 3 days');
    });
    it('formats dates in UTC', () => {
        expect(formatDecisionDate('2026-12-09')).toMatch(/Wed.*9.*Dec.*2026/);
    });
    it('stance uses a 50 bp dead band and refuses missing inputs', () => {
        expect(stanceFrom(3.875, 5.67)).toMatchObject({ stance: 'Accommodative', gapBp: -179 });
        expect(stanceFrom(4.0, 3.7)?.stance).toBe('Neutral');
        expect(stanceFrom(4.5, 3.7)?.stance).toBe('Restrictive');
        expect(stanceFrom(null, 3.7)).toBeNull();
        expect(stanceFrom(3.7, undefined)).toBeNull();
    });
    it('formats rates and money', () => {
        expect(formatRate(3.75, 4)).toBe('3.75-4.00%');
        expect(formatRate(4)).toBe('4.00%');
        expect(formatTrillions(16_540_653, 1_000_000, '€')).toBe('€16.5 tn');
        expect(formatTrillions(333.003, 1, '₹')).toBe('₹333 tn');
    });
    it('describes sources and never invents one', () => {
        expect(describeSourceRef('live_api:fred:DFEDTARU')).toBe('FRED · DFEDTARU');
        expect(describeSourceRef('computed:taylor_balanced:fred:X')?.startsWith('Computed from')).toBe(true);
        expect(describeSourceRef(null)).toBeNull();
    });
});
