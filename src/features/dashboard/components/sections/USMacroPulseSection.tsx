import React, { useMemo } from 'react';
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AreaChart, Area } from 'recharts';
import { useUSMacroPulse, USMacroPulseData } from '@/hooks/useUSMacroPulse';
import { cn } from '@/lib/utils';
import {
    DollarSign,
    Wind,
    Scale,
    Home,
    Briefcase,
    TrendingUp,
    TrendingDown,
    Activity as ActivityIcon
} from 'lucide-react';
import { CHART_COLORS } from '@/constants/chartDefaults';
import { MacroChartContainer } from '@/components/charts/MacroChartContainer';

const CATEGORIES = [
    {
        id: 'capital_flows',
        label: 'Capital Flows',
        icon: DollarSign,
        color: CHART_COLORS.west,
        metrics: ['CAPITAL_FROM_EM_DEBT_BN', 'CAPITAL_FROM_GOLD_ETF_BN']
    },
    {
        id: 'inflation_regime',
        label: 'Inflation & Rates',
        icon: Wind,
        color: CHART_COLORS.orange,
        metrics: ['INFLATION_HEADLINE_YOY', 'INFLATION_CORE_YOY', 'US_10Y_YIELD']
    },
    {
        id: 'balance_of_payments',
        label: 'Balance of Payments',
        icon: Scale,
        color: CHART_COLORS.violet,
        metrics: ['US_GOODS_SERVICES_TRADE_BALANCE_USD_MN', 'BOP_RESERVES_MONTHS', 'BOP_SHORT_TERM_DEBT_GDP']
    },
    {
        id: 'housing_cycles',
        label: 'Housing Cycles',
        icon: Home,
        color: CHART_COLORS.stress,
        metrics: ['HOUSING_PRICE_INDEX', 'HOUSING_MORTGAGE_RATE_30Y']
    },
    {
        id: 'activity_regime',
        label: 'Activity Regime',
        icon: ActivityIcon,
        color: CHART_COLORS.expansion,
        metrics: ['PMI_US_MFG']
    },
    {
        id: 'labor_market',
        label: 'Labor Market',
        icon: Briefcase,
        color: CHART_COLORS.gold,
        metrics: ['LABOR_VACANCIES_JOLTS', 'LABOR_UNEMPLOYMENT_RATE', 'LABOR_WAGE_GROWTH_YOY']
    }
];

const METRIC_LABELS: Record<string, { label: string, unit: string }> = {
    CAPITAL_FROM_EM_DEBT_BN: { label: 'EM Debt Flows', unit: 'bn USD' },
    CAPITAL_FROM_GOLD_ETF_BN: { label: 'Gold ETF Flows', unit: 'bn USD' },
    INFLATION_HEADLINE_YOY: { label: 'Headline Inflation', unit: 'YoY %' },
    INFLATION_CORE_YOY: { label: 'Core Inflation', unit: 'YoY %' },
    US_GOODS_SERVICES_TRADE_BALANCE_USD_MN: { label: 'Goods & Services Trade Balance', unit: 'USD mn' },
    BOP_RESERVES_MONTHS: { label: 'FX Reserves', unit: 'm cover' },
    BOP_SHORT_TERM_DEBT_GDP: { label: 'Short-Term Debt', unit: '% GDP' },
    HOUSING_PRICE_INDEX: { label: 'Housing Price Index', unit: 'idx' },
    HOUSING_MORTGAGE_RATE_30Y: { label: '30Y Mortgage Rate', unit: '%' },
    PMI_US_MFG: { label: 'Manufacturing PMI', unit: 'pts' },
    LABOR_VACANCIES_JOLTS: { label: 'JOLTS Vacancies', unit: 'k' },
    LABOR_UNEMPLOYMENT_RATE: { label: 'Unemployment Rate', unit: '%' },
    LABOR_WAGE_GROWTH_YOY: { label: 'Wage Growth', unit: 'YoY %' },
    US_10Y_YIELD: { label: '10Y Treasury Yield', unit: '%' }
};

interface MetricRowProps {
    data: USMacroPulseData;
    color: string;
}

const MetricRow: React.FC<MetricRowProps> = ({ data, color }) => {
    const config = METRIC_LABELS[data.metric_id] || { label: data.metric_id, unit: '' };
    const isPositive = (data.delta_yoy || 0) >= 0;

    return (
        <div className="group/row flex flex-col md:flex-row items-center gap-6 py-6 px-4 hover:bg-white/[0.02] transition-all duration-300">
            {/* Label Block */}
            <div className="w-full md:w-56 space-y-1 shrink-0">
                <div className="text-xs font-semibold text-terminal-dim uppercase tracking-wider">{config.label}</div>
                <div className="text-xs font-semibold text-terminal-dim uppercase tracking-heading">{config.unit}</div>
            </div>

            {/* Sparkline Block */}
            <div className="w-full h-16 relative">
                <MacroChartContainer height="fill">
                    <AreaChart data={data.history}>
                        <defs>
                            <linearGradient id={`grad-${data.metric_id}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                                <stop offset="95%" stopColor={color} stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <Area
                            type="monotone"
                            dataKey="value"
                            stroke={color}
                            strokeWidth={2}
                            fillOpacity={1}
                            fill={`url(#grad-${data.metric_id})`}
                            animationDuration={1500}
                        />
                    </AreaChart>
                </MacroChartContainer>
                {/* 25Y context label floating inside sparkline */}
                <div className="absolute top-0 right-0 text-xs font-semibold text-white/10 uppercase tracking-wider pointer-events-none">25-YEAR CONTEXT</div>
            </div>

            {/* Value Block */}
            <div className="w-full md:w-48 flex items-center justify-between md:justify-end gap-6 shrink-0">
                <div className="text-right">
                    <div className="text-2xl font-bold text-white tracking-heading tabular-nums drop-shadow-[0_0_15px_rgba(255,255,255,0.1)]">
                        {data.current_value.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                    </div>
                    <div className={cn(
                        "text-xs font-bold tabular-nums tracking-heading flex items-center justify-end gap-1",
                        isPositive ? "text-emerald-500" : "text-rose-500"
                    )}>
                        {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {data.delta_yoy != null ? `${Math.abs(data.delta_yoy).toFixed(1)}%` : '—'}
                    </div>
                </div>

                {/* Status Indicator */}
                <div className="flex flex-col items-end gap-1">
                    <div className={cn(
                        "w-2 h-2 rounded-full shrink-0 shadow-[0_0_10px_currentcolor]",
                        data.isStale ? "text-amber-500 bg-amber-500 animate-pulse" :
                            (data.z_score || 0) > 1.5 ? "text-rose-500 bg-rose-500" :
                                (data.z_score || 0) < -1.5 ? "text-amber-500 bg-amber-500" :
                                    "text-emerald-500 bg-emerald-500"
                    )} />
                    {data.isStale && (
                        <span className="text-xs font-semibold text-amber-500/60 uppercase tracking-heading">Delay</span>
                    )}
                </div>
            </div>
        </div>
    );
};

export const USMacroPulseSection: React.FC = () => {
    const { data: pulseData } = useUSMacroPulse();

    const groupedData = useMemo(() => {
        if (!pulseData) return {};
        return pulseData.reduce((acc, metric) => {
            acc[metric.metric_id] = metric;
            return acc;
        }, {} as Record<string, USMacroPulseData>);
    }, [pulseData]);

    if (!pulseData) {
        return (
            <div className="space-y-8">
                {[1, 2, 3].map(i => (
                    <Skeleton key={i} className="h-64 w-full rounded-xl bg-white/5" />
                ))}
            </div>
        );
    }

    return (
        <div className="space-y-8 pb-12">
            {CATEGORIES.map((cat) => (
                <Card
                    key={cat.id}
                    className="p-6 bg-background/40 backdrop-blur-3xl border-border shadow-2xl overflow-hidden rounded-xl relative group"
                >
                    {/* Background Glow */}
                    <div
                        className="absolute top-0 right-0 w-[400px] h-[400px] rounded-full blur-[100px] -mr-32 -mt-32 opacity-[0.03] transition-opacity group-hover:opacity-[0.07]"
                        style={{ backgroundColor: cat.color }}
                    />

                    <div className="relative z-10 space-y-6">
                        {/* Section Header */}
                        <div className="flex items-center gap-4 px-4 overflow-visible">
                            <div
                                className="p-2.5 rounded-xl border shadow-inner"
                                style={{
                                    backgroundColor: `${cat.color}10`,
                                    borderColor: `${cat.color}20`,
                                    color: cat.color
                                }}
                            >
                                <cat.icon className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-xl font-light text-white flex items-center gap-2">
                                    <span className="w-8 h-px" style={{ backgroundColor: cat.color }} />
                                    {cat.label}
                                </h3>
                                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mt-0.5">
                                    Institutional Regime Monitoring
                                    {cat.metrics.some(m => pulseData.find(pd => pd.metric_id === m)?.isStale) && (
                                        <span className="ml-2 text-amber-500/80 font-bold">• DATA DELAYED</span>
                                    )}
                                </p>
                            </div>
                        </div>

                        {/* Rows Grid */}
                        <div className="divide-y divide-white/[0.03]">
                            {cat.metrics.map(metricId => {
                                const data = groupedData[metricId];
                                if (!data) return null;
                                return (
                                    <MetricRow
                                        key={metricId}
                                        data={data}
                                        color={cat.color}
                                    />
                                );
                            })}
                        </div>
                    </div>
                </Card>
            ))}

            {/* Methodology Note */}
            <div className="px-8 py-6 rounded-xl bg-blue-500/[0.02] border border-blue-500/10 flex items-start gap-4">
                <div className="p-2 rounded-lg bg-blue-500/10">
                    <ActivityIcon color={CHART_COLORS.west} size={16} />
                </div>
                <div>
                    <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider">Institutional Note:</span>
                    <p className="text-xs text-terminal-dim leading-relaxed mt-1">
                        All sparklines represent 25-year indexed historical distribution. Current levels are benchmarked against 3-year rolling standard deviations (Z-Scores) to identify regime instability. Sources include FRED, US Treasury, and BLS.
                    </p>
                </div>
            </div>
        </div>
    );
};
