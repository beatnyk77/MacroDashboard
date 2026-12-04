/** BIS real broad effective exchange rate series on FRED (monthly, 2020=100). */
export const REER_SERIES = [
  { id: 'REER_INDEX_IN', fred_id: 'RBINBIS', name: 'India' },
  { id: 'REER_INDEX_CN', fred_id: 'RBCNBIS', name: 'China' },
  { id: 'REER_INDEX_BR', fred_id: 'RBBRBIS', name: 'Brazil' },
  { id: 'REER_INDEX_TR', fred_id: 'RBTRBIS', name: 'Turkey' },
] as const;

export interface SourceOutcome {
  source: string;
  upserted: number;
}

/**
 * A source that wrote nothing is a failure, not a success. Before this, a dead FRED series
 * returned 0 rows, the function still reported ok, and the metric stayed stale for months.
 */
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

/**
 * Bank of England total assets, Table B1.1.3 (consolidated balance sheet), GBP millions.
 * Quarterly with a five-quarter publication lag. The weekly Bank Return series ended in 2014
 * and FRED BOESITL no longer exists.
 */
export const BOE_TOTAL_ASSETS_SERIES = 'RPQB75A';

export function boeCsvUrl(series: string, from = '01/Jan/2020'): string {
  return `https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=${from}&Dateto=now&SeriesCodes=${series}&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`;
}

const MONTHS: Record<string, string> = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };

/** Parse the IADB CSV ("DATE,CODE" then "31 Mar 2025,861868") into ISO dates. HTML error pages yield []. */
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

/** China M2 level, monthly, 100 million CNY (PBoC figures republished by chinadata.live). */
export const CHINA_M2_URL = 'https://chinadata.live/api/v2/data/china-m2-money-supply';

/** Year-on-year growth % for the latest month, from [{date:'2026-10', value:'3590550.61'}, ...]. */
export function m2YoyFromSeries(rows: { date: string; value: string }[]): { value: number; date: string } | null {
  const byMonth = new Map<string, number>();
  for (const r of rows) {
    const v = parseFloat(r.value);
    if (/^\d{4}-\d{2}$/.test(r.date ?? '') && Number.isFinite(v)) byMonth.set(r.date, v);
  }
  const latest = [...byMonth.keys()].sort().pop();
  if (!latest) return null;
  const prev = `${Number(latest.slice(0, 4)) - 1}${latest.slice(4)}`;
  const cur = byMonth.get(latest)!;
  const old = byMonth.get(prev);
  if (!old) return null;
  return { value: Math.round((cur / old - 1) * 10000) / 100, date: `${latest}-01` };
}
