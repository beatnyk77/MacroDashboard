// deno-lint-ignore-file no-explicit-any
/* eslint-disable @typescript-eslint/no-explicit-any */
// ingest-cb-watch: data plumbing for the Central Bank Watch desk (Fed, ECB, BoJ, BoE, RBI, PBoC).
//   ?task=rates     policy rates -> metric_observations
//   ?task=money     broad money (M2 / M4ex) -> metric_observations
//   ?task=model     Fed Taylor-rule rate (computed from FRED inputs) and SEP median path
//   ?task=gold      official gold reserves in tonnes (IMF IRFCL) -> metric_observations
//   ?task=calendar  weekly re-verify of cb_meetings against each bank's own published calendar
//   ?task=all       rates + money + gold (default)
// Reused, not duplicated: US_M2 (ingest-fred), IN_REPO_RATE (ingest-india-macro). India M3 comes from RBI DBIE Table 6 via the
// dbie.rbihub.in JSON mirror (fortnightly, labelled as republished).
import { createClient } from '@supabase/supabase-js';
import { serveIngest, IngestResult } from '../_shared/handler.ts';
import {
  BOE_BANK_RATE_SERIES, BOE_M4EX_SERIES, BOJ_CALL_RATE_URL, BOJ_M2_URL, CHINADATA_BASE, CHINADATA_SERIES, CbwRow, ECB_M2_URL,
  FRED_RATE_SERIES, SourceOutcome, boeIadbUrl, fromBoeSeries, fromBojCallRate, fromBojM2, fromChinadata, fromEcbM2Csv,
  fromFredObservations, fromImfGold, imfGoldUrl, summarizeSources,
  RBI_DBIE_M3_URL,
  fromRbiDbieM3,
  computeFedTaylor,
  fromSepMedian,
  TAYLOR_FRED_IDS,
} from './sources.ts';
import { CALENDAR_SOURCES, PARSERS, ParsedMeeting, diffCalendar, htmlToText, pbocLprFixings } from './calendars.ts';

const UA = 'Mozilla/5.0 (compatible; GraphiQuestorBot/1.0; +https://graphiquestor.com)';

async function get(url: string, accept?: string): Promise<Response> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, ...(accept ? { Accept: accept } : {}) }, signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${new URL(url).host}`);
  return res;
}

function monthsAgo(n: number): Date {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - n);
  return d;
}
const yyyymm = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

async function upsert(supabase: any, rows: CbwRow[]): Promise<number> {
  if (rows.length === 0) return 0;
  const fetchedAt = new Date().toISOString();
  const payload = rows.map((r) => ({ ...r, last_updated_at: fetchedAt }));
  const { error } = await supabase.from('metric_observations').upsert(payload, { onConflict: 'metric_id, as_of_date' });
  if (error) throw error;
  await supabase.from('metrics').update({ updated_at: fetchedAt }).in('id', [...new Set(rows.map((r) => r.metric_id))]);
  return rows.length;
}

/** Run each fetcher independently so one dead source cannot hide the others; failures are recorded per source. */
async function runSources(supabase: any, jobs: Record<string, () => Promise<CbwRow[]>>, failures: Record<string, string>): Promise<SourceOutcome[]> {
  const outcomes: SourceOutcome[] = [];
  for (const [name, job] of Object.entries(jobs)) {
    try {
      outcomes.push({ source: name, upserted: await upsert(supabase, await job()) });
    } catch (e: any) {
      failures[name] = e.message;
      console.error(`[CbWatch/${name}]`, e.message);
      outcomes.push({ source: name, upserted: 0 });
    }
  }
  return outcomes;
}

function rateJobs(fredApiKey: string): Record<string, () => Promise<CbwRow[]>> {
  const jobs: Record<string, () => Promise<CbwRow[]>> = {};
  for (const s of FRED_RATE_SERIES) {
    jobs[`rate:${s.metric_id}`] = async () => {
      const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${s.fred_id}&api_key=${fredApiKey}&file_type=json&sort_order=desc&limit=60`;
      const body: any = await (await get(url)).json();
      return fromFredObservations(s.metric_id, s.fred_id, body.observations ?? []);
    };
  }
  jobs['rate:CBW_BOE_BANK_RATE'] = async () => {
    const from = `01/${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][monthsAgo(3).getUTCMonth()]}/${monthsAgo(3).getUTCFullYear()}`;
    return fromBoeSeries('CBW_BOE_BANK_RATE', BOE_BANK_RATE_SERIES, await (await get(boeIadbUrl(BOE_BANK_RATE_SERIES, from))).text());
  };
  jobs['rate:CBW_BOJ_CALL_RATE'] = async () => fromBojCallRate(await (await get(BOJ_CALL_RATE_URL + yyyymm(monthsAgo(3)))).json());
  for (const s of CHINADATA_SERIES.filter((x) => x.kind === 'rate')) {
    jobs[`rate:${s.metric_id}`] = async () => fromChinadata(s.metric_id, s.slug, 'rate', await (await get(CHINADATA_BASE + s.slug)).json());
  }
  return jobs;
}

function moneyJobs(): Record<string, () => Promise<CbwRow[]>> {
  const m2 = CHINADATA_SERIES.find((x) => x.kind === 'm2')!;
  return {
    'money:CBW_ECB_M2_MEUR': async () => fromEcbM2Csv(await (await get(ECB_M2_URL + yyyymm(monthsAgo(24)).replace(/^(\d{4})(\d{2})$/, '$1-$2'), 'text/csv')).text()),
    'money:CBW_BOJ_M2_TRJPY': async () => fromBojM2(await (await get(BOJ_M2_URL + yyyymm(monthsAgo(24)))).json()),
    'money:CBW_BOE_M4EX_MN_GBP': async () => {
      const d = monthsAgo(24);
      const from = `01/${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}/${d.getUTCFullYear()}`;
      return fromBoeSeries('CBW_BOE_M4EX_MN_GBP', BOE_M4EX_SERIES, await (await get(boeIadbUrl(BOE_M4EX_SERIES, from))).text());
    },
    'money:CBW_IN_M3_TRINR': async () => fromRbiDbieM3(await (await get(RBI_DBIE_M3_URL)).json(), new Date(monthsAgo(24)).toISOString().slice(0, 10)),
    'money:CBW_CN_M2_TRCNY': async () => fromChinadata(m2.metric_id, m2.slug, 'm2', await (await get(CHINADATA_BASE + m2.slug)).json()),
  };
}

function modelJobs(fredApiKey: string): Record<string, () => Promise<CbwRow[]>> {
  const fred = async (id: string, limit: number): Promise<{ date: string; value: string }[]> => {
    const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${fredApiKey}&file_type=json&sort_order=desc&limit=${limit}`;
    const body: any = await (await get(url)).json();
    return body.observations ?? [];
  };
  return {
    'model:CBW_FED_TAYLOR_RATE': async () => computeFedTaylor({
      corePce: await fred(TAYLOR_FRED_IDS.core_pce, 40),
      unrate: await fred(TAYLOR_FRED_IDS.unrate, 20),
      nrou: await fred(TAYLOR_FRED_IDS.nrou, 200),
      sepLongRun: await fred(TAYLOR_FRED_IDS.sep_lr, 12),
    }),
    'model:CBW_FED_SEP_MEDIAN': async () => fromSepMedian(await fred(TAYLOR_FRED_IDS.sep_median, 12)),
  };
}

function goldJobs(): Record<string, () => Promise<CbwRow[]>> {
  return {
    'gold:imf_irfcl': async () => {
      const rows = fromImfGold(await (await get(imfGoldUrl(), 'application/json')).json());
      const got = new Set(rows.map((r) => r.metric_id));
      const missing = ['US', 'EA', 'JP', 'GB', 'IN', 'CN'].filter((c) => !got.has(`CBW_GOLD_TONNES_${c}`));
      if (missing.length > 0) throw new Error(`IMF IRFCL returned no gold for: ${missing.join(', ')}`);
      return rows;
    },
  };
}

async function verifyCalendars(supabase: any, failures: Record<string, string>): Promise<{ meta: Record<string, unknown>; ok: boolean }> {
  const today = new Date().toISOString().slice(0, 10);
  const meta: Record<string, unknown> = {};
  const now = new Date().toISOString();
  for (const bank of Object.keys(PARSERS) as (keyof typeof PARSERS)[]) {
    try {
      const src = CALENDAR_SOURCES[bank];
      const yearStart = `${today.slice(0, 4)}-01-01`;
      const parsed: ParsedMeeting[] = PARSERS[bank](htmlToText(await (await get(src.url)).text())).filter((p) => p.decision_date >= yearStart);
      const { data: stored, error } = await supabase.from('cb_meetings').select('decision_date').eq('bank_code', bank).eq('event_kind', 'policy_decision');
      if (error) throw error;
      const diff = diffCalendar(parsed.map((p) => p.decision_date), (stored ?? []).map((s: any) => s.decision_date), today);
      const rows = parsed.map((p) => ({
        bank_code: p.bank_code, event_kind: p.event_kind, meeting_start: p.meeting_start, decision_date: p.decision_date,
        has_projections: p.has_projections, date_basis: 'published', status: 'scheduled', source_name: src.name, source_url: src.url, verified_at: now,
      }));
      const { error: upErr } = await supabase.from('cb_meetings').upsert(rows, { onConflict: 'bank_code,event_kind,decision_date' });
      if (upErr) throw upErr;
      if (diff.removed_at_source.length > 0) {
        await supabase.from('cb_meetings').update({ status: 'removed_at_source', verified_at: now })
          .eq('bank_code', bank).eq('event_kind', 'policy_decision').in('decision_date', diff.removed_at_source);
      }
      await supabase.from('cb_calendar_checks').insert({ bank_code: bank, ok: true, parsed_count: parsed.length, added: diff.added, removed_at_source: diff.removed_at_source, source_url: src.url });
      meta[bank] = { parsed: parsed.length, ...diff };
    } catch (e: any) {
      failures[`calendar:${bank}`] = e.message;
      await supabase.from('cb_calendar_checks').insert({ bank_code: bank, ok: false, error: e.message, source_url: CALENDAR_SOURCES[bank].url });
    }
  }
  // PBoC: rule-based LPR fixing dates, clearly marked as not published.
  const d = new Date();
  const lpr = pbocLprFixings(d.getUTCFullYear(), d.getUTCMonth() + 1, 15);
  const { error } = await supabase.from('cb_meetings').upsert(lpr.map((p) => ({
    bank_code: 'PBOC', event_kind: 'lpr_fixing', meeting_start: null, decision_date: p.decision_date, has_projections: false,
    date_basis: 'rule_based', status: 'scheduled', source_name: 'Rule: 20th of each month, next weekday if weekend (holidays not modelled)',
    source_url: 'https://www.pbc.gov.cn/en/3688006/index.html', verified_at: now,
  })), { onConflict: 'bank_code,event_kind,decision_date' });
  if (error) failures['calendar:PBOC'] = error.message;
  meta['PBOC'] = { rule_based_rows: lpr.length };
  return { meta, ok: Object.keys(failures).length === 0 };
}

serveIngest('ingest-cb-watch', async (req: Request): Promise<IngestResult> => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    (Deno.env.get('SB_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) ?? '',
  );
  const task = (new URL(req.url).searchParams.get('task') ?? 'all').toLowerCase();
  const failures: Record<string, string> = {};

  if (task === 'calendar') {
    const { meta, ok } = await verifyCalendars(supabase, failures);
    return ok ? { ok: true, counts: {}, meta } : { ok: false, error: `Calendar verify failed: ${Object.entries(failures).map(([k, v]) => `${k}: ${v}`).join('; ')}`, meta };
  }

  const fredApiKey = Deno.env.get('FRED_API_KEY') ?? '';
  if ((task === 'rates' || task === 'model' || task === 'all') && !fredApiKey) throw new Error('FRED_API_KEY is missing');

  const outcomes: SourceOutcome[] = [];
  if (task === 'rates' || task === 'all') outcomes.push(...await runSources(supabase, rateJobs(fredApiKey), failures));
  if (task === 'money' || task === 'all') outcomes.push(...await runSources(supabase, moneyJobs(), failures));
  if (task === 'model' || task === 'all') outcomes.push(...await runSources(supabase, modelJobs(fredApiKey), failures));
  if (task === 'gold' || task === 'all') outcomes.push(...await runSources(supabase, goldJobs(), failures));

  const { counts, empty, total } = summarizeSources(outcomes);
  const meta = { task, counts_by_source: counts, failures, revision: '2026-12-06-cb-watch-v1' };
  if (empty.length > 0) return { ok: false, counts: { upserted: total }, error: `No rows written by: ${empty.join(', ')}`, meta };
  return { ok: true, counts: { upserted: total }, meta };
});
