import { describe, expect, it } from 'vitest';
import { doComputeFinancialConditions } from './index.ts';

type Row = { metric_id: string; as_of_date: string; value: number };

/** Minimal Supabase stand-in that, like PostgREST, returns at most 1000 rows per request. */
function fakeSupabase(rows: Row[]) {
  const upserts: Row[][] = [];
  let requests = 0;
  const client: any = {
    from() {
      let sorted = rows;
      const q: any = {
        select: () => q,
        in: (_c: string, ids: string[]) => { sorted = rows.filter((r) => ids.includes(r.metric_id)); return q; },
        order: () => q,
        range: (a: number, b: number) => {
          requests++;
          const ordered = [...sorted].sort((x, y) => x.as_of_date.localeCompare(y.as_of_date) || x.metric_id.localeCompare(y.metric_id));
          return Promise.resolve({ data: ordered.slice(a, Math.min(b, a + 999) + 1), error: null });
        },
        upsert: (chunk: Row[]) => { upserts.push(chunk); return Promise.resolve({ error: null }); },
      };
      return q;
    },
  };
  return { client, upserts, requestCount: () => requests };
}

function weekdays(start: string, n: number): string[] {
  const out: string[] = [];
  const d = new Date(start + 'T00:00:00Z');
  while (out.length < n) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

describe('compute-financial-conditions', () => {
  it('reads more than 1000 input rows and writes the FCI metrics', async () => {
    const dates = weekdays('2016-01-04', 1500);
    const ids = ['US_HY_OAS', 'US_10Y_TIPS_YIELD', 'US_YIELD_CURVE_10Y2Y', 'US_BROAD_DOLLAR', 'US_SP500_INDEX', 'GLOBAL_COMMODITIES_INDEX'];
    const rows: Row[] = [];
    ids.forEach((id, k) => dates.forEach((d, i) => rows.push({ metric_id: id, as_of_date: d, value: 100 + k * 10 + Math.sin(i / 20) * 5 + i * 0.01 })));
    expect(rows.length).toBeGreaterThan(5000);

    const { client, upserts, requestCount } = fakeSupabase(rows);
    const res = await doComputeFinancialConditions(client);

    expect(res.ok).toBe(true);
    expect(requestCount()).toBeGreaterThan(5);
    const written = new Set(upserts.flat().map((r) => r.metric_id));
    expect(written).toEqual(new Set([
      'BARCLAYS_GLOBAL_FCI', 'COMMODITIES_CYCLE_ZSCORE', 'FCI_CS_ZSCORE', 'FCI_R10Y_ZSCORE',
      'FCI_SLOPE_ZSCORE', 'FCI_FX_ZSCORE', 'FCI_EQUITY_ZSCORE',
    ]));
  });

  it('reports failure, not success, when there is too little history', async () => {
    const { client, upserts } = fakeSupabase([{ metric_id: 'US_HY_OAS', as_of_date: '2026-01-02', value: 3 }]);
    const res = await doComputeFinancialConditions(client);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Insufficient/);
    expect(upserts).toHaveLength(0);
  });
});
