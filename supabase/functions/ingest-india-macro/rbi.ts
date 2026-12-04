/** RBI policy repo rate, read from the "Current Rates" box on the RBI home page (rbi.org.in). */
export const RBI_HOME_URL = 'https://www.rbi.org.in/';

/** Extract "Policy Repo Rate : 6.00%" from the page HTML. Returns null if the layout changed or the value is implausible. */
export function parseRepoRate(html: string): number | null {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ');
  const m = /Policy\s+Repo\s+Rate\s*:\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i.exec(text);
  if (!m) return null;
  const v = parseFloat(m[1]);
  return v > 0 && v < 20 ? v : null;
}

export async function fetchRepoRate(): Promise<number> {
  const res = await fetch(RBI_HOME_URL, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`RBI home page HTTP ${res.status}`);
  const rate = parseRepoRate(await res.text());
  if (rate === null) throw new Error('RBI home page: Policy Repo Rate not found (layout changed?)');
  return rate;
}

/** Today's date in India (the rate is "as confirmed on this day"). */
export function istDate(now = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}
