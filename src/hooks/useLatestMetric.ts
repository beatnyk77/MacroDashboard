import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { mapLatestMetric, type MetricData } from '@/lib/metricData';
export type { MetricData } from '@/lib/metricData';

/**
 * Resolve a metric id through public.metric_aliases. Ids renamed on the
 * warehouse keep working in old links, docs and client code, so a bookmarked
 * /metric/CN_CREDIT_GDP_PCT still lands on the series that replaced it.
 * Returns the input unchanged when it is not an alias.
 */
async function resolveMetricId(metricId: string): Promise<string> {
    try {
        const { data, error } = await supabase.rpc('resolve_metric_id', { p_id: metricId });
        if (error || typeof data !== 'string' || !data) return metricId;
        return data;
    } catch {
        return metricId;
    }
}

export function useLatestMetric(metricId: string) {
    return useQuery({
        queryKey: ['metric', metricId],
        enabled: !!metricId,
        queryFn: async (): Promise<MetricData | null> => {
            // 1. Fetch latest state from view, following an alias if the id was renamed
            let id = metricId;
            let { data: latest, error: latestError } = await supabase
                .from('vw_latest_metrics')
                .select('*')
                .eq('metric_id', id)
                .maybeSingle();

            if (!latestError && !latest) {
                const resolved = await resolveMetricId(metricId);
                if (resolved !== metricId) {
                    id = resolved;
                    ({ data: latest, error: latestError } = await supabase
                        .from('vw_latest_metrics')
                        .select('*')
                        .eq('metric_id', id)
                        .maybeSingle());
                }
            }

            if (latestError || !latest) {
                console.warn(`Metric ${metricId} not found in vw_latest_metrics`);
                return null;
            }

            // 2. Fetch history for the sparkline
            const { data: history } = await supabase
                .from('metric_observations')
                .select('as_of_date, value')
                .eq('metric_id', id)
                .order('as_of_date', { ascending: false })
                .limit(300);

            return mapLatestMetric(latest as Record<string, unknown>, history || []);
        },
        staleTime: 1000 * 60 * 5, // 5 min
        refetchOnWindowFocus: true, // Refetch when user returns to tab
        refetchOnMount: true, // Refetch on component mount
    });
}
