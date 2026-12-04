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
