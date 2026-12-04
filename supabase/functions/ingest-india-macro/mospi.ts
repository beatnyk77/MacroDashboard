/** MoSPI open API (api.mospi.gov.in, no key). Parsers are pure so they can be tested without network. */
const BASE = 'https://api.mospi.gov.in/api';
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface Point { date: string; value: number }

export function monthDate(year: number | string, month: string): string | null {
  const i = MONTHS.indexOf(month);
  return i < 0 ? null : `${year}-${String(i + 1).padStart(2, '0')}-01`;
}

/** CPI base 2024: All India, Combined, CPI (General): year-on-year inflation %. */
export function parseCpi(rows: any[]): Point[] {
  const out: Point[] = [];
  for (const r of rows ?? []) {
    if (r.state !== 'All India' || r.sector !== 'Combined' || r.division !== 'CPI (General)') continue;
    const date = monthDate(r.year, r.month);
    const value = parseFloat(r.inflation);
    if (date && Number.isFinite(value)) out.push({ date, value });
  }
  return out;
}

/** IIP (2011-12 base), General: year-on-year growth %. */
export function parseIip(rows: any[]): Point[] {
  const out: Point[] = [];
  for (const r of rows ?? []) {
    if (r.type !== 'General') continue;
    const date = monthDate(r.year, r.month);
    const value = parseFloat(r.growth_rate);
    if (date && Number.isFinite(value)) out.push({ date, value });
  }
  return out;
}

/** WPI all-commodities index from a result page (headline row has no group). */
export function wpiHeadline(rows: any[]): { date: string; index: number } | null {
  for (const r of rows ?? []) {
    if (r.majorgroup !== 'Wholesale price index' || r.group) continue;
    const date = monthDate(r.year, r.month);
    const index = parseFloat(r.index_value);
    if (date && Number.isFinite(index)) return { date, index };
  }
  return null;
}

export function yoy(current: number, previousYear: number): number {
  return Math.round(((current / previousYear - 1) * 100) * 100) / 100;
}

async function getJson(path: string): Promise<any> {
  const res = await fetch(`${BASE}${path}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`MoSPI HTTP ${res.status} for ${path.split('?')[0]}`);
  return res.json();
}

export async function fetchCpi(): Promise<Point[]> {
  const all: Point[] = [];
  for (let page = 1; page <= 6; page++) {
    const j = await getJson(`/cpi/getCPIData?Format=JSON&base_year=2024&series=Current&sector_code=3&limit=100&page=${page}`);
    all.push(...parseCpi(j.data));
    if (!j.data?.length || new Set(all.map((p) => p.date)).size >= 12) break;
  }
  return [...new Map(all.map((p) => [p.date, p])).values()];
}

export async function fetchIip(year: number): Promise<Point[]> {
  const out: Point[] = [];
  for (const y of [year, year - 1]) {
    const j = await getJson(`/iip/getIIPData?Format=JSON&base_year=2011-12&frequency=Monthly&type=General&year=${y}&limit=12`);
    out.push(...parseIip(j.data));
  }
  return out;
}

export async function fetchWpiYoy(year: number): Promise<Point[]> {
  const out: Point[] = [];
  for (let m = 1; m <= 12; m++) {
    const cur = wpiHeadline((await getJson(`/wpi/getWpiRecords?Format=JSON&base_year=2011-12&year=${year}&month_code=${m}&limit=2`)).data);
    if (!cur) continue;
    const prev = wpiHeadline((await getJson(`/wpi/getWpiRecords?Format=JSON&base_year=2011-12&year=${year - 1}&month_code=${m}&limit=2`)).data);
    if (prev) out.push({ date: cur.date, value: yoy(cur.index, prev.index) });
  }
  return out;
}
