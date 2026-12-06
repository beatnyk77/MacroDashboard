// Central Bank Watch: parsers for the official meeting calendars, plus the weekly diff against cb_meetings.
// Each parser reads the bank's own published page. A parser that finds no dates throws: a changed layout must fail loudly,
// not leave the calendar quietly stale.

export type BankCode = 'FED' | 'ECB' | 'BOJ' | 'BOE' | 'RBI' | 'PBOC';

export interface ParsedMeeting {
  bank_code: BankCode;
  event_kind: 'policy_decision' | 'lpr_fixing';
  meeting_start: string | null; // yyyy-mm-dd
  decision_date: string; // yyyy-mm-dd, the day the decision is announced
  has_projections: boolean | null; // null when the source page does not say
}

export const CALENDAR_SOURCES: Record<Exclude<BankCode, 'PBOC'>, { name: string; url: string }> = {
  FED: { name: 'Federal Reserve, FOMC calendars', url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' },
  ECB: { name: 'ECB, Governing Council meeting calendar', url: 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html' },
  BOJ: { name: 'Bank of Japan, Monetary Policy Meetings schedule', url: 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm' },
  BOE: { name: 'Bank of England, upcoming MPC dates', url: 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates' },
  RBI: { name: 'RBI, MPC meeting schedule 2026-27 (press release 2026-03-23)', url: 'https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=62422' },
};

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&#39;|&rsquo;/gi, "'")
    .replace(/\s+/g, ' ');
}

const MONTH_NUM: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const monthNum = (name: string): number => MONTH_NUM[name.slice(0, 3).toLowerCase()];
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const MONTH_RE = 'January|February|March|April|May|June|July|August|September|October|November|December';

function mustHave<T extends { decision_date: string }>(bank: string, rows: T[]): T[] {
  if (rows.length === 0) throw new Error(`${bank} calendar: no meeting dates found (page layout changed?)`);
  return rows.sort((a, b) => a.decision_date.localeCompare(b.decision_date));
}

/** FOMC: "2027 FOMC Meetings January 26-27 ... March 17-18* ..." Decision day is the second day. */
export function parseFedCalendar(text: string): ParsedMeeting[] {
  const out: ParsedMeeting[] = [];
  const headers = [...text.matchAll(/(20\d\d) FOMC Meetings/g)];
  for (const h of headers) {
    const year = Number(h[1]);
    const start = h.index! + h[0].length;
    const rest = text.slice(start);
    const stops = [rest.search(/\d{4} FOMC Meetings/), rest.indexOf('Note:'), rest.indexOf('Back to Top')].filter((n) => n >= 0);
    const block = rest.slice(0, Math.min(...stops, rest.length));
    // Only two-day ranges are meetings; single "Month d" entries are minutes releases, and "Month d-d, 2028" is a note.
    for (const m of block.matchAll(new RegExp(`(${MONTH_RE})\\s+(\\d{1,2})-(\\d{1,2})(\\*?)(?!\\d|,\\s*20)`, 'g'))) {
      const mo = monthNum(m[1]);
      out.push({
        bank_code: 'FED',
        event_kind: 'policy_decision',
        meeting_start: iso(year, mo, Number(m[2])),
        decision_date: iso(year, mo, Number(m[3])),
        // The 2026 table marks SEP meetings with an asterisk; the 2027 table carries no marks.
        has_projections: year === 2026 ? m[4] === '*' : null,
      });
    }
  }
  return mustHave('Fed', out);
}

/** ECB: "17/12/2026 Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 2), followed by press conference". */
export function parseEcbCalendar(text: string): ParsedMeeting[] {
  const out: ParsedMeeting[] = [];
  const days = new Map<string, { d1?: string; d2?: string }>();
  for (const m of text.matchAll(/(\d{2})\/(\d{2})\/(20\d\d) Governing Council of the ECB: monetary policy meeting in Frankfurt \(Day (\d)\)/g)) {
    const date = `${m[3]}-${m[2]}-${m[1]}`;
    if (m[4] === '2') {
      const k = date;
      days.set(k, { ...(days.get(k) ?? {}), d2: date });
    } else {
      // Day 1 belongs to the next Day 2, one day later.
      const d = new Date(`${date}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      const next = d.toISOString().slice(0, 10);
      days.set(next, { ...(days.get(next) ?? {}), d1: date });
    }
  }
  for (const [decision, v] of days) {
    if (!v.d2) continue;
    out.push({ bank_code: 'ECB', event_kind: 'policy_decision', meeting_start: v.d1 ?? null, decision_date: decision, has_projections: null });
  }
  return mustHave('ECB', out);
}

/** BoE: "2027 confirmed dates Thursday 4 February February MPC Summary and minutes and February Monetary Policy Report ..." */
export function parseBoeCalendar(text: string): ParsedMeeting[] {
  const out: ParsedMeeting[] = [];
  const t = text.replace(/\u00a0/g, ' ');
  const headers = [...t.matchAll(/(20\d\d) confirmed dates/g)];
  for (const h of headers) {
    const year = Number(h[1]);
    const rest = t.slice(h.index! + h[0].length);
    const stops = [rest.search(/\d{4} confirmed dates/), rest.search(/Current Bank Rate/), rest.search(/voting history/), rest.search(/Reports and announcements/)].filter((n) => n >= 0);
    const block = rest.slice(0, Math.min(...stops, rest.length));
    for (const m of block.matchAll(new RegExp(`(?:Monday|Tuesday|Wednesday|Thursday|Friday)\\s+(\\d{1,2})\\s+(${MONTH_RE})([^]*?)(?=(?:Monday|Tuesday|Wednesday|Thursday|Friday)\\s+\\d{1,2}\\s+(?:${MONTH_RE})|$)`, 'g'))) {
      const mo = monthNum(m[2]);
      out.push({
        bank_code: 'BOE',
        event_kind: 'policy_decision',
        meeting_start: null,
        decision_date: iso(year, mo, Number(m[1])),
        has_projections: /Monetary Policy Report/i.test(m[3]),
      });
    }
  }
  return mustHave('BoE', out);
}

/** BoJ: table rows start "Jan. 22 (Thurs.), 23 (Fri.)" under "Table : 2026". Decision day is the second day. */
export function parseBojCalendar(text: string): ParsedMeeting[] {
  const out: ParsedMeeting[] = [];
  const headers = [...text.matchAll(/Table : (20\d\d) Date of MPM/g)];
  headers.forEach((h, i) => {
    const year = Number(h[1]);
    const end = i + 1 < headers.length ? headers[i + 1].index! : text.length;
    const block = text.slice(h.index!, end);
    // Outlook Report months are the ones whose row has an "Outlook Report" release date; here the MPM date is enough,
    // so projections are only flagged for the standard Jan/Apr/Jul/Oct schedule when the table lists a release for it.
    for (const m of block.matchAll(/(Jan|Feb|Mar|Apr|May|June|July|Aug|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})\s+\([A-Za-z]+\.\),\s+(\d{1,2})\s+\([A-Za-z]+\.\)/g)) {
      const mo = monthNum(m[1]);
      out.push({
        bank_code: 'BOJ',
        event_kind: 'policy_decision',
        meeting_start: iso(year, mo, Number(m[2])),
        decision_date: iso(year, mo, Number(m[3])),
        has_projections: null,
      });
    }
  });
  // The table lists each meeting once as a first-column date; later columns repeat single dates, never ranges.
  const seen = new Set<string>();
  return mustHave('BoJ', out.filter((r) => (seen.has(r.decision_date) ? false : (seen.add(r.decision_date), true))));
}

/** RBI press release: "December 2, 3 and 4, 2026". Decision is announced on the last day. */
export function parseRbiCalendar(text: string): ParsedMeeting[] {
  const out: ParsedMeeting[] = [];
  for (const m of text.matchAll(new RegExp(`(${MONTH_RE})\\s+(\\d{1,2}),\\s*(\\d{1,2})\\s+and\\s+(\\d{1,2}),\\s*(20\\d\\d)`, 'g'))) {
    const mo = monthNum(m[1]);
    const y = Number(m[5]);
    out.push({ bank_code: 'RBI', event_kind: 'policy_decision', meeting_start: iso(y, mo, Number(m[2])), decision_date: iso(y, mo, Number(m[4])), has_projections: null });
  }
  return mustHave('RBI', out);
}

/**
 * PBoC has no meeting calendar. Its monthly event is the Loan Prime Rate fixing on the 20th, moved to the next business day
 * when the 20th is a weekend. Public holidays are NOT modelled, so these rows are stored as rule_based, never as published.
 */
export function pbocLprFixings(fromYear: number, fromMonth: number, months: number): ParsedMeeting[] {
  const out: ParsedMeeting[] = [];
  for (let i = 0; i < months; i++) {
    const idx = fromMonth - 1 + i;
    const y = fromYear + Math.floor(idx / 12);
    const mo = (idx % 12) + 1;
    const d = new Date(Date.UTC(y, mo - 1, 20));
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
    out.push({ bank_code: 'PBOC', event_kind: 'lpr_fixing', meeting_start: null, decision_date: d.toISOString().slice(0, 10), has_projections: false });
  }
  return out;
}

export const PARSERS: Record<Exclude<BankCode, 'PBOC'>, (text: string) => ParsedMeeting[]> = {
  FED: parseFedCalendar,
  ECB: parseEcbCalendar,
  BOJ: parseBojCalendar,
  BOE: parseBoeCalendar,
  RBI: parseRbiCalendar,
};

export interface CalendarDiff {
  added: string[];
  removed_at_source: string[];
  unchanged: number;
}

/** Compare parsed upcoming dates with stored ones. Only dates on or after `today` can be "removed at source". */
export function diffCalendar(parsed: string[], stored: string[], today: string): CalendarDiff {
  const p = new Set(parsed);
  const s = new Set(stored);
  return {
    added: parsed.filter((d) => !s.has(d)).sort(),
    removed_at_source: stored.filter((d) => d >= today && !p.has(d)).sort(),
    unchanged: parsed.filter((d) => s.has(d)).length,
  };
}
