import React from 'react';
import { TrailLink as Link } from '@/components/TrailLink';
import { Activity, Clock } from 'lucide-react';
import snapshotJson from '@/data/terminal-snapshot.json';
import { useLatestMetric } from '@/hooks/useLatestMetric';
import { FreshnessChip } from '@/components/FreshnessChip';
import { getStaleness } from '@/hooks/useStaleness';
import { cn } from '@/lib/utils';
import { formatScaledMetric } from '@/utils/formatNumber';

export interface SnapshotMetric {
    metricId: string;
    label: string;
    value: number;
    display: string;
    asOf: string | null;
    staleness: string | null;
    unit: string | null;
}

export interface TerminalSnapshot {
    generatedAt: string;
    source: string;
    available: boolean;
    reason: string | null;
    metrics: SnapshotMetric[];
}

const snapshot = snapshotJson as TerminalSnapshot;

/** Prefer live hydrate when available; fall back to build-time display string. */
function SnapshotCell({ m }: { m: SnapshotMetric }) {
    const { data: live } = useLatestMetric(m.metricId);
    const freshness = live ? getStaleness(live.lastUpdated, live.frequency) : null;

    const display =
        live?.value != null && Number.isFinite(Number(live.value))
            ? (() => {
                  const n = Number(live.value);
                  if (m.metricId.includes('GOLD') && n > 100) return `$${Math.round(n).toLocaleString()}`;
                  const scaled = formatScaledMetric(m.metricId, n);
                  if (scaled != null) return scaled;
                  if (m.metricId.includes('YIELD') || m.metricId === 'VIX_INDEX' || m.metricId === 'DXY_INDEX')
                      return n.toFixed(2);
                  return m.display;
              })()
            : m.display;

    const asOf = live?.lastUpdated ?? m.asOf;

    return (
        <div className="min-w-[7.5rem] flex-1 rounded-lg border border-border bg-background/30 px-3 py-2.5 shadow-sm">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{m.label}</div>
            <div className="font-mono text-sm font-bold tabular-nums text-foreground">{display}</div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                {asOf && <span className="truncate">{String(asOf).slice(0, 10)}</span>}
                {freshness && (
                    <FreshnessChip
                        status={freshness.state}
                        lastUpdated={asOf ?? undefined}
                        label={freshness.label}
                    />
                )}
            </div>
        </div>
    );
}

export interface TerminalSnapshotStripProps {
    className?: string;
}

/**
 * E4 — crawlable key telemetry strip.
 * Build embeds snapshot JSON; client hydrates fresher values when Supabase is available.
 */
const FALLBACK_METRICS: SnapshotMetric[] = [
    { metricId: 'FED_BALANCE_SHEET', label: 'Fed Balance Sheet', value: 0, display: '—', asOf: null, staleness: null, unit: null },
    { metricId: 'RRP_BALANCE_BN', label: 'ON RRP', value: 0, display: '—', asOf: null, staleness: null, unit: 'USD bn' },
    { metricId: 'TGA_BALANCE_BN', label: 'TGA', value: 0, display: '—', asOf: null, staleness: null, unit: 'USD bn' },
    { metricId: 'GOLD_PRICE_USD', label: 'Gold', value: 0, display: '—', asOf: null, staleness: null, unit: 'USD' },
    { metricId: 'DXY_INDEX', label: 'DXY', value: 0, display: '—', asOf: null, staleness: null, unit: null },
    { metricId: 'UST_10Y_YIELD', label: 'UST 10Y', value: 0, display: '—', asOf: null, staleness: null, unit: '%' },
    { metricId: 'VIX_INDEX', label: 'VIX', value: 0, display: '—', asOf: null, staleness: null, unit: null },
    { metricId: 'BRENT_CRUDE_PRICE', label: 'Brent', value: 0, display: '—', asOf: null, staleness: null, unit: 'USD' },
];

export const TerminalSnapshotStrip: React.FC<TerminalSnapshotStripProps> = ({ className }) => {
    const buildAsOf = snapshot.generatedAt?.slice(0, 10) ?? 'recent';
    const allMetrics = (snapshot.metrics && snapshot.metrics.length > 0) ? snapshot.metrics : FALLBACK_METRICS;
    // Hide tiles with no value at build time; the live hydrate still fills the rest.
    const metrics = snapshot.available ? allMetrics.filter((m) => m.display && m.display !== '—') : allMetrics;
    const buildAgeDays = snapshot.generatedAt
        ? Math.floor((Date.now() - new Date(snapshot.generatedAt).getTime()) / 86_400_000)
        : null;
    const buildIsOld = buildAgeDays != null && Number.isFinite(buildAgeDays) && buildAgeDays >= 2;

    return (
        <section
            className={cn(
                'mb-8 rounded-xl border border-border bg-slate-900/40 p-4 sm:p-5 shadow-2xl backdrop-blur-xl',
                className
            )}
            id="key-telemetry"
            aria-label="Terminal telemetry snapshot"
            data-seo-snapshot={snapshot.available ? 'live' : 'unavailable'}
        >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <Activity size={14} className=" text-emerald-400" />
                    <h2 className="text-[11px] font-semibold uppercase tracking-wider text-foreground">
                        Key telemetry
                    </h2>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Clock size={12} />
                    {snapshot.available ? (
                        <span>
                            Build snapshot {buildAsOf}
                            {buildIsOld && (
                                <span className="ml-1 text-amber-400" data-testid="snapshot-age">
                                    · {buildAgeDays} days old, values below refresh from the live feed when reachable
                                </span>
                            )}
                        </span>
                    ) : (
                        <span title={snapshot.reason ?? undefined}>Snapshot unavailable at build</span>
                    )}
                    <Link to="/api-docs/" className="text-primary hover:underline font-bold">
                        API →
                    </Link>
                </div>
            </div>

            {metrics.length > 0 ? (
                <div className="flex gap-2 overflow-x-auto pb-1">
                    {metrics.slice(0, 8).map((m) => (
                        <SnapshotCell key={m.metricId} m={m} />
                    ))}
                </div>
            ) : (
                <p className="text-[12px] text-terminal-dim">
                    Key series load client-side. Build snapshot empty
                    {snapshot.reason ? ` (${snapshot.reason})` : ''}. Open a metric page or API for
                    values.
                </p>
            )}

            {/* Always emit a crawlable text summary for AEO when numbers exist */}
            {metrics.length > 0 && (
                <p className="mt-3 text-[11px] leading-relaxed text-terminal-dim">
                    As of build {buildAsOf}:{' '}
                    {metrics
                        .slice(0, 6)
                        .map((m) => `${m.label} ${m.display}${m.asOf ? ` (${String(m.asOf).slice(0, 10)})` : ''}`)
                        .join(' · ')}
                    .
                </p>
            )}
        </section>
    );
};
