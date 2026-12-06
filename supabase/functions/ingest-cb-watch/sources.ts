// Central Bank Watch: pure parsers for policy rates, broad money and gold reserves.
// Every row written carries provenance 'api_live' and a source_ref naming the exact upstream series.
// Nothing here has a default value: a parser that cannot read its source throws or returns [].

export interface CbwRow {
  metric_id: string;
  as_of_date: string;
  value: number;
  provenance: 'api_live';
  source_ref: string;
  metadata?: Record<string, unknown>;
}

export interface SourceOutcome {
  source: string;
  upserted: number;
}

/** A source that wrote nothing is a failure, not a success (same contract as ingest-central-banks). */
export function summarizeSources(outcomes: SourceOutcome[]): { counts: Record<string, number>; empty: string[]; total: number } {
  const counts: Record<string, number> = {};
  const empty: string[] = [];
  let total = 0;
  for (const o of outcomes) {
    counts[o.source] = o.upserted;
    total += o.upserted;
    if (o.upserted === 0) empty.push(o.source);
  }
  return { counts, empty, total };
}

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

// ─── Policy rates ────────────────────────────────────────────────────────────

/** FRED series -> CBW metric ids. All percent, daily. */
export const FRED_RATE_SERIES = [
  { metric_id: 'CBW_FED_TARGET_UPPER', fred_id: 'DFEDTARU' },
  { metric_id: 'CBW_FED_TARGET_LOWER', fred_id: 'DFEDTARL' },
  { metric_id: 'CBW_ECB_DFR', fred_id: 'ECBDFR' },
  { metric_id: 'CBW_ECB_MRO', fred_id: 'ECBMRRFR' },
] as const;

export function fromFredObservations(metricId: string, fredId: string, observations: { date: string; value: string }[]): CbwRow[] {
  return observations
    .map((o) => ({ date: o.date, v: parseFloat(o.value) }))
    .filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.date) && Number.isFinite(o.v))
    .map((o) => ({
      metric_id: metricId,
      as_of_date: o.date,
      value: o.v,
      provenance: 'api_live' as const,
      source_ref: `live_api:fred:${fredId}`,
    }));
}

/** BoE Bank Rate, IADB series IUDBEDR (daily, percent). */
export const BOE_BANK_RATE_SERIES = 'IUDBEDR';
/** BoE M4 excluding intermediate OFCs, amounts outstanding, seasonally adjusted, GBP millions (monthly). */
export const BOE_M4EX_SERIES = 'RPMB53Q';

export function boeIadbUrl(series: string, from: string): string {
  return `https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=${from}&Dateto=now&SeriesCodes=${series}&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`;
}

const MONTHS: Record<string, string> = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };

/** Parse the IADB CSV ("DATE,CODE" then "31 Oct 2026,3079219"). HTML error pages yield []. */
export function parseBoeCsv(text: string, series: string): { date: string; value: number }[] {
  const lines = text.trim().split(/\r?\n/);
  if (!lines[0] || !lines[0].startsWith('DATE') || !lines[0].includes(series)) return [];
  const out: { date: string; value: number }[] = [];
  for (const line of lines.slice(1)) {
    const [d, v] = line.split(',');
    const m = /^(\d{1,2}) (\w{3}) (\d{4})$/.exec((d ?? '').trim());
    const value = parseFloat(v);
    if (!m || !MONTHS[m[2]] || !Number.isFinite(value)) continue;
    out.push({ date: `${m[3]}-${MONTHS[m[2]]}-${m[1].padStart(2, '0')}`, value });
  }
  return out;
}

export function fromBoeSeries(metricId: string, series: string, text: string): CbwRow[] {
  return parseBoeCsv(text, series).map((p) => ({
    metric_id: metricId,
    as_of_date: p.date,
    value: p.value,
    provenance: 'api_live' as const,
    source_ref: `live_api:boe_iadb:${series}`,
  }));
}

/**
 * BoJ Time-Series Data Search. The overnight call rate is the BoJ's operating target: the policy rate is
 * a target for this rate, so the stored value is the realised daily average, not the announced target.
 */
export const BOJ_CALL_RATE_URL =
  'https://www.stat-search.boj.or.jp/api/v1/getDataCode?format=json&lang=en&db=FM01&code=STRDCLUCON&startDate=';
export const BOJ_M2_URL =
  'https://www.stat-search.boj.or.jp/api/v1/getDataCode?format=json&lang=en&db=MD02&code=MAM1NAM2M2MO&startDate=';

function bojSeries(body: any, code: string, unit: string) {
  const series = body?.RESULTSET?.find((s: any) => s?.SERIES_CODE === code);
  if (series?.UNIT !== unit) throw new Error(`BoJ ${code} unit changed or missing: ${series?.UNIT ?? 'no series'}`);
  return series;
}

/** FM01 STRDCLUCON: SURVEY_DATES are yyyymmdd; null on non-business days. */
export function fromBojCallRate(body: any): CbwRow[] {
  const series = bojSeries(body, 'STRDCLUCON', 'percent per annum');
  const dates: number[] = series.VALUES?.SURVEY_DATES ?? [];
  const values: (number | null)[] = series.VALUES?.VALUES ?? [];
  return dates.flatMap((d, i) => {
    const raw = values[i];
    if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) return [];
    const s = String(d);
    if (s.length !== 8) return [];
    return [{
      metric_id: 'CBW_BOJ_CALL_RATE',
      as_of_date: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`,
      value: Number(raw),
      provenance: 'api_live' as const,
      source_ref: 'live_api:boj:FM01.STRDCLUCON',
    }];
  });
}

/** MD02 MAM1NAM2M2MO: M2 average amounts outstanding, 100 million yen -> trillion JPY, dated the 1st. */
export function fromBojM2(body: any): CbwRow[] {
  const series = bojSeries(body, 'MAM1NAM2M2MO', '100 million yen');
  const dates: number[] = series.VALUES?.SURVEY_DATES ?? [];
  const values: (number | null)[] = series.VALUES?.VALUES ?? [];
  return dates.flatMap((yyyymm, i) => {
    const raw = values[i];
    if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) return [];
    const s = String(yyyymm);
    return [{
      metric_id: 'CBW_BOJ_M2_TRJPY',
      as_of_date: `${s.slice(0, 4)}-${s.slice(4, 6)}-01`,
      value: r4(Number(raw) / 10_000),
      provenance: 'api_live' as const,
      source_ref: 'live_api:boj:MD02.MAM1NAM2M2MO',
    }];
  });
}

// ─── India M3 (RBI DBIE Table 6, Money stock measures) ─────────────────────────
// Read from dbie.rbihub.in, the static JSON mirror of the RBI DBIE portal (the portal itself is a JS app
// with no open API). Fortnightly, rupees crore. 1 crore = 10 million, so trillion INR = crore / 100,000.
export const RBI_DBIE_M3_URL = 'https://dbie.rbihub.in/data/money-stock-measures.json';

export function fromRbiDbieM3(body: any, sinceDate: string): CbwRow[] {
  if (body?.units !== 'Rupees crores') throw new Error(`RBI DBIE M3: units changed to ${body?.units}`);
  if (!Array.isArray(body?.data)) throw new Error('RBI DBIE M3: data array missing');
  return body.data.flatMap((r: any) => {
    const v = r?.values?.m3;
    if (typeof r?.date !== 'string' || v === null || v === undefined || !Number.isFinite(Number(v)) || r.date < sinceDate) return [];
    return [{
      metric_id: 'CBW_IN_M3_TRINR',
      as_of_date: r.date,
      value: r4(Number(v) / 100_000),
      provenance: 'api_live' as const,
      source_ref: 'live_api:rbi_dbie:money-stock-measures.m3',
      metadata: { republisher: 'dbie.rbihub.in', original_source: 'RBI DBIE Table 6', raw_crore: Number(v) },
    }];
  });
}

// ─── Broad money ─────────────────────────────────────────────────────────────

/** ECB euro-area M2 stock, millions EUR, monthly. */
export const ECB_M2_URL =
  'https://data-api.ecb.europa.eu/service/data/BSI/M.U2.Y.V.M20.X.1.U2.2300.Z01.E?format=csvdata&startPeriod=';

/** Parse ECB SDMX csvdata for one series; UNIT_MULT must be 6 (millions). */
export function fromEcbM2Csv(text: string): CbwRow[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const header = splitCsvLine(lines[0]);
  const iTime = header.indexOf('TIME_PERIOD');
  const iVal = header.indexOf('OBS_VALUE');
  const iMult = header.indexOf('UNIT_MULT');
  const iKey = header.indexOf('KEY');
  if (iTime < 0 || iVal < 0 || iMult < 0) return [];
  const out: CbwRow[] = [];
  for (const line of lines.slice(1)) {
    const c = splitCsvLine(line);
    if (c[iKey] !== 'BSI.M.U2.Y.V.M20.X.1.U2.2300.Z01.E') continue;
    if (c[iMult] !== '6') throw new Error(`ECB M2 UNIT_MULT changed: ${c[iMult]}`);
    const m = /^(\d{4})-(\d{2})$/.exec(c[iTime] ?? '');
    const v = parseFloat(c[iVal]);
    if (!m || !Number.isFinite(v)) continue;
    out.push({
      metric_id: 'CBW_ECB_M2_MEUR',
      as_of_date: `${m[1]}-${m[2]}-01`,
      value: v,
      provenance: 'api_live',
      source_ref: 'live_api:ecb:BSI.M.U2.Y.V.M20.X.1.U2.2300.Z01.E',
    });
  }
  return out;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === ',' && !q) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/** US M2 is already ingested as US_M2 (FRED M2SL, billions USD) by ingest-fred: reused, not duplicated. */
export const US_M2_METRIC_ID = 'US_M2';

// ─── PBoC (republished by chinadata.live; the PBoC and CFETS pages have no open API) ──

export const CHINADATA_BASE = 'https://chinadata.live/api/v2/data/';
export const CHINADATA_SERIES = [
  { slug: 'china-reverse-repo-rate-7d', metric_id: 'CBW_PBOC_RR7D', kind: 'rate' },
  { slug: 'china-lpr-1y', metric_id: 'CBW_PBOC_LPR_1Y', kind: 'rate' },
  { slug: 'china-lpr-5y', metric_id: 'CBW_PBOC_LPR_5Y', kind: 'rate' },
  { slug: 'china-m2-money-supply', metric_id: 'CBW_CN_M2_TRCNY', kind: 'm2' },
] as const;

/** chinadata.live body {success, data:{data:[{date:'2026-11', value:'1.4'}]}} -> rows dated the 1st of the month. */
export function fromChinadata(metricId: string, slug: string, kind: 'rate' | 'm2', body: any): CbwRow[] {
  if (body?.success !== true) throw new Error(`chinadata.live ${slug}: ${body?.error ?? 'unsuccessful response'}`);
  const rows: { date: string; value: string }[] = body?.data?.data ?? [];
  const expectUnit = kind === 'rate' ? '%' : null;
  if (expectUnit && body?.data?.unit !== expectUnit) throw new Error(`chinadata.live ${slug}: unit changed to ${body?.data?.unit}`);
  return rows.flatMap((r) => {
    const v = parseFloat(r.value);
    if (!/^\d{4}-\d{2}$/.test(r.date ?? '') || !Number.isFinite(v)) return [];
    return [{
      metric_id: metricId,
      as_of_date: `${r.date}-01`,
      // M2 level is published in 100 million CNY: 10,000 of them make one trillion.
      value: kind === 'm2' ? r4(v / 10_000) : v,
      provenance: 'api_live' as const,
      source_ref: `live_api:chinadata.live:${slug}`,
      metadata: { period: r.date, republisher: 'chinadata.live', original_source: body?.data?.source ?? null },
    }];
  });
}

// ─── Gold: IMF IRFCL (International Reserves and Foreign Currency Liquidity template) ───
// IFS on dataservices.imf.org is retired; the IMF's own replacement is api.imf.org (SDMX 2.1, dataflow IMF.STA:IRFCL).
// Indicator IRFCLDT1_IRFCL56V_FTO = official reserve assets, gold volume, fine troy ounces.
// WGC is deliberately not used: its terms prohibit redistribution.

export const GOLD_BANKS = [
  { bank: 'FED', area: 'USA', metric_id: 'CBW_GOLD_TONNES_US', label: 'United States (official reserves)' },
  { bank: 'ECB', area: 'G163', metric_id: 'CBW_GOLD_TONNES_EA', label: 'Euro area (Eurosystem official reserves: ECB plus national central banks)' },
  { bank: 'BOJ', area: 'JPN', metric_id: 'CBW_GOLD_TONNES_JP', label: 'Japan (official reserves)' },
  { bank: 'BOE', area: 'GBR', metric_id: 'CBW_GOLD_TONNES_GB', label: 'United Kingdom (official reserves)' },
  { bank: 'RBI', area: 'IND', metric_id: 'CBW_GOLD_TONNES_IN', label: 'India (official reserves)' },
  { bank: 'PBOC', area: 'CHN', metric_id: 'CBW_GOLD_TONNES_CN', label: 'China (official reserves)' },
] as const;

export const GOLD_INDICATOR = 'IRFCLDT1_IRFCL56V_FTO';
export const GRAMS_PER_FINE_TROY_OUNCE = 31.1034768;

export function imfGoldUrl(): string {
  const areas = GOLD_BANKS.map((b) => b.area).join('+');
  return `https://api.imf.org/external/sdmx/2.1/data/IMF.STA,IRFCL/${areas}.${GOLD_INDICATOR}..M?lastNObservations=6`;
}

export function ouncesToTonnes(oz: number): number {
  return r4((oz * GRAMS_PER_FINE_TROY_OUNCE) / 1_000_000);
}

/** SDMX-JSON 2.1 series keys look like "0:0:0:0" and index into structure.dimensions. */
export function fromImfGold(body: any): CbwRow[] {
  const series = body?.dataSets?.[0]?.series;
  const dims = body?.structure?.dimensions?.series;
  const obsDim = body?.structure?.dimensions?.observation?.[0]?.values;
  if (!series || !dims || !obsDim) throw new Error('IMF IRFCL response has no series structure');
  const iCountry = dims.findIndex((d: any) => d.id === 'COUNTRY');
  const iSector = dims.findIndex((d: any) => d.id === 'SECTOR');
  if (iCountry < 0 || iSector < 0) throw new Error('IMF IRFCL dimensions changed');
  const bySector: Record<string, number> = {};
  const out: CbwRow[] = [];
  const picked = new Map<string, { sector: string; rows: CbwRow[] }>();
  for (const [key, s] of Object.entries<any>(series)) {
    const idx = key.split(':').map(Number);
    const area = dims[iCountry].values[idx[iCountry]]?.id;
    const sector = dims[iSector].values[idx[iSector]]?.id;
    const bank = GOLD_BANKS.find((b) => b.area === area);
    if (!bank) continue;
    // Consolidated central bank plus central government (S1XS1311) or the central bank's own sector (S1X) both appear;
    // keep one sector per area: prefer S1XS1311 (official reserves of the monetary authority and central government).
    const rows: CbwRow[] = [];
    for (const [t, o] of Object.entries<any>(s.observations ?? {})) {
      const period = obsDim[Number(t)]?.id as string; // e.g. 2026-M10
      const m = /^(\d{4})-M(\d{2})$/.exec(period ?? '');
      const oz = Number(o?.[0]);
      if (!m || !Number.isFinite(oz) || oz <= 0) continue;
      rows.push({
        metric_id: bank.metric_id,
        as_of_date: `${m[1]}-${m[2]}-01`,
        value: ouncesToTonnes(oz),
        provenance: 'api_live',
        source_ref: `live_api:imf_irfcl:${area}.${GOLD_INDICATOR}.${sector}.M`,
        metadata: { fine_troy_ounces: oz, area, sector, period, scope: bank.label },
      });
    }
    const prev = picked.get(area);
    const rank = (sec: string) => (sec === 'S1XS1311' ? 2 : sec === 'S1311' ? 0 : 1);
    if (rows.length > 0 && (!prev || rank(sector) > rank(prev.sector))) picked.set(area, { sector, rows });
    bySector[`${area}:${sector}`] = rows.length;
  }
  for (const { rows } of picked.values()) out.push(...rows);
  return out;
}

// ─── Fed model rate (Taylor, balanced-approach variant) and SEP median path ──────────────
// i = r* + pi + 0.5 (pi - 2) + 2 (u* - u)
//   pi = core PCE inflation, 12-month change (FRED PCEPILFE); u = unemployment rate (UNRATE);
//   u* = CBO long-run natural rate, quarterly (NROU); r* = FOMC longer-run median funds rate (FEDTARMDLR) less 2% target.
// The 2 on the unemployment gap is an Okun's-law factor (output gap about 2 x unemployment gap) with a coefficient of 1 on the output gap.
// This is a published rule evaluated on public inputs. It is not a forecast and not a market price.
export const TAYLOR_FRED_IDS = { core_pce: 'PCEPILFE', unrate: 'UNRATE', nrou: 'NROU', sep_lr: 'FEDTARMDLR', sep_median: 'FEDTARMD' } as const;
export const TAYLOR_FORMULA = 'i = r* + pi + 0.5 (pi - 2) + 2 (u* - u)';

type Obs = { date: string; value: string };
const num = (o: Obs): number => parseFloat(o.value);
const valid = (obs: Obs[]): { date: string; v: number }[] =>
  obs.map((o) => ({ date: o.date, v: num(o) })).filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.date) && Number.isFinite(o.v)).sort((a, b) => a.date.localeCompare(b.date));

export function computeFedTaylor(inputs: { corePce: Obs[]; unrate: Obs[]; nrou: Obs[]; sepLongRun: Obs[] }): CbwRow[] {
  const pce = valid(inputs.corePce), un = valid(inputs.unrate), nr = valid(inputs.nrou), lr = valid(inputs.sepLongRun);
  if (!pce.length || !un.length || !nr.length || !lr.length) throw new Error('Taylor inputs missing: a FRED series returned no data');
  const pceBy = new Map(pce.map((o) => [o.date, o.v]));
  const rows: CbwRow[] = [];
  for (const u of un.slice(-12)) {
    const [y, m] = u.date.split('-');
    const prior = pceBy.get(`${Number(y) - 1}-${m}-01`);
    const cur = pceBy.get(u.date);
    if (cur === undefined || prior === undefined || prior <= 0) continue;
    const nrouObs = [...nr].reverse().find((o) => o.date <= u.date);
    const lrObs = [...lr].reverse().find((o) => o.date <= `${y}-${m}-28`);
    if (!nrouObs || !lrObs) continue;
    const pi = (cur / prior - 1) * 100;
    const rStar = lrObs.v - 2;
    const rate = rStar + pi + 0.5 * (pi - 2) + 2 * (nrouObs.v - u.v);
    rows.push({
      metric_id: 'CBW_FED_TAYLOR_RATE',
      as_of_date: u.date,
      value: Math.round(rate * 100) / 100,
      provenance: 'api_live',
      source_ref: 'computed:fred:taylor(PCEPILFE+UNRATE+NROU+FEDTARMDLR)',
      metadata: {
        formula: TAYLOR_FORMULA,
        core_pce_yoy_pct: Math.round(pi * 100) / 100,
        unemployment_pct: u.v,
        natural_rate_pct: Math.round(nrouObs.v * 100) / 100,
        r_star_pct: Math.round(rStar * 100) / 100,
        r_star_basis: `FOMC longer-run median funds rate ${lrObs.v}% (SEP ${lrObs.date}) less 2% inflation target`,
      },
    });
  }
  if (!rows.length) throw new Error('Taylor: no month had all inputs');
  return rows;
}

/** FOMC SEP median federal funds rate path (FRED FEDTARMD), one row per projection year-end. */
export function fromSepMedian(observations: Obs[]): CbwRow[] {
  return valid(observations).map((o) => ({
    metric_id: 'CBW_FED_SEP_MEDIAN',
    as_of_date: o.date,
    value: o.v,
    provenance: 'api_live' as const,
    source_ref: 'live_api:fred:FEDTARMD',
    metadata: { projection_year: o.date.slice(0, 4), note: 'FOMC Summary of Economic Projections, median, year-end' },
  }));
}
