// deno-lint-ignore-file no-explicit-any
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, no-inner-declarations */
import { createClient } from '@supabase/supabase-js';
import { serveIngest, IngestResult } from '../_shared/handler.ts';

/** Errors from this invocation; surfaced in the response meta so a failed write is never silent. */
const feedErrors: string[] = [];

async function upsertChecked(supabase: any, table: string, rows: any[], onConflict: string): Promise<number> {
  if (rows.length === 0) return 0;
  const { error } = await supabase.from(table).upsert(rows, { onConflict });
  if (error) {
    feedErrors.push(`${table}: ${error.message}`);
    console.error(`[EnergyOil] upsert into ${table} failed: ${error.message}`);
    return 0;
  }
  return rows.length;
}

const MONTH_CODES = 'FGHJKMNQUVXZ';
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function wtiTicker(year: number, month0: number): string {
  return `CL${MONTH_CODES[month0]}${String(year).slice(-2)}.NYM`;
}

function getCL2Ticker(shortName?: string): { ticker: string; fallback: string } {
  const now = new Date();
  if (shortName) {
    const match = shortName.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{2,4})/i);
    if (match) {
      const monthStr = match[1];
      const yearStr = match[2];
      const monthIndex = MONTH_NAMES.findIndex((m) => m.toLowerCase() === monthStr.toLowerCase());
      const year = yearStr.length === 2 ? 2000 + parseInt(yearStr) : parseInt(yearStr);
      if (monthIndex !== -1 && !isNaN(year)) {
        const cl2Month = (monthIndex + 1) % 12;
        const cl2Year = monthIndex === 11 ? year + 1 : year;
        const cl3Month = (monthIndex + 2) % 12;
        const cl3Year = monthIndex >= 10 ? year + 1 : year;
        return { ticker: wtiTicker(cl2Year, cl2Month), fallback: wtiTicker(cl3Year, cl3Month) };
      }
    }
  }
  const day = now.getUTCDate();
  const month = now.getUTCMonth();
  const year = now.getUTCFullYear();
  const offset = day >= 15 ? 3 : 2;
  const cl2Month = (month + offset) % 12;
  const cl2Year = month + offset >= 12 ? year + 1 : year;
  const cl3Month = (month + offset + 1) % 12;
  const cl3Year = month + offset + 1 >= 12 ? year + 1 : year;
  return { ticker: wtiTicker(cl2Year, cl2Month), fallback: wtiTicker(cl3Year, cl3Month) };
}

function classifyRegime(spread: number): 'OVERSUPPLY' | 'NORMAL' | 'TIGHTENING' | 'STRESSED' | 'EXTREME' {
  if (spread > 16) return 'EXTREME';
  if (spread > 10) return 'STRESSED';
  if (spread > 5) return 'TIGHTENING';
  if (spread < -5) return 'OVERSUPPLY';
  return 'NORMAL';
}

async function fetchYahooHistory(ticker: string): Promise<Array<{ date: string; close: number }>> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=3mo`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible)' } });
  if (!res.ok) throw new Error(`Yahoo HTTP ${res.status} for ${ticker}`);
  const json = (await res.json()) as any;
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`No chart result from Yahoo for ${ticker}`);
  const timestamps: number[] = result.timestamp ?? [];
  const closes: (number | null)[] = result.indicators?.quote?.[0]?.close ?? [];
  return timestamps
    .map((ts, i) => ({ date: new Date(ts * 1000).toISOString().slice(0, 10), close: closes[i] ?? 0 }))
    .filter((r) => r.close > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
}

async function ingestOilSpreads(supabase: any, fredKey?: string): Promise<number> {
  const cl1Url = `https://query1.finance.yahoo.com/v8/finance/chart/CL%3DF?interval=1d&range=3mo`;
  const cl1Res = await fetch(cl1Url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible)' } });
  if (!cl1Res.ok) return 0;
  const cl1Json = (await cl1Res.json()) as any;
  const cl1Result = cl1Json?.chart?.result?.[0];
  if (!cl1Result) return 0;

  const cl1Timestamps: number[] = cl1Result.timestamp ?? [];
  const cl1Closes: (number | null)[] = cl1Result.indicators?.quote?.[0]?.close ?? [];
  const cl1Series = cl1Timestamps
    .map((ts, i) => ({ date: new Date(ts * 1000).toISOString().slice(0, 10), close: cl1Closes[i] ?? 0 }))
    .filter((r) => r.close > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (cl1Series.length === 0) return 0;

  const shortName = cl1Result.meta?.shortName;
  const { ticker: cl2Primary, fallback: cl2Fallback } = getCL2Ticker(shortName);

  let cl2Series: Array<{ date: string; close: number }> = [];
  let cl2TickerUsed = cl2Primary;
  try {
    cl2Series = await fetchYahooHistory(cl2Primary);
  } catch (_) {
    try {
      cl2Series = await fetchYahooHistory(cl2Fallback);
      cl2TickerUsed = cl2Fallback;
    } catch {
      feedErrors.push('oil_market_spread: CL2 unavailable, spread rows skipped');
    }
  }

  // No second-month contract, no spread: never substitute a synthetic CL2.
  const cl2Map = new Map(cl2Series.map((r) => [r.date, r.close]));
  const aligned: Array<{ date: string; cl1: number; cl2: number }> = cl1Series
    .filter((r) => cl2Map.has(r.date))
    .map((r) => ({ date: r.date, cl1: r.close, cl2: cl2Map.get(r.date)! }));

  const now = new Date().toISOString();
  const rows = aligned.map((d, i) => {
    const spread = d.cl1 - d.cl2;
    const prev = aligned[i + 1];
    const prev3 = aligned[i + 3];
    return {
      date: d.date,
      front_price: Math.round(d.cl1 * 100) / 100,
      next_price: Math.round(d.cl2 * 100) / 100,
      spread: Math.round(spread * 100) / 100,
      regime: classifyRegime(spread),
      change_1d: prev ? Math.round((spread - (prev.cl1 - prev.cl2)) * 100) / 100 : 0,
      change_3d: prev3 ? Math.round((spread - (prev3.cl1 - prev3.cl2)) * 100) / 100 : 0,
      computed_at: now,
      metadata: { source: 'Yahoo Finance', cl1_ticker: 'CL=F', cl2_ticker: cl2TickerUsed },
    };
  });

  const spreadWritten = await upsertChecked(supabase, 'oil_market_spread', rows.slice(0, 60), 'date');

  // Spot prices
  const spotObs: any[] = [];
  for (const r of cl1Series.slice(0, 10)) {
    spotObs.push({
      metric_id: 'WTI_CRUDE_PRICE',
      as_of_date: r.date,
      value: Math.round(r.close * 100) / 100,
      last_updated_at: now,
      metadata: { source: 'Yahoo', ticker: 'CL=F', unit: 'USD/bbl' },
    });
  }

  try {
    const bzSeries = await fetchYahooHistory('BZ=F');
    for (const r of bzSeries.slice(0, 10)) {
      spotObs.push({
        metric_id: 'BRENT_CRUDE_PRICE',
        as_of_date: r.date,
        value: Math.round(r.close * 100) / 100,
        last_updated_at: now,
        metadata: { source: 'Yahoo', ticker: 'BZ=F', unit: 'USD/bbl' },
      });
    }
  } catch (_) {
    // Non-fatal fallback
  }

  // Ingest RBOB Gasoline (RB=F) and Heating Oil / Diesel (HO=F) to compute 3:2:1 Crack Spread
  try {
    const [rbSeries, hoSeries] = await Promise.all([
      fetchYahooHistory('RB=F').catch(() => []),
      fetchYahooHistory('HO=F').catch(() => []),
    ]);

    for (const r of rbSeries.slice(0, 10)) {
      spotObs.push({
        metric_id: 'RBOB_GASOLINE_PRICE',
        as_of_date: r.date,
        value: Math.round(r.close * 1000) / 1000,
        last_updated_at: now,
        metadata: { source: 'Yahoo', ticker: 'RB=F', unit: 'USD/gal' },
      });
    }

    for (const r of hoSeries.slice(0, 10)) {
      spotObs.push({
        metric_id: 'HEATING_OIL_PRICE',
        as_of_date: r.date,
        value: Math.round(r.close * 1000) / 1000,
        last_updated_at: now,
        metadata: { source: 'Yahoo', ticker: 'HO=F', unit: 'USD/gal' },
      });
    }

    // Compute 3:2:1 crack spread: [(2 * RB * 42) + (1 * HO * 42) - (3 * WTI)] / 3
    const rbMap = new Map(rbSeries.map((r) => [r.date, r.close]));
    const hoMap = new Map(hoSeries.map((r) => [r.date, r.close]));

    for (const wti of cl1Series.slice(0, 30)) {
      const rb = rbMap.get(wti.date);
      const ho = hoMap.get(wti.date);
      if (rb && ho && wti.close > 0) {
        const crack = ((2 * rb * 42) + (1 * ho * 42) - (3 * wti.close)) / 3;
        spotObs.push({
          metric_id: 'US_REFINERY_CRACK_321',
          as_of_date: wti.date,
          value: Math.round(crack * 100) / 100,
          last_updated_at: now,
          metadata: {
            source: 'Yahoo Derived',
            formula: '[(2 * RB * 42) + (1 * HO * 42) - (3 * WTI)] / 3',
            unit: 'USD/bbl',
          },
        });
      }
    }
  } catch (err: any) {
    console.warn('[EnergyOil/CrackSpread] Error computing crack spread:', err.message);
  }

  // Dated Brent spot (EIA series, republished by FRED) is a different instrument from the BZ=F front-month
  // above and is stored separately so the two are never compared or overwritten.
  if (fredKey) {
    try {
      const fredUrl = `https://api.stlouisfed.org/fred/series/observations?series_id=DCOILBRENTEU&api_key=${fredKey}&file_type=json&sort_order=desc&limit=15`;
      const fredRes = await fetch(fredUrl, { signal: AbortSignal.timeout(15000) });
      if (!fredRes.ok) throw new Error(`FRED HTTP ${fredRes.status}`);
      const fredJson = (await fredRes.json()) as any;
      for (const o of fredJson?.observations ?? []) {
        const v = parseFloat(o.value);
        if (!Number.isFinite(v)) continue; // FRED encodes holidays as "."
        spotObs.push({
          metric_id: 'BRENT_SPOT_USD',
          as_of_date: o.date,
          value: v,
          last_updated_at: now,
          provenance: 'api_live',
          source_ref: 'fred:DCOILBRENTEU',
          metadata: { source: 'EIA via FRED', series: 'DCOILBRENTEU', unit: 'USD/bbl', instrument: 'Dated Brent spot' },
        });
      }
    } catch (err: any) {
      feedErrors.push(`BRENT_SPOT_USD: ${err.message}`);
    }
  } else {
    feedErrors.push('BRENT_SPOT_USD: FRED_API_KEY not set');
  }

  const spotWritten = await upsertChecked(supabase, 'metric_observations', spotObs, 'metric_id, as_of_date');

  return spreadWritten + spotWritten;
}

async function ingestEIAWeekly(supabase: any, _eiaApiKey?: string): Promise<number> {
  let count = 0;
  try {
    const res = await fetch('https://ir.eia.gov/wpsr/table2.csv', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible)' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) feedErrors.push(`eia_weekly: table2.csv HTTP ${res.status}`);
    if (res.ok) {
      const text = await res.text();
      const lines = text.split('\n').map((l) => l.trim());
      const headerCols = (lines[0] || '').split(',').map((c) => c.replace(/"/g, '').trim());
      const rawDate = headerCols[2];
      let reportDate = '';
      if (rawDate && rawDate.split('/').length === 3) {
        const parts = rawDate.split('/');
        reportDate = `20${parts[2]}-${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
      }

      let utilizationPct: number | null = null;

      for (const line of lines) {
        if (!line) continue;
        const cols = line.split(',').map((c) => c.replace(/"/g, '').trim());
        if (cols[1]?.toLowerCase().includes('percent utilization') && cols[2]) {
          const val = parseFloat(cols[2]);
          if (!isNaN(val)) utilizationPct = val;
        }
      }

      if (utilizationPct !== null && reportDate) {
        const now = new Date().toISOString();
        // Written to the registered OIL_REFINERY_UTILIZATION_US series; the capacity row is skipped
        // until the Phase 1 EIA API ingest provides a sourced figure.
        count += await upsertChecked(supabase, 'metric_observations', [
          { metric_id: 'OIL_REFINERY_UTILIZATION_US', as_of_date: reportDate, value: utilizationPct, last_updated_at: now, source_ref: 'eia:wpsr_table2' },
        ], 'metric_id, as_of_date');
      } else {
        feedErrors.push('eia_weekly: utilisation or report date not found in table2.csv');
      }
    }
  } catch (e: any) {
    feedErrors.push(`eia_weekly: ${e.message}`);
    console.warn('[EnergyOil/EIA] CSV fetch error:', e.message);
  }
  return count;
}

async function ingestIndiaEnergyTransmission(supabase: any, _fredKey?: string): Promise<number> {
  // Only the rupee cost of a barrel is computed here, from two live prints. Reserve days, tanker
  // counts, risk scores and scenarios have no public daily source and are no longer written.
  const now = new Date().toISOString();
  try {
    const [brentSeries, inrSeries] = await Promise.all([
      fetchYahooHistory('BZ=F').catch(() => []),
      fetchYahooHistory('INR=X').catch(() => []),
    ]);
    const brent = brentSeries[0];
    const inr = inrSeries[0];
    if (!brent || !inr) {
      feedErrors.push('IN_OIL_IMPORT_COST_INR_BBL: Brent or USD/INR unavailable, nothing written');
      return 0;
    }

    return await upsertChecked(supabase, 'metric_observations', [
      {
        metric_id: 'IN_OIL_IMPORT_COST_INR_BBL',
        as_of_date: brent.date,
        value: Math.round(brent.close * inr.close),
        last_updated_at: now,
        source_ref: 'live_composite:yahoo_brent_front_month_x_usd_inr',
        provenance: 'api_live',
        metadata: {
          brent_usd: brent.close,
          brent_date: brent.date,
          usd_inr: inr.close,
          usd_inr_date: inr.date,
          unit: 'INR/bbl',
          formula: 'Brent front-month (BZ=F) x USD/INR (INR=X)',
        },
      },
    ], 'metric_id, as_of_date');
  } catch (err: any) {
    feedErrors.push(`IN_OIL_IMPORT_COST_INR_BBL: ${err.message}`);
    return 0;
  }
}

serveIngest('ingest-energy-oil', async (req: Request): Promise<IngestResult> => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    (Deno.env.get('SB_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) ?? '',
  );
  const fredKey = Deno.env.get('FRED_API_KEY') ?? '';
  const eiaKey = Deno.env.get('EIA_API_KEY') ?? '';

  feedErrors.length = 0;
  const url = new URL(req.url);
  const feed = (url.searchParams.get('feed') ?? 'all').toLowerCase();

  let totalUpserted = 0;
  const processed: string[] = [];

  if (feed === 'spread' || feed === 'all') {
    totalUpserted += await ingestOilSpreads(supabase, fredKey);
    processed.push('oil_spreads');
  }
  if (feed === 'eia' || feed === 'all') {
    totalUpserted += await ingestEIAWeekly(supabase, eiaKey);
    processed.push('eia_weekly');
  }
  if (feed === 'india' || feed === 'all') {
    totalUpserted += await ingestIndiaEnergyTransmission(supabase, fredKey);
    processed.push('india_transmission');
  }

  return {
    ok: true,
    counts: { upserted: totalUpserted },
    meta: { feed, processed, errors: feedErrors.length ? [...feedErrors] : undefined },
  };
});
