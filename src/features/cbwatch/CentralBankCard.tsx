import React from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { FreshnessChip } from '@/components/FreshnessChip';
import { useLatestMetric, type MetricData } from '@/hooks/useLatestMetric';
import { getStaleness } from '@/hooks/useStaleness';
import { METRIC_IDS as MID } from '@/constants/metricIds';
import {
    BankConfig, CbMeeting, countdownText, describeSourceRef, daysUntil, formatDecisionDate, formatRate, formatTrillions, nextMeeting, stanceFrom, todayISO,
} from '@/lib/cbWatch';

const LABEL = 'text-[11px] font-mono uppercase tracking-wider text-terminal-dim';
const VALUE = 'font-mono tabular-nums text-white';

/** Source line under every number: who published it, for which date. */
const SourceLine: React.FC<{ m: MetricData | null | undefined; note?: string }> = ({ m, note }) => (
    <p className="mt-1 text-[11px] font-mono text-terminal-dim break-words">
        {m ? <>As of {m.lastUpdated} · {describeSourceRef(m.sourceRef) ?? 'Source reference missing'}</> : 'No observation stored'}
        {note ? <> · {note}</> : null}
    </p>
);

const Unavailable: React.FC<{ reason: string }> = ({ reason }) => (
    <div>
        <p className={`${VALUE} text-lg text-terminal-dim`}>Unavailable</p>
        <p className="mt-1 text-[11px] font-mono text-terminal-dim">{reason}</p>
    </div>
);

function useMetrics(ids: string[]) {
    // Fixed-length lists per card, so the hook order is stable.
    const a = useLatestMetric(ids[0] ?? '');
    const b = useLatestMetric(ids[1] ?? '');
    return [a, b];
}

const PolicyRate: React.FC<{ bank: BankConfig }> = ({ bank }) => {
    const [first, second] = useMetrics(bank.rateMetrics);
    const loading = first.isLoading || (bank.rateMetrics.length > 1 && second.isLoading);
    if (loading) return <Skeleton className="h-10 w-40" />;
    const lo = first.data, hi = bank.rateMetrics.length > 1 ? second.data : null;
    if (!lo || (bank.rateMetrics.length > 1 && !hi)) return <Unavailable reason={`${bank.rateLabel}: no stored observation`} />;
    const text = hi ? formatRate(lo.value, hi.value) : formatRate(lo.value);
    const delta = lo.delta;
    return (
        <div>
            <p className={`${VALUE} text-3xl font-semibold`}>{text}</p>
            <p className={`${LABEL} mt-1`}>{bank.rateLabel}</p>
            {delta !== null && delta !== undefined && (
                <p className="text-[11px] font-mono text-terminal-dim">
                    {delta === 0 ? 'Unchanged' : delta > 0 ? 'Raised' : 'Cut'} {delta === 0 ? '' : `${Math.abs(delta).toFixed(2)} pts`} vs previous {lo.deltaPeriod}
                </p>
            )}
            <SourceLine m={lo} note={bank.rateNote} />
        </div>
    );
};

const ExtraRate: React.FC<{ label: string; metric: string }> = ({ label, metric }) => {
    const { data } = useLatestMetric(metric);
    return (
        <div>
            <p className={LABEL}>{label}</p>
            {data ? <p className={`${VALUE} text-sm`}>{data.value.toFixed(2)}% <span className="text-terminal-dim">({data.lastUpdated})</span></p> : <p className="text-sm font-mono text-terminal-dim">Unavailable</p>}
        </div>
    );
};

const ModelRow: React.FC<{ bank: BankConfig }> = ({ bank }) => {
    const { data: model, isLoading } = useLatestMetric(bank.code === 'FED' ? MID.CBW_FED_TAYLOR_RATE : '');
    const { data: lower } = useLatestMetric(bank.code === 'FED' ? MID.CBW_FED_TARGET_LOWER : '');
    const { data: upper } = useLatestMetric(bank.code === 'FED' ? MID.CBW_FED_TARGET_UPPER : '');
    if (bank.code !== 'FED') return <Unavailable reason={bank.modelNote} />;
    if (isLoading) return <Skeleton className="h-8 w-32" />;
    if (!model || !lower || !upper) return <Unavailable reason="Taylor rate: inputs not stored yet" />;
    const mid = (lower.value + upper.value) / 2;
    const s = stanceFrom(mid, model.value);
    return (
        <div>
            <p className={`${VALUE} text-xl`}>{model.value.toFixed(2)}%</p>
            <p className={`${LABEL} mt-1`}>Model rate (Taylor, balanced approach)</p>
            {s && (
                <p className="text-sm font-mono text-white">
                    {s.stance} <span className="text-terminal-dim">· policy midpoint {mid.toFixed(2)}% is {Math.abs(s.gapBp)} bp {s.gapBp >= 0 ? 'above' : 'below'} the model (dead band ±50 bp)</span>
                </p>
            )}
            <SourceLine m={model} note="r* = FOMC longer-run median funds rate less 2%. A rule, not a forecast." />
        </div>
    );
};

const BroadMoney: React.FC<{ bank: BankConfig }> = ({ bank }) => {
    const { data, isLoading } = useLatestMetric(bank.moneyMetric);
    if (isLoading) return <Skeleton className="h-8 w-32" />;
    if (!data) return <Unavailable reason={`${bank.moneyLabel}: no stored observation`} />;
    return (
        <div>
            <p className={`${VALUE} text-xl`}>{formatTrillions(data.value, bank.moneyToTrillions, bank.moneyCurrency)}</p>
            <p className={`${LABEL} mt-1`}>Broad money · {bank.moneyLabel}</p>
            <SourceLine m={data} />
        </div>
    );
};

const Gold: React.FC<{ bank: BankConfig }> = ({ bank }) => {
    const { data, isLoading } = useLatestMetric(bank.goldMetric);
    if (isLoading) return <Skeleton className="h-8 w-32" />;
    if (!data) return <Unavailable reason={`${bank.goldLabel}: no stored observation`} />;
    return (
        <div>
            <p className={`${VALUE} text-xl text-amber-400`}>{data.value.toLocaleString('en-US', { maximumFractionDigits: 1 })} t</p>
            <p className={`${LABEL} mt-1`}>{bank.goldLabel}</p>
            <SourceLine m={data} />
        </div>
    );
};

export const CentralBankCard: React.FC<{ bank: BankConfig; meetings: CbMeeting[] | undefined; meetingsLoading: boolean }> = ({ bank, meetings, meetingsLoading }) => {
    const rate = useLatestMetric(bank.rateMetrics[0]);
    const fresh = getStaleness(rate.data?.lastUpdated, rate.data?.frequency);
    const today = todayISO();
    const next = meetings ? nextMeeting(bank.code, meetings, today) : null;
    const days = next ? daysUntil(next.decision_date, today) : null;

    return (
        <Card variant="metric" className="p-5 space-y-5" aria-label={`${bank.name} card`}>
            <header className="flex items-start justify-between gap-3">
                <div>
                    <p className={LABEL}>{bank.country}</p>
                    <h3 className="text-base font-semibold tracking-heading text-white">{bank.name}</h3>
                </div>
                <FreshnessChip status={fresh.state} lastUpdated={rate.data?.lastUpdated} sourceRef={rate.data?.sourceRef} provenance={rate.data?.provenance} />
            </header>

            <section aria-label="Next decision">
                <p className={LABEL}>{next?.event_kind === 'lpr_fixing' ? 'Next LPR fixing' : 'Next decision'}</p>
                {meetingsLoading ? <Skeleton className="h-8 w-48" /> : next && days !== null ? (
                    <>
                        <p className={`${VALUE} text-lg`}>{formatDecisionDate(next.decision_date)} <span className="text-terminal-dim">· {countdownText(days)}</span></p>
                        <p className="mt-1 text-[11px] font-mono text-terminal-dim">
                            {next.date_basis === 'rule_based' ? 'RULE-BASED (20th, next weekday, holidays not modelled)' : 'PUBLISHED'}
                            {next.has_projections ? ' · with projections' : ''} · <a className="underline hover:text-white" href={next.source_url} target="_blank" rel="noreferrer">{next.source_name}</a> · verified {next.verified_at.slice(0, 10)}
                        </p>
                    </>
                ) : <Unavailable reason="No scheduled date published for this bank yet" />}
            </section>

            <section aria-label="Policy rate"><PolicyRate bank={bank} /></section>
            {bank.extraRates && (
                <div className="grid grid-cols-2 gap-3">{bank.extraRates.map((e) => <ExtraRate key={e.metric} {...e} />)}</div>
            )}
            <section aria-label="Model rate and stance"><ModelRow bank={bank} /></section>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-border pt-4">
                <section aria-label="Broad money"><BroadMoney bank={bank} /></section>
                <section aria-label="Gold reserves"><Gold bank={bank} /></section>
            </div>
        </Card>
    );
};
