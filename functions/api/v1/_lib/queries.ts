/**
 * Data functions behind the documented REST endpoints.
 *
 * These mirror the MCP server queries in `mcp/graphiquestor/src/queries/*` so the
 * REST API and the MCP server can never disagree about what a metric means.
 * Where the warehouse has no data for a documented field, the response says so
 * explicitly (`missing`) instead of inventing a value.
 */
import {
    ApiEnv,
    apiMetricId,
    countryMatcher,
    isoDate,
    isoDaysAgo,
    isoDaysAhead,
    resolveMetricId,
    round,
    sbSelect,
    stalenessLabel,
} from './core';

interface LatestMetricRow {
    metric_id: string;
    metric_name: string | null;
    category: string | null;
    unit: string | null;
    unit_label: string | null;
    value: number | null;
    as_of_date: string | null;
    z_score: number | null;
    staleness_flag: string | null;
    source_name: string | null;
    source_ref: string | null;
    provenance: string | null;
}

interface ObservationRow {
    as_of_date: string;
    value: number | null;
}

interface DailySignalRow {
    signal_date: string;
    regime: 'RISK_ON' | 'NEUTRAL' | 'RISK_OFF';
    score: number | null;
    confidence_pct: number | null;
    score_delta: number | null;
    component_scores: Record<string, number> | null;
    key_driver: string | null;
    watch_item: string | null;
    computed_at: string | null;
}

interface IndiaMacroRow {
    metric_id: string;
    metric_name: string | null;
    value: number | null;
    unit: string | null;
    unit_label: string | null;
    as_of_date: string | null;
    staleness_flag: string | null;
}

interface UpcomingEventRow {
    id: string | null;
    event_date: string;
    event_name: string | null;
    country: string | null;
    impact_level: string | null;
    forecast: string | null;
    previous: string | null;
    actual: string | null;
    surprise: string | null;
    source_url: string | null;
}

interface CbMeetingRow {
    bank_code: string;
    event_kind: 'policy_decision' | 'lpr_fixing';
    meeting_start: string | null;
    decision_date: string;
    date_basis: 'published' | 'rule_based';
    status: string;
    source_name: string;
    source_url: string;
}

const METHODOLOGY: Array<{ test: (id: string) => boolean; url: string }> = [
    { test: (id) => id.startsWith('IN_'), url: '/methods/india-credit-cycle-clock' },
    { test: (id) => /LIQUIDITY|RRP_|TGA_/.test(id), url: '/methods/global-net-liquidity' },
    { test: (id) => /DEDOLLAR|GOLD/.test(id), url: '/methods/de-dollarization-guide' },
    { test: (id) => id.startsWith('CN_'), url: '/methods/china-debt-iceberg' },
];

function methodologyFor(metricId: string): string | null {
    return METHODOLOGY.find((entry) => entry.test(metricId))?.url ?? null;
}

function unitFor(row: { unit_label?: string | null; unit?: string | null }): string {
    return row.unit_label ?? row.unit ?? '';
}

/**
 * `IN_FX_RESERVES` is stored in USD millions while its label says "USD bn",
 * which would publish India's reserves 1000x too large. Convert to billions and
 * flag the adjustment rather than repeat a wrong unit.
 */
export function normaliseValue(
    liveMetricId: string,
    value: number | null,
): { value: number | null; unitAdjusted: boolean } {
    if (value === null) return { value: null, unitAdjusted: false };
    if (liveMetricId === 'IN_FX_RESERVES' && Math.abs(value) > 10000) {
        return { value: round(value / 1000, 1), unitAdjusted: true };
    }
    return { value: round(value), unitAdjusted: false };
}

export async function listMetrics(
    env: ApiEnv,
    params: { country?: string | null; category?: string | null; limit?: number },
) {
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 400);
    const query = new URLSearchParams({
        select: '*',
        order: 'metric_id.asc',
        limit: String(Math.min(limit * 2, 540)),
    });
    if (params.category) query.set('category', `ilike.*${params.category}*`);

    const rows = await sbSelect<LatestMetricRow[]>(env, `/vw_latest_metrics?${query.toString()}`);
    const matchCountry = countryMatcher(params.country);
    const filtered = matchCountry ? rows.filter((row) => matchCountry(row.metric_id)) : rows;

    const data = filtered.slice(0, limit).map((row) => {
        const normalised = normaliseValue(row.metric_id, row.value);
        return {
            metric_id: apiMetricId(row.metric_id),
            live_metric_id: row.metric_id,
            label: row.metric_name ?? row.metric_id,
            value: normalised.value,
            unit: unitFor(row),
            as_of: row.as_of_date,
            staleness: stalenessLabel(row.staleness_flag),
            source: row.source_name ?? row.source_ref ?? 'GraphiQuestor',
            z_score: round(row.z_score, 2),
            methodology_url: methodologyFor(row.metric_id),
            unit_adjusted: normalised.unitAdjusted || undefined,
        };
    });

    return {
        data,
        total: data.length,
        country: params.country ? params.country.toUpperCase() : null,
        category: params.category ?? null,
    };
}

export async function getObservations(
    env: ApiEnv,
    params: { metricId: string; from?: string | null; to?: string | null; limit?: number },
) {
    const liveId = resolveMetricId(params.metricId);
    const from = params.from || isoDaysAgo(90);
    const to = params.to || isoDate(new Date());
    const limit = Math.min(Math.max(params.limit ?? 90, 1), 730);

    const [meta, observations] = await Promise.all([
        sbSelect<LatestMetricRow[]>(
            env,
            `/vw_latest_metrics?select=metric_id,metric_name,unit,unit_label,staleness_flag&metric_id=eq.${encodeURIComponent(liveId)}&limit=1`,
        ),
        sbSelect<ObservationRow[]>(
            env,
            `/metric_observations?select=as_of_date,value&metric_id=eq.${encodeURIComponent(liveId)}&as_of_date=gte.${from}&as_of_date=lte.${to}&order=as_of_date.desc&limit=${limit}`,
        ),
    ]);

    const metaRow = meta[0];
    return {
        metric_id: apiMetricId(liveId),
        live_metric_id: liveId,
        label: metaRow?.metric_name ?? liveId,
        unit: unitFor(metaRow ?? {}),
        staleness: stalenessLabel(metaRow?.staleness_flag),
        observations: observations
            .slice()
            .reverse()
            .map((row) => ({ date: row.as_of_date, value: round(row.value) })),
        from,
        to,
        returned: observations.length,
    };
}

export async function getRegimeCurrent(env: ApiEnv) {
    const rows = await sbSelect<DailySignalRow[]>(
        env,
        '/vw_latest_daily_signal?select=signal_date,regime,score,confidence_pct,score_delta,component_scores,key_driver,watch_item,computed_at&limit=1',
    );
    const row = rows[0];
    if (!row) return null;

    const components = row.component_scores ?? {};
    const label = row.regime === 'RISK_ON' ? 'Expansion' : row.regime === 'RISK_OFF' ? 'Tightening' : 'Neutral';

    return {
        regime_label: label,
        regime_raw: row.regime,
        regime_score: round(row.score, 1),
        confidence_interval: round((row.confidence_pct ?? 0) / 100, 2),
        score_delta: round(row.score_delta, 1),
        signal_components: {
            volatility: round(components.vol, 1),
            rates: round(components.rates, 1),
            dollar: round(components.dollar, 1),
            metals: round(components.metals, 1),
            liquidity: round(components.liquidity, 1),
        },
        key_driver: row.key_driver,
        watch_item: row.watch_item,
        as_of: row.computed_at ?? row.signal_date,
        signal_date: row.signal_date,
        is_stale: row.signal_date !== isoDate(new Date()),
        methodology_url: '/methods/regime-scoring',
    };
}

const COMPOSITES = [
    { id: 'gq_net_liquidity_zscore', label: 'Net Liquidity Z-Score' },
    { id: 'india_macro_composite', label: 'India Macro Score' },
    { id: 'gq_dedollarization_index', label: 'De-Dollarization Index' },
    { id: 'g20_sovereign_stress_avg', label: 'G20 Sovereign Stress' },
] as const;

function regimeFor(id: string, value: number): string | null {
    if (id === 'gq_net_liquidity_zscore') return value > 0.5 ? 'Expanding' : value < -0.5 ? 'Contracting' : 'Neutral';
    if (id === 'india_macro_composite') return value >= 60 ? 'Expansion' : value <= 40 ? 'Contraction' : 'Neutral';
    if (id === 'g20_sovereign_stress_avg') return value >= 60 ? 'Elevated' : value <= 40 ? 'Contained' : 'Moderate';
    if (id === 'gq_dedollarization_index') return value >= 55 ? 'accelerating' : value <= 45 ? 'stable' : 'gradual';
    return null;
}

export async function getCompositeScores(env: ApiEnv) {
    const ids = COMPOSITES.map((composite) => composite.id).join(',');
    const [metrics, liquidity] = await Promise.all([
        sbSelect<LatestMetricRow[]>(
            env,
            `/vw_latest_metrics?select=metric_id,value,as_of_date,staleness_flag,source_name&metric_id=in.(${ids})`,
        ),
        sbSelect<Array<{ z_score: number | null; as_of_date: string; alarm_status: string | null }>>(
            env,
            '/vw_net_liquidity?select=z_score,as_of_date,alarm_status&order=as_of_date.desc&limit=1',
        ).catch(() => []),
    ]);

    const scores: Record<string, unknown> = {};
    const missing: string[] = [];
    let staleCount = 0;

    for (const composite of COMPOSITES) {
        const row = metrics.find((candidate) => candidate.metric_id === composite.id);
        if (row && row.value !== null) {
            const value = round(row.value) ?? 0;
            if (row.staleness_flag !== 'fresh') staleCount += 1;
            scores[composite.id] = {
                value,
                label: composite.label,
                regime: regimeFor(composite.id, value),
                staleness: stalenessLabel(row.staleness_flag),
                as_of: row.as_of_date,
                source: row.source_name ?? 'GQ Proprietary',
            };
            continue;
        }
        if (composite.id === 'gq_net_liquidity_zscore' && liquidity[0]?.z_score != null) {
            const value = round(liquidity[0].z_score) ?? 0;
            scores[composite.id] = {
                value,
                label: composite.label,
                regime: regimeFor(composite.id, value),
                staleness: 'unknown',
                as_of: liquidity[0].as_of_date,
                source: 'GQ Composite (vw_net_liquidity)',
                alarm_status: liquidity[0].alarm_status,
            };
            continue;
        }
        missing.push(composite.id);
    }

    return {
        scores,
        score_count: Object.keys(scores).length,
        stale_count: staleCount,
        // Documented composites the warehouse has no stored series for. Empty
        // when everything is published; never silently omitted.
        missing,
    };
}

const INDIA_SUMMARY_IDS = [
    'IN_REPO_RATE',
    'IN_CPI_YOY',
    'IN_GDP_GROWTH_YOY',
    'IN_FX_RESERVES',
    'IN_GST_COLLECTIONS_INR_CR',
    'IN_BANK_CREDIT_GROWTH_YOY',
    'IN_POLICY_RATE',
    'IN_WPI_YOY',
    'IN_IIP_YOY',
    'USD_INR_RATE',
] as const;

export async function getIndiaSummary(env: ApiEnv) {
    const [indiaRows, latestRows] = await Promise.all([
        sbSelect<IndiaMacroRow[]>(env, '/vw_india_macro?select=*'),
        sbSelect<LatestMetricRow[]>(
            env,
            `/vw_latest_metrics?select=metric_id,value,as_of_date,staleness_flag,unit,unit_label,metric_name&metric_id=in.(${INDIA_SUMMARY_IDS.join(',')})`,
        ),
    ]);

    const metrics: Record<string, { value: number | null; unit: string; as_of: string | null; staleness: string }> = {};
    const missing: string[] = [];
    let staleCount = 0;

    for (const liveId of INDIA_SUMMARY_IDS) {
        const row =
            latestRows.find((candidate) => candidate.metric_id === liveId) ??
            (indiaRows.find((candidate) => candidate.metric_id === liveId) as LatestMetricRow | undefined);
        if (!row || row.value === null) {
            missing.push(apiMetricId(liveId));
            continue;
        }
        const normalised = normaliseValue(liveId, row.value);
        if (row.staleness_flag && row.staleness_flag !== 'fresh') staleCount += 1;
        metrics[apiMetricId(liveId)] = {
            value: normalised.value,
            unit: unitFor(row),
            as_of: row.as_of_date ?? null,
            staleness: stalenessLabel(row.staleness_flag),
        };
    }

    const compositeRow = indiaRows.find((row) => row.metric_id === 'india_macro_composite');
    const macroScore = compositeRow?.value != null ? round(compositeRow.value, 1) : null;

    const asOf = indiaRows.reduce<string | null>((latest, row) => {
        if (!row.as_of_date) return latest;
        return !latest || row.as_of_date > latest ? row.as_of_date : latest;
    }, null);

    return {
        as_of: asOf,
        macro_score: macroScore,
        regime: macroScore === null ? null : macroScore >= 60 ? 'Expansion' : macroScore <= 40 ? 'Contraction' : 'Neutral',
        metrics,
        metric_count: Object.keys(metrics).length,
        missing,
        stale_count: staleCount,
        dashboard_url: '/intel/india',
    };
}

function inferEventType(name: string, country: string | null): string {
    const upper = name.toUpperCase();
    if (upper.includes('FOMC') || upper.includes('FED')) return 'FOMC';
    if (upper.includes('RBI') || upper.includes('MPC')) return 'RBI_MPC';
    if (upper.includes('G20')) return 'G20';
    if (/(CPI|GDP|PMI|RETAIL)/.test(upper)) return 'DATA_RELEASE';
    return country === 'US' ? 'DATA_RELEASE' : 'MACRO_EVENT';
}

const BANK_EVENT_TYPE: Record<string, string> = {
    FED: 'FOMC',
    RBI: 'RBI_MPC',
    ECB: 'ECB',
    BOJ: 'BOJ',
    BOE: 'BOE',
    PBOC: 'PBOC',
};

const BANK_LABEL: Record<string, string> = {
    FED: 'Federal Reserve',
    RBI: 'Reserve Bank of India',
    ECB: 'European Central Bank',
    BOJ: 'Bank of Japan',
    BOE: 'Bank of England',
    PBOC: "People's Bank of China",
};

export async function getEvents(
    env: ApiEnv,
    params: { from?: string | null; to?: string | null; type?: string | null },
) {
    const from = params.from || isoDate(new Date());
    const to = params.to || isoDaysAhead(30);
    const wanted = params.type ? params.type.trim().toUpperCase() : null;

    const [releases, meetings] = await Promise.all([
        sbSelect<UpcomingEventRow[]>(
            env,
            `/vw_upcoming_events?select=*&event_date=gte.${from}&event_date=lte.${to}&order=event_date.asc`,
        ).catch(() => []),
        sbSelect<CbMeetingRow[]>(
            env,
            `/cb_meetings?select=bank_code,event_kind,meeting_start,decision_date,date_basis,status,source_name,source_url&decision_date=gte.${from}&decision_date=lte.${to}&order=decision_date.asc`,
        ).catch(() => []),
    ]);

    const events = [
        ...meetings
            .filter((meeting) => meeting.status === 'scheduled')
            .map((meeting) => {
                const type = BANK_EVENT_TYPE[meeting.bank_code] ?? 'CENTRAL_BANK';
                const label = BANK_LABEL[meeting.bank_code] ?? meeting.bank_code;
                return {
                    id: `${meeting.bank_code.toLowerCase()}_${meeting.event_kind}_${meeting.decision_date}`,
                    type,
                    title:
                        meeting.event_kind === 'lpr_fixing'
                            ? `${label} LPR fixing`
                            : `${label} policy decision`,
                    date: meeting.decision_date,
                    meeting_start: meeting.meeting_start,
                    country: meeting.bank_code === 'FED' ? 'US' : meeting.bank_code === 'RBI' ? 'IN' : null,
                    impact: 'high',
                    consensus: null,
                    prior: null,
                    actual: null,
                    surprise: null,
                    date_basis: meeting.date_basis,
                    source: meeting.source_name,
                    source_url: meeting.source_url,
                };
            }),
        ...releases.map((release) => {
            const name = release.event_name ?? 'Scheduled release';
            const type = inferEventType(name, release.country);
            return {
                id: release.id ?? `${type}_${release.event_date}`,
                type,
                title: name,
                date: release.event_date,
                meeting_start: null,
                country: release.country,
                impact: (release.impact_level ?? 'medium').toLowerCase(),
                consensus: release.forecast,
                prior: release.previous,
                actual: release.actual,
                surprise: release.surprise,
                date_basis: null,
                source: 'Scheduled releases feed',
                source_url: release.source_url,
            };
        }),
    ];

    const filtered = wanted ? events.filter((event) => event.type === wanted) : events;
    filtered.sort((a, b) => a.date.localeCompare(b.date));

    return { events: filtered, total: filtered.length, from, to };
}
