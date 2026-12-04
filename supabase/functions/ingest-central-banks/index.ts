// deno-lint-ignore-file no-explicit-any
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, no-inner-declarations */
import { createClient } from '@supabase/supabase-js';
import { serveIngest, IngestResult } from '../_shared/handler.ts';
import { REER_SERIES, summarizeSources, SourceOutcome, BOE_TOTAL_ASSETS_SERIES, boeCsvUrl, parseBoeCsv, CHINA_M2_URL, m2YoyFromSeries } from './sources.ts';
import { BOJ_MONETARY_BASE_URL, BojObservation, fromBojMonetaryBase, fromFredJpnAssets } from './boj.ts';

async function fetchWithRetry(url: string, options: RequestInit = {}, maxRetries = 3): Promise<Response> {
  let lastError: Error | null = null;
  const defaultOptions = {
    ...options,
    headers: {
      ...options.headers,
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)',
      'Accept': 'application/json',
    },
  };
  for (let i = 0; i <= maxRetries; i++) {
    try {
      if (i > 0) {
        const delay = Math.pow(2, i) * 1000;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
      const response = await fetch(url, defaultOptions);
      if (response.ok) return response;
      const text = await response.text();
      const err = new Error(`HTTP ${response.status}: ${text.substring(0, 100)}`);
      if (response.status >= 400 && response.status < 500) {
        throw err;
      }
      lastError = err;
    } catch (error: any) {
      if (error.message?.startsWith('HTTP 4')) {
        throw error;
      }
      lastError = error;
    }
  }
  throw lastError || new Error(`Failed to fetch ${url} after ${maxRetries} retries`);
}

async function ingestBOJ(supabase: any, fredApiKey: string): Promise<number> {
  const results: BojObservation[] = [];
  try {
    const fredUrl = `https://api.stlouisfed.org/fred/series/observations?series_id=JPNASSETS&api_key=${fredApiKey}&file_type=json&sort_order=desc&limit=5`;
    const data = await (await fetchWithRetry(fredUrl)).json();
    results.push(...fromFredJpnAssets(data.observations ?? []));
  } catch (e: any) {
    console.error('[CentralBanks/BOJ] Error for BOJ_TOTAL_ASSETS_TRJPY:', e.message);
  }
  try {
    // Full history each run (~350 monthly rows): keeps every stored month on the BoJ series.
    const body = await (await fetchWithRetry(BOJ_MONETARY_BASE_URL)).json();
    results.push(...fromBojMonetaryBase(body));
  } catch (e: any) {
    console.error('[CentralBanks/BOJ] Error for BOJ_MONETARY_BASE_TRJPY:', e.message);
  }
  if (results.length > 0) {
    const fetchedAt = new Date().toISOString();
    const rows = results.map((r) => ({ ...r, last_updated_at: fetchedAt }));
    const { error } = await supabase.from('metric_observations').upsert(rows, { onConflict: 'metric_id, as_of_date' });
    if (error) throw error;
  }
  return results.length;
}

async function ingestECB(supabase: any, fredApiKey: string): Promise<number> {
  const metricsMap = [
    { id: 'ECB_TOTAL_ASSETS_MEUR', fredId: 'ECBASSETSW' },
    { id: 'ECB_DF_OUTSTANDING_MEUR', fredId: 'ECBDFR' },
    { id: 'ECB_MRO_OUTSTANDING_MEUR', fredId: 'ECBMRRFR' },
    { id: 'EU_DEBT_GDP_PCT', fredId: 'GGGDTAEZA188N' },
  ];
  const results: any[] = [];
  for (const item of metricsMap) {
    try {
      const fredUrl = `https://api.stlouisfed.org/fred/series/observations?series_id=${item.fredId}&api_key=${fredApiKey}&file_type=json&sort_order=desc&limit=5`;
      const response = await fetchWithRetry(fredUrl);
      const data = await response.json();
      if (data.observations) {
        data.observations.forEach((obs: any) => {
          const value = parseFloat(obs.value);
          if (!isNaN(value)) {
            results.push({
              metric_id: item.id,
              as_of_date: obs.date,
              value: value,
              last_updated_at: new Date().toISOString(),
            });
          }
        });
      }
    } catch (e: any) {
      console.error(`[CentralBanks/ECB] Error for ${item.id}:`, e.message);
    }
  }
  if (results.length > 0) {
    const { error } = await supabase.from('metric_observations').upsert(results, { onConflict: 'metric_id, as_of_date' });
    if (error) throw error;
  }
  return results.length;
}

async function ingestPBOC(supabase: any, fredApiKey: string): Promise<number> {
  const fredSeries = [
    { id: 'FX_RESERVES', fredId: 'TRESEGCNM052N', colName: 'fx_reserves_bn' },
  ];
  const fetchedValues: Record<string, { value: number; date: string }> = {};

  // China M2 level (PBoC data via chinadata.live). FRED MYAGM2CNM189N stopped in Aug 2019.
  try {
    const res = await fetch(CHINA_M2_URL, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const m2g = m2YoyFromSeries(((await res.json()) as any)?.data?.data ?? []);
    if (m2g) fetchedValues['M2_GROWTH'] = m2g;
  } catch (e: any) {
    console.error('[CentralBanks/PBOC] China M2 fetch error:', e.message);
  }

  if (fredApiKey) {
    for (const s of fredSeries) {
      try {
        const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${s.fredId}&api_key=${fredApiKey}&file_type=json&sort_order=desc&limit=24`;
        const res = await fetch(url);
        const data = await res.json();
        if (data.observations?.length > 0) {
          const latest = data.observations.find((o: any) => o.value !== '.');
          if (latest) {
            fetchedValues[s.id] = { value: parseFloat(latest.value), date: latest.date };
          }
          if (s.id === 'M2_GROWTH' && data.observations.length >= 13) {
            const recent = data.observations.find((o: any) => o.value !== '.');
            const yearAgo = data.observations.find((o: any, i: number) => i >= 11 && o.value !== '.');
            if (recent && yearAgo) {
              const growth = ((parseFloat(recent.value) - parseFloat(yearAgo.value)) / parseFloat(yearAgo.value)) * 100;
              fetchedValues['M2_GROWTH'] = { value: parseFloat(growth.toFixed(2)), date: recent.date };
            }
          }
        }
      } catch (e: any) {
        console.error(`[CentralBanks/PBOC] FRED fetch error for ${s.fredId}:`, e.message);
      }
    }
  }

  // Only fetched observations are written. The PBOC policy rates (MLF, 7-day reverse repo,
  // RRR, policy rate) have no live source here; they were previously hard-coded constants
  // re-dated to every run, so they are no longer written, and neither is anything derived
  // from them (PBOC-vs-Fed gap, regime label, china_pboc_ops row).
  const m2 = fetchedValues['M2_GROWTH'];
  if (!m2) {
    console.warn('[CentralBanks/PBOC] No China M2 observation from FRED; nothing written.');
    return 0;
  }

  const metricUpserts = [
    { metric_id: 'CN_M2_GROWTH', value: m2.value, as_of_date: m2.date },
    { metric_id: 'CN_NET_LIQUIDITY', value: parseFloat((m2.value - 6.5).toFixed(4)), as_of_date: m2.date },
  ].map((r) => ({ ...r, last_updated_at: new Date().toISOString(), metadata: { source: 'PBoC via chinadata.live', series_id: 'china-m2-money-supply' } }));

  const { error } = await supabase.from('metric_observations').upsert(metricUpserts, { onConflict: 'metric_id, as_of_date' });
  if (error) throw error;

  return metricUpserts.length;
}

async function ingestBIS(supabase: any, fredApiKey: string): Promise<number> {
  const targetCountries = REER_SERIES;
  const results: any[] = [];
  for (const country of targetCountries) {
    try {
      const response = await fetch(`https://api.stlouisfed.org/fred/series/observations?series_id=${country.fred_id}&api_key=${fredApiKey}&file_type=json&sort_order=desc&limit=12`);
      const data = await response.json() as any;
      if (data.observations && data.observations.length > 0) {
        for (const obs of data.observations) {
          const val = parseFloat(obs.value);
          if (!isNaN(val)) {
            results.push({
              metric_id: country.id,
              as_of_date: obs.date,
              value: val,
              provenance: 'api_live',
              source_ref: `live_api:fred:${country.fred_id}`,
              last_updated_at: new Date().toISOString(),
            });
          }
        }
      }
    } catch (err: any) {
      console.error(`[CentralBanks/BIS] Error for ${country.name}:`, err.message);
    }
  }
  if (results.length > 0) {
    const { error } = await supabase.from('metric_observations').upsert(results, { onConflict: 'metric_id, as_of_date' });
    if (error) throw error;
  }
  return results.length;
}

async function ingestBOEAndFX(supabase: any, fredApiKey: string): Promise<number> {
  const fxAndBoeSeries = [
    { id: 'FX_EUR_USD', fredId: 'DEXUSEU' },
    { id: 'FX_USD_JPY', fredId: 'DEXJPUS' },
    { id: 'FX_GBP_USD', fredId: 'DEXUSUK' },
    { id: 'FX_USD_CNY', fredId: 'DEXCHUS' },
  ];
  const results: any[] = [];
  // BOE total assets: FRED BOESITL no longer exists, so read the Bank of England's own database.
  try {
    const res = await fetch(boeCsvUrl(BOE_TOTAL_ASSETS_SERIES), { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`BoE IADB HTTP ${res.status}`);
    for (const p of parseBoeCsv(await res.text(), BOE_TOTAL_ASSETS_SERIES)) {
      results.push({
        metric_id: 'BOE_TOTAL_ASSETS_MN_GBP',
        as_of_date: p.date,
        value: p.value,
        provenance: 'api_live',
        source_ref: `live_api:boe_iadb:${BOE_TOTAL_ASSETS_SERIES}`,
        last_updated_at: new Date().toISOString(),
      });
    }
  } catch (e: any) {
    console.error('[CentralBanks/BOE] Error:', e.message);
  }
  for (const item of fxAndBoeSeries) {
    try {
      const fredUrl = `https://api.stlouisfed.org/fred/series/observations?series_id=${item.fredId}&api_key=${fredApiKey}&file_type=json&sort_order=desc&limit=10`;
      const response = await fetchWithRetry(fredUrl);
      const data = await response.json();
      if (data.observations) {
        data.observations.forEach((obs: any) => {
          const value = parseFloat(obs.value);
          if (!isNaN(value)) {
            results.push({
              metric_id: item.id,
              as_of_date: obs.date,
              value: value,
              last_updated_at: new Date().toISOString(),
            });
          }
        });
      }
    } catch (e: any) {
      console.error(`[CentralBanks/BOE_FX] Error for ${item.id}:`, e.message);
    }
  }
  if (results.length > 0) {
    const { error } = await supabase.from('metric_observations').upsert(results, { onConflict: 'metric_id, as_of_date' });
    if (error) throw error;
  }
  return results.length;
}

/** Latest stored observation, or null — never a default. */
async function latestObservation(supabase: any, metricId: string): Promise<{ value: number; as_of_date: string } | null> {
  const { data } = await supabase.from('metric_observations').select('value, as_of_date').eq('metric_id', metricId)
    .order('as_of_date', { ascending: false }).limit(1).maybeSingle();
  const value = Number(data?.value);
  return data && Number.isFinite(value) ? { value, as_of_date: data.as_of_date } : null;
}

async function latestFred(seriesId: string, fredApiKey: string): Promise<{ value: number; date: string } | null> {
  const res = await fetch(`https://api.stlouisfed.org/fred/series/observations?series_id=${seriesId}&api_key=${fredApiKey}&file_type=json&sort_order=desc&limit=10`)
    .then((r) => r.json()).catch(() => null);
  const obs = (res?.observations ?? []).find((o: any) => o.value !== '.' && Number.isFinite(parseFloat(o.value)));
  return obs ? { value: parseFloat(obs.value), date: obs.date } : null;
}

/**
 * Fed net liquidity + ECB + BOJ + BOE balance sheets in USD trillions. Written only when every
 * input is a real observation; previously each input had a hard-coded fallback and a constant
 * PBOC term (30.52T CNY), so that term is excluded. Dated to the oldest input.
 */
async function computeGlobalLiquidityComposite(supabase: any, fredApiKey: string): Promise<number> {
  try {
    // Native FRED units: WALCL and WTREGEN millions USD, RRPONTSYD billions USD,
    // JPNASSETS 100 million JPY.
    const [walcl, rrp, tga, boj] = await Promise.all([
      latestFred('WALCL', fredApiKey),
      latestFred('RRPONTSYD', fredApiKey),
      latestFred('WTREGEN', fredApiKey),
      latestFred('JPNASSETS', fredApiKey),
    ]);
    const [ecb, eurUsd, usdJpy, boe, gbpUsd] = await Promise.all([
      latestObservation(supabase, 'ECB_TOTAL_ASSETS_MEUR'),
      latestObservation(supabase, 'FX_EUR_USD'),
      latestObservation(supabase, 'FX_USD_JPY'),
      latestObservation(supabase, 'BOE_TOTAL_ASSETS_MN_GBP'),
      latestObservation(supabase, 'FX_GBP_USD'),
    ]);
    if (!walcl || !rrp || !tga || !ecb || !eurUsd || !boj || !usdJpy || !boe || !gbpUsd) {
      console.warn('[CentralBanks/GlobalLiquidityComposite] Missing input observation; composite not written.');
      return 0;
    }

    const usNetLiqTr = (walcl.value - rrp.value * 1000 - tga.value) / 1_000_000;
    const ecbAssetsTr = (ecb.value * eurUsd.value) / 1_000_000;
    const bojAssetsTr = boj.value / usdJpy.value / 10_000;
    const boeAssetsTr = (boe.value * gbpUsd.value) / 1_000_000;
    const globalNetLiquidityTr = Math.round((usNetLiqTr + ecbAssetsTr + bojAssetsTr + boeAssetsTr) * 100) / 100;
    const inputDates = [walcl.date, rrp.date, tga.date, ecb.as_of_date, boj.date, boe.as_of_date];
    const asOf = inputDates.sort()[0];

    const observation = {
      metric_id: 'GLOBAL_NET_LIQUIDITY_USD_TR',
      as_of_date: asOf,
      value: globalNetLiquidityTr,
      last_updated_at: new Date().toISOString(),
      metadata: {
        formula: 'Fed Net (WALCL - RRP - TGA) + ECB (USD) + BOJ (USD) + BOE (USD)',
        components: {
          us_net_liq_tr: Math.round(usNetLiqTr * 100) / 100,
          ecb_usd_tr: Math.round(ecbAssetsTr * 100) / 100,
          boj_usd_tr: Math.round(bojAssetsTr * 100) / 100,
          boe_usd_tr: Math.round(boeAssetsTr * 100) / 100,
        },
        input_dates: { walcl: walcl.date, rrp: rrp.date, tga: tga.date, ecb: ecb.as_of_date, boj: boj.date, boe: boe.as_of_date },
        unit: 'Trillion USD',
      },
    };

    const { error } = await supabase.from('metric_observations').upsert([observation], { onConflict: 'metric_id, as_of_date' });
    if (error) throw error;
    return 1;
  } catch (err: any) {
    console.error('[CentralBanks/GlobalLiquidityComposite] Error:', err.message);
    return 0;
  }
}

serveIngest('ingest-central-banks', async (req: Request): Promise<IngestResult> => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    (Deno.env.get('SB_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) ?? '',
  );
  const fredApiKey = Deno.env.get('FRED_API_KEY') ?? '';
  if (!fredApiKey) throw new Error('FRED_API_KEY is missing');

  const url = new URL(req.url);
  const source = (url.searchParams.get('source') ?? 'all').toLowerCase();

  const outcomes: SourceOutcome[] = [];

  if (source === 'boj' || source === 'all') {
    outcomes.push({ source: 'boj', upserted: await ingestBOJ(supabase, fredApiKey) });
  }
  if (source === 'ecb' || source === 'all') {
    outcomes.push({ source: 'ecb', upserted: await ingestECB(supabase, fredApiKey) });
  }
  if (source === 'pboc' || source === 'all') {
    outcomes.push({ source: 'pboc', upserted: await ingestPBOC(supabase, fredApiKey) });
  }
  if (source === 'bis' || source === 'all') {
    outcomes.push({ source: 'bis', upserted: await ingestBIS(supabase, fredApiKey) });
  }
  if (source === 'boe_fx' || source === 'all') {
    outcomes.push({ source: 'boe_fx', upserted: await ingestBOEAndFX(supabase, fredApiKey) });
    outcomes.push({ source: 'global_composite', upserted: await computeGlobalLiquidityComposite(supabase, fredApiKey) });
  }
  // fx_carry (3M swap bases, G7 real-rate matrix, JPY carry-unwind score) was removed on
  // 2026-10-26: it wrote hard-coded constants as daily observations. Those metrics stay
  // unavailable until a real cross-currency basis source is wired in.

  const { counts, empty, total } = summarizeSources(outcomes);
  const meta = { source, processed: outcomes.map((o) => o.source), counts_by_source: counts, revision: '2026-12-05-empty-source-is-failure' };
  if (empty.length > 0) {
    return { ok: false, counts: { upserted: total }, error: `No rows written by: ${empty.join(', ')}`, meta };
  }
  return { ok: true, counts: { upserted: total }, meta };
});
