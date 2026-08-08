import { supabase } from '@/infrastructure/supabase/client';
import type { MatchedProvider } from '@/infrastructure/supabase/types';

export async function matchProvidersForRequest(requestId: string): Promise<MatchedProvider[]> {
  const { data, error } = await supabase.rpc('match_providers', {
    p_request_id: requestId,
  });
  if (error) throw error;
  return (data ?? []) as MatchedProvider[];
}
