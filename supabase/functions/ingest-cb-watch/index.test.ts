import { describe, expect, it } from 'vitest';
import { fromBojCallRate, fromBojM2, fromBoeSeries, fromChinadata, fromEcbM2Csv, fromFredObservations, fromImfGold, ouncesToTonnes, summarizeSources } from './sources.ts';
import { diffCalendar, parseBoeCalendar, parseBojCalendar, parseEcbCalendar, parseFedCalendar, parseRbiCalendar, pbocLprFixings } from './calendars.ts';

describe('policy rate parsers', () => {
  it('keeps real FRED observations and drops "." gaps', () => {
    expect(fromFredObservations('CBW_ECB_DFR', 'ECBDFR', [{ date: '2026-12-04', value: '2.50' }, { date: '2026-12-03', value: '.' }])).toEqual([
      { metric_id: 'CBW_ECB_DFR', as_of_date: '2026-12-04', value: 2.5, provenance: 'api_live', source_ref: 'live_api:fred:ECBDFR' },
    ]);
  });
  it('parses the BoE IADB CSV and ignores an HTML error page', () => {
    const csv = 'DATE,RPMB53Q\n30 Sep 2026,3070305\n31 Oct 2026,3079219\n';
    expect(fromBoeSeries('CBW_BOE_M4EX_MN_GBP', 'RPMB53Q', csv).map((r) => [r.as_of_date, r.value])).toEqual([['2026-09-30', 3070305], ['2026-10-31', 3079219]]);
    expect(fromBoeSeries('X', 'RPMB53Q', '<head><title>Object moved</title></head>')).toEqual([]);
  });
  it('maps BoJ call rate, skipping null days, and refuses a changed unit', () => {
    const body = { RESULTSET: [{ SERIES_CODE: 'STRDCLUCON', UNIT: 'percent per annum', VALUES: { SURVEY_DATES: [20261130, 20261201, 20261202], VALUES: [null, 1.227, 1.227] } }] };
    expect(fromBojCallRate(body).map((r) => r.as_of_date)).toEqual(['2026-12-01', '2026-12-02']);
    expect(() => fromBojCallRate({ RESULTSET: [{ SERIES_CODE: 'STRDCLUCON', UNIT: 'bp', VALUES: {} }] })).toThrow(/unit changed/);
  });
  it('converts BoJ M2 from 100 million yen to trillion yen', () => {
    const body = { RESULTSET: [{ SERIES_CODE: 'MAM1NAM2M2MO', UNIT: '100 million yen', VALUES: { SURVEY_DATES: [202610], VALUES: [12913808] } }] };
    expect(fromBojM2(body)[0]).toMatchObject({ as_of_date: '2026-10-01', value: 1291.3808 });
  });
  it('reads chinadata.live rates and converts M2 to trillion CNY', () => {
    const rate = { success: true, data: { unit: '%', source: 'PBC', data: [{ date: '2026-11', value: '1.4' }] } };
    expect(fromChinadata('CBW_PBOC_RR7D', 'china-reverse-repo-rate-7d', 'rate', rate)[0]).toMatchObject({ as_of_date: '2026-11-01', value: 1.4 });
    const m2 = { success: true, data: { unit: '100M CNY', data: [{ date: '2026-10', value: '3590550.61' }] } };
    expect(fromChinadata('CBW_CN_M2_TRCNY', 'china-m2-money-supply', 'm2', m2)[0].value).toBe(359.0551);
    expect(() => fromChinadata('X', 's', 'rate', { success: false, error: 'Dataset not found' })).toThrow(/Dataset not found/);
    expect(() => fromChinadata('X', 's', 'rate', { success: true, data: { unit: 'bp', data: [] } })).toThrow(/unit changed/);
  });
  it('parses ECB M2 and insists on millions', () => {
    const h = 'KEY,TIME_PERIOD,OBS_VALUE,UNIT_MULT';
    const k = 'BSI.M.U2.Y.V.M20.X.1.U2.2300.Z01.E';
    expect(fromEcbM2Csv(`${h}\n${k},2026-10,16540653,6`)[0]).toMatchObject({ as_of_date: '2026-10-01', value: 16540653 });
    expect(() => fromEcbM2Csv(`${h}\n${k},2026-10,16540653,9`)).toThrow(/UNIT_MULT/);
  });
});

describe('IMF IRFCL gold', () => {
  const body = {
    dataSets: [{ series: {
      '0:0:0:0': { observations: { 0: [261499000] } },
      '1:0:1:0': { observations: { 0: [0] } },
      '1:0:2:0': { observations: { 0: [9976041.279] } },
    } }],
    structure: { dimensions: {
      series: [
        { id: 'COUNTRY', values: [{ id: 'USA' }, { id: 'GBR' }] },
        { id: 'INDICATOR', values: [{ id: 'IRFCLDT1_IRFCL56V_FTO' }] },
        { id: 'SECTOR', values: [{ id: 'S1XS1311' }, { id: 'S1X' }, { id: 'S1XS1311' }] },
        { id: 'FREQUENCY', values: [{ id: 'M' }] },
      ],
      observation: [{ values: [{ id: '2026-M10' }] }],
    } },
  };
  it('converts fine troy ounces to tonnes and keeps one sector per area', () => {
    expect(ouncesToTonnes(261499000)).toBe(8133.5281);
    const rows = fromImfGold(body);
    expect(rows.map((r) => [r.metric_id, r.as_of_date])).toEqual([['CBW_GOLD_TONNES_US', '2026-10-01'], ['CBW_GOLD_TONNES_GB', '2026-10-01']]);
    expect(rows[0].metadata).toMatchObject({ fine_troy_ounces: 261499000, sector: 'S1XS1311' });
  });
  it('throws when the structure is missing', () => {
    expect(() => fromImfGold({})).toThrow(/no series structure/);
  });
});

describe('source summary', () => {
  it('flags a source that wrote nothing', () => {
    expect(summarizeSources([{ source: 'a', upserted: 3 }, { source: 'b', upserted: 0 }]).empty).toEqual(['b']);
  });
});

describe('calendar parsers', () => {
  it('Fed: takes second day of ranges, ignores minutes dates and the 2028 note', () => {
    const t = '2026 FOMC Meetings January 27-28 Minutes: (Released February 18, 2026) December 8-9* Statement 2027 FOMC Meetings January 26-27 November 16-17 Note: A two-day meeting is scheduled for January 25-26, 2028. Last Update: November 18, 2026';
    const rows = parseFedCalendar(t);
    expect(rows.map((r) => r.decision_date)).toEqual(['2026-01-28', '2026-12-09', '2027-01-27', '2027-11-17']);
    expect(rows.find((r) => r.decision_date === '2026-12-09')?.has_projections).toBe(true);
  });
  it('ECB: pairs day 1 with day 2', () => {
    const t = '16/12/2026 Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 1) 17/12/2026 Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 2), followed by press conference 24/02/2027 Governing Council of the ECB: non-monetary policy meeting (virtual)';
    expect(parseEcbCalendar(t)).toEqual([{ bank_code: 'ECB', event_kind: 'policy_decision', meeting_start: '2026-12-16', decision_date: '2026-12-17', has_projections: null }]);
  });
  it('BoE: reads dates per year and flags Monetary Policy Report months', () => {
    const t = '2026 confirmed dates Thursday 5 November November MPC Summary and minutes and November Monetary Policy Report Thursday 17 December December MPC Summary and minutes Current Bank Rate 4% 2027 confirmed dates Thursday 4 February February MPC Summary and minutes and February Monetary Policy Report Thursday 18 March March MPC Summary and minutes Monetary Policy Committee Reports and announcements Monetary Policy Report - November 2026';
    const rows = parseBoeCalendar(t);
    expect(rows.map((r) => [r.decision_date, r.has_projections])).toEqual([['2026-11-05', true], ['2026-12-17', false], ['2027-02-04', true], ['2027-03-18', false]]);
  });
  it('BoJ: uses the second day of each two-day meeting', () => {
    const t = 'Table : 2026 Date of MPM Release Schedule Dec. 17 (Thurs.), 18 (Fri.) - Dec. 28 (Mon.) Jan. 27 (Wed.), 2027 Note: x 2027 Table : 2027 Date of MPM Release Jan. 21 (Thurs.), 22 (Fri.) Jan. 22 (Fri.) Feb. 1 (Mon.) Sept. 21 (Tues.), 22 (Wed.) -';
    expect(parseBojCalendar(t).map((r) => r.decision_date)).toEqual(['2026-12-18', '2027-01-22', '2027-09-22']);
  });
  it('RBI: decision on the last day of each MPC meeting', () => {
    const t = 'April 6, 7 and 8, 2026 December 2, 3 and 4, 2026 February 3, 4 and 5, 2027 (Brij Raj)';
    expect(parseRbiCalendar(t).map((r) => r.decision_date)).toEqual(['2026-04-08', '2026-12-04', '2027-02-05']);
  });
  it('fails loudly when a layout changes', () => {
    expect(() => parseFedCalendar('nothing here')).toThrow(/no meeting dates/);
    expect(() => parseRbiCalendar('nothing here')).toThrow(/no meeting dates/);
  });
  it('PBoC LPR fixing moves a weekend 20th to Monday and is never "published"', () => {
    const r = pbocLprFixings(2026, 12, 2);
    expect(r.map((x) => x.decision_date)).toEqual(['2026-12-21', '2027-01-20']);
  });
  it('diff reports additions and removals of future dates only', () => {
    expect(diffCalendar(['2026-12-09', '2027-01-27'], ['2026-12-09', '2027-01-26', '2025-01-01'], '2026-12-06')).toEqual({ added: ['2027-01-27'], removed_at_source: ['2027-01-26'], unchanged: 1 });
  });
});

import { fromRbiDbieM3 } from './sources.ts';
describe('fromRbiDbieM3', () => {
  const body = { units: 'Rupees crores', data: [
    { date: '2026-10-15', values: { m3: 33300300 } },
    { date: '2026-09-30', values: { m3: null } },
    { date: '2020-01-31', values: { m3: 1000 } },
  ] };
  it('converts crore to trillion INR, skips nulls and old rows', () => {
    const rows = fromRbiDbieM3(body, '2024-12-01');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ metric_id: 'CBW_IN_M3_TRINR', as_of_date: '2026-10-15', value: 333.003 });
  });
  it('throws when units change', () => {
    expect(() => fromRbiDbieM3({ ...body, units: 'Rupees millions' }, '2024-12-01')).toThrow(/units/);
  });
});

import { computeFedTaylor, fromSepMedian } from './sources.ts';
describe('computeFedTaylor', () => {
  const pce = [{ date: '2025-10-01', value: '100' }, { date: '2026-10-01', value: '103' }];
  const base = { corePce: pce, unrate: [{ date: '2026-10-01', value: '4.0' }], nrou: [{ date: '2026-07-01', value: '4.2' }], sepLongRun: [{ date: '2026-09-16', value: '3.2' }] };
  it('applies the stated formula', () => {
    const [r] = computeFedTaylor(base);
    // r*=1.2, pi=3, 0.5*(3-2)=0.5, 2*(4.2-4.0)=0.4 -> 1.2+3+0.5+0.4 = 5.1
    expect(r.value).toBe(5.1);
    expect(r.metadata?.core_pce_yoy_pct).toBe(3);
  });
  it('throws on missing inputs', () => {
    expect(() => computeFedTaylor({ ...base, nrou: [] })).toThrow();
  });
  it('maps SEP median rows', () => {
    expect(fromSepMedian([{ date: '2028-01-01', value: '3.9' }])[0]).toMatchObject({ metric_id: 'CBW_FED_SEP_MEDIAN', value: 3.9 });
  });
});
