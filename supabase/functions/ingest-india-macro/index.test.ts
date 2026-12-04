import { describe, expect, it } from 'vitest';
import { parseCpi, parseIip, wpiHeadline, yoy, monthDate } from './mospi.ts';

describe('MoSPI parsers', () => {
  it('keeps only All India combined CPI General', () => {
    const rows = [
      { state: 'All India', sector: 'Rural', division: 'CPI (General)', year: '2026', month: 'October', inflation: '6.63' },
      { state: 'All India', sector: 'Combined', division: 'CPI (General)', year: '2026', month: 'October', inflation: '6.09' },
      { state: 'Kerala', sector: 'Combined', division: 'CPI (General)', year: '2026', month: 'October', inflation: '3.46' },
      { state: 'All India', sector: 'Combined', division: 'Food and beverages', year: '2026', month: 'October', inflation: '8.51' },
    ];
    expect(parseCpi(rows)).toEqual([{ date: '2026-10-01', value: 6.09 }]);
  });
  it('parses IIP general growth', () => {
    expect(parseIip([{ type: 'General', year: 2026, month: 'March', growth_rate: '4.1' }, { type: 'Sectoral', year: 2026, month: 'March', growth_rate: '5.5' }]))
      .toEqual([{ date: '2026-03-01', value: 4.1 }]);
  });
  it('finds the WPI headline row and computes yoy', () => {
    const rows = [{ majorgroup: 'Primary articles', group: 'Food articles', year: 2026, month: 'April', index_value: '202' }, { majorgroup: 'Wholesale price index', group: null, year: 2026, month: 'April', index_value: '167' }];
    expect(wpiHeadline(rows)).toEqual({ date: '2026-04-01', index: 167 });
    expect(yoy(167, 154.2)).toBe(8.3);
  });
  it('rejects unknown months', () => { expect(monthDate(2026, 'Foo')).toBeNull(); });
});

import { parseRepoRate, istDate } from './rbi.ts';
describe('RBI repo rate', () => {
  it('reads the Current Rates box', () => {
    const html = '<div>Current Rates</div><b>Policy&nbsp; Rates</b><span>Policy Repo Rate</span> : <span>6.00%</span><span>Standing Deposit Facility Rate : 5.75%</span>';
    expect(parseRepoRate(html)).toBe(6);
  });
  it('returns null when the layout changes or value is absurd', () => {
    expect(parseRepoRate('<p>nothing here</p>')).toBeNull();
    expect(parseRepoRate('Policy Repo Rate : 99.00%')).toBeNull();
  });
  it('dates in IST', () => {
    expect(istDate(new Date('2026-12-04T20:00:00Z'))).toBe('2026-12-05');
  });
});
