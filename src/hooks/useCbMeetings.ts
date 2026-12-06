import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { CbMeeting } from '@/lib/cbWatch';

/** All scheduled central bank decision dates from today forward (table cb_meetings, public read). */
export function useCbMeetings() {
    return useQuery({
        queryKey: ['cb_meetings'],
        queryFn: async (): Promise<CbMeeting[]> => {
            const today = new Date().toISOString().slice(0, 10);
            // cb_meetings is new and not in the generated DB types yet.
            const untyped = supabase as unknown as { from: (t: string) => any };
            const { data, error } = await untyped
                .from('cb_meetings')
                .select('bank_code,event_kind,meeting_start,decision_date,has_projections,date_basis,status,source_name,source_url,verified_at')
                .eq('status', 'scheduled')
                .gte('decision_date', today)
                .order('decision_date', { ascending: true });
            if (error) throw error;
            return (data ?? []) as CbMeeting[];
        },
        staleTime: 1000 * 60 * 30,
    });
}
