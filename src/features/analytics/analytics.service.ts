import { supabase } from '@/infrastructure/supabase/client';
import type { ProviderStats } from '@/infrastructure/supabase/types';

export async function getProviderStats(): Promise<ProviderStats> {
  const { data, error } = await supabase.rpc('provider_stats');
  if (error) throw error;
  const rows = (data ?? []) as ProviderStats[];
  return (
    rows[0] ?? {
      total_missions: 0,
      completed_missions: 0,
      cancelled_missions: 0,
      active_missions: 0,
      total_revenue: 0,
      rating: 0,
      completed_jobs: 0,
      response_rate: 0,
      last_7d_missions: 0,
    }
  );
}
