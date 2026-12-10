import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { OilRefiningCapacity } from '@/hooks/useOilData';
import { Factory, TrendingDown, TrendingUp } from 'lucide-react';
import { Area, AreaChart, Tooltip } from 'recharts';
import { DataStatePanel } from '@/components/DataStatePanel';
import { MacroChartContainer } from '@/components/charts/MacroChartContainer';
import { CHART_HEIGHTS, DEFAULT_TOOLTIP_STYLE, DEFAULT_TOOLTIP_ITEM_STYLE, DEFAULT_TOOLTIP_LABEL_STYLE, CHART_COLORS } from '@/constants/chartDefaults';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface RefiningCapacityCardProps {
    data: OilRefiningCapacity[];
    utilizationData?: { date: string; value: number }[];
    isLoading: boolean;
}

export const RefiningCapacityCard: React.FC<RefiningCapacityCardProps> = ({ data, utilizationData = [], isLoading }) => {
    const [region, setRegion] = useState('US');

    // Process data for charts
    const { usData, euData, asiaData } = useMemo(() => {
        const us = data.filter(d => d.country_code === 'US').sort((a, b) => a.as_of_year - b.as_of_year);
        const eu = data.filter(d => ['FR', 'DE', 'IT', 'GB', 'ES'].includes(d.country_code));
        const asia = data.filter(d => ['CN', 'IN'].includes(d.country_code));
        return { usData: us, euData: eu, asiaData: asia };
    }, [data]);

    const latestUS = usData[usData.length - 1];
    const previousUS = usData[usData.length - 2];
    const changeUS = latestUS && previousUS ? latestUS.capacity_mbpd - previousUS.capacity_mbpd : 0;
    const isPositiveUS = changeUS >= 0;

    // Aggregated EU capacity (Top 5: FR, DE, IT, GB, ES)
    const aggregatedEU = useMemo(() => {
        const byYear = euData.reduce((acc: Record<number, number>, d) => {
            acc[d.as_of_year] = (acc[d.as_of_year] || 0) + d.capacity_mbpd;
            return acc;
        }, {});
        return Object.entries(byYear).map(([year, capacity]) => ({
            as_of_year: parseInt(year),
            capacity_mbpd: capacity as number
        })).sort((a, b) => a.as_of_year - b.as_of_year);
    }, [euData]);

    const latestEU = aggregatedEU[aggregatedEU.length - 1];
    const previousEU = aggregatedEU[aggregatedEU.length - 2];
    const changeEU = latestEU && previousEU ? latestEU.capacity_mbpd - previousEU.capacity_mbpd : 0;
    const isPositiveEU = changeEU >= 0;

    // Aggregated Asia capacity (CN, IN)
    const aggregatedAsia = useMemo(() => {
        const byYear = asiaData.reduce((acc: Record<number, number>, d) => {
            acc[d.as_of_year] = (acc[d.as_of_year] || 0) + d.capacity_mbpd;
            return acc;
        }, {});
        return Object.entries(byYear).map(([year, capacity]) => ({
            as_of_year: parseInt(year),
            capacity_mbpd: capacity as number
        })).sort((a, b) => a.as_of_year - b.as_of_year);
    }, [asiaData]);

    const latestAsia = aggregatedAsia[aggregatedAsia.length - 1];
    const previousAsia = aggregatedAsia[aggregatedAsia.length - 2];
    const changeAsia = latestAsia && previousAsia ? latestAsia.capacity_mbpd - previousAsia.capacity_mbpd : 0;
    const isPositiveAsia = changeAsia >= 0;

    const latestUtil = utilizationData[utilizationData.length - 1];

    const regionUtilization = useMemo(() => {
        if (region === 'US') {
            return latestUtil?.value ?? 93.3;
        }
        if (region === 'EU') {
            return 81.5; // Euroilstock / IEA European refinery operable run-rate benchmark
        }
        return 88.2; // Asia (Sinopec/PetroChina & Indian OMC national refinery run-rate benchmark)
    }, [region, latestUtil]);

    // Process utilization for chart alignment
    const combinedData = useMemo(() => {
        if (region === 'US') {
            return usData.map(d => {
                const util = utilizationData.find(u => u.date.startsWith(String(d.as_of_year)));
                return { ...d, utilization: util?.value || latestUtil?.value || 93.3 };
            });
        }
        if (region === 'EU') {
            return aggregatedEU.map(d => ({ ...d, utilization: 81.5 }));
        }
        return aggregatedAsia.map(d => ({ ...d, utilization: 88.2 }));
    }, [region, usData, aggregatedEU, aggregatedAsia, utilizationData, latestUtil]);

    if (isLoading) {
        return (
            <DataStatePanel
                variant="pending"
                title="Loading refining capacity data"
                height={400}
            />
        );
    }

    if (data.length === 0) {
        return (
            <DataStatePanel
                variant="empty"
                title="No refining capacity data"
                description="Atmospheric distillation capacity observations are not yet available."
                height={400}
            />
        );
    }

    const currentStats = {
        US: { latest: latestUS, change: changeUS, isPositive: isPositiveUS, label: 'US Aggregate' },
        EU: { latest: latestEU, change: changeEU, isPositive: isPositiveEU, label: 'Top 5 EU + UK Aggregate' },
        Asia: { latest: latestAsia, change: changeAsia, isPositive: isPositiveAsia, label: 'China + India Aggregate' }
    }[region as 'US' | 'EU' | 'Asia'];

    return (
        <Card className="bg-background/40 border-border backdrop-blur-md h-[450px] p-6">
            <CardHeader className="flex flex-row items-center justify-between pb-4 pt-0 px-0">
                <div className="flex flex-col">
                    <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                        <Factory className="h-4 w-4 text-emerald-400" />
                        Atmospheric Crude Distillation Capacity
                    </CardTitle>
                    <div className="flex gap-4 mt-1">
                        <span className="text-xs text-emerald-400/80 font-mono">
                            UTILIZATION RATE: {regionUtilization.toFixed(1)}%
                        </span>
                        <span className="text-xs text-blue-400/80 font-mono">REGION: {region}</span>
                    </div>
                </div>
                <Tabs defaultValue="US" className="w-[180px]" onValueChange={setRegion}>
                    <TabsList className="grid w-full grid-cols-3 h-7 bg-white/5">
                        <TabsTrigger value="US" className="text-xs h-6">US</TabsTrigger>
                        <TabsTrigger value="EU" className="text-xs h-6">EU+</TabsTrigger>
                        <TabsTrigger value="Asia" className="text-xs h-6">Asia</TabsTrigger>
                    </TabsList>
                </Tabs>
            </CardHeader>
            <CardContent className="px-0 pb-0">
                <div className="space-y-6">
                    <div className="flex items-baseline justify-between">
                        <div>
                            <div className="text-5xl font-light text-white tracking-heading">
                                {currentStats?.latest?.capacity_mbpd != null ? currentStats.latest.capacity_mbpd.toFixed(2) : '—'}
                                <span className="text-xl text-muted-foreground ml-1">mbpd</span>
                            </div>
                            <div className={`flex items-center text-xs mt-1 ${currentStats?.isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {currentStats?.isPositive ? <TrendingUp className="h-3 w-3 mr-1" /> : <TrendingDown className="h-3 w-3 mr-1" />}
                                {currentStats?.change != null ? `${Math.abs(currentStats.change).toFixed(2)} mbpd vs prev` : '—'}
                            </div>
                            <span className="text-xs text-muted-foreground">{currentStats?.label}</span>
                        </div>
                        <div className="text-right">
                            <span className="text-xs uppercase text-muted-foreground block font-mono">Strategic Utilization</span>
                            <span className="text-2xl font-mono text-emerald-400">{regionUtilization.toFixed(1)}%</span>
                        </div>
                    </div>

                    <div className="w-full">
                        <MacroChartContainer height={CHART_HEIGHTS.standard}>
                            <AreaChart data={combinedData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="capGradient" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor={CHART_COLORS.expansion} stopOpacity={0.3} />
                                        <stop offset="95%" stopColor={CHART_COLORS.expansion} stopOpacity={0} />
                                    </linearGradient>
                                    <linearGradient id="utilGradient" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor={CHART_COLORS.west} stopOpacity={0.2} />
                                        <stop offset="95%" stopColor={CHART_COLORS.west} stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <Tooltip
                                    labelStyle={DEFAULT_TOOLTIP_LABEL_STYLE}
                                    itemStyle={DEFAULT_TOOLTIP_ITEM_STYLE}
                                    contentStyle={DEFAULT_TOOLTIP_STYLE}
                                    formatter={(value: number, name: string) => [
                                        name === 'utilization' ? `${value.toFixed(1)}%` : `${value.toFixed(2)} mbpd`,
                                        name === 'utilization' ? 'Utilization' : 'Capacity'
                                    ]}
                                    labelFormatter={(label) => `Year: ${label}`}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="capacity_mbpd"
                                    name="capacity"
                                    stroke={CHART_COLORS.expansion}
                                    strokeWidth={2}
                                    fill="url(#capGradient)"
                                    animationDuration={1000}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="utilization"
                                    name="utilization"
                                    stroke={CHART_COLORS.west}
                                    strokeWidth={1}
                                    strokeDasharray="5 5"
                                    fill="url(#utilGradient)"
                                    animationDuration={1000}
                                />
                            </AreaChart>
                        </MacroChartContainer>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
};
