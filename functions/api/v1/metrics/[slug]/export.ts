import { Handler, resolveMetricId } from '../../_lib/core';

interface Env {
    VITE_SUPABASE_URL?: string;
    SUPABASE_URL?: string;
    VITE_SUPABASE_ANON_KEY?: string;
    SUPABASE_ANON_KEY?: string;
}

export const onRequest: Handler<Env> = async (context) => {
    const { request, env, params } = context;
    const url = new URL(request.url);
    const slug = params.slug as string;
    
    let format = url.searchParams.get('format') || 'json';
    format = format.toLowerCase();

    if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
        return new Response(JSON.stringify({ error: 'Valid alphanumeric metric slug is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL || 'https://debdriyzfcwvgrhzzzre.supabase.co';
    const supabaseKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlYmRyaXl6ZmN3dmdyaHp6enJlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk0NDczOTAsImV4cCI6MjA4NTAyMzM5MH0.jhSYCXDWIScrRgVqt947i_ggAotYn_NN2qxFXQOhplc';

    // The URL slug is the documented id (e.g. `india_rbi_rate`); the warehouse
    // stores live ids (`IN_REPO_RATE`). Without this mapping the documented
    // export URLs answered 200 with an empty array.
    const metricId = resolveMetricId(slug);

    try {
        const response = await fetch(`${supabaseUrl}/rest/v1/metric_observations?metric_id=eq.${encodeURIComponent(metricId)}&select=as_of_date,value&order=as_of_date.desc`, {
            headers: {
                'apikey': supabaseKey,
                'Authorization': `Bearer ${supabaseKey}`
            }
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch from Supabase: ${response.statusText}`);
        }

        const data = await response.json() as Array<{ as_of_date: string; value: number }>;

        if (format === 'csv') {
            const lines = ['as_of_date,value'];
            for (const row of data) {
                lines.push(`${row.as_of_date},${row.value}`);
            }
            return new Response(lines.join('\n'), {
                headers: {
                    'Content-Type': 'text/csv; charset=utf-8',
                    'Content-Disposition': `attachment; filename="${slug}.csv"`,
                    'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        return new Response(JSON.stringify(data), {
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
                'Access-Control-Allow-Origin': '*'
            }
        });
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return new Response(JSON.stringify({ error: 'Internal Server Error', message: msg }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
};
