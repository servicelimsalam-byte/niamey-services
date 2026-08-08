import { supabase } from '@/infrastructure/supabase/client';
import type { Dispute } from '@/infrastructure/supabase/types';

export async function createDispute(input: {
  requestId: string;
  reason: string;
  details?: string | null;
}): Promise<string | null> {
  const { data, error } = await supabase.rpc('create_dispute', {
    p_request_id: input.requestId,
    p_reason: input.reason,
    p_details: input.details ?? null,
  });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function listMyDisputes(): Promise<Dispute[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('disputes')
    .select('*, service_requests(id, pickup_address, services(id, name))')
    .or(`raised_by.eq.${user.id}`)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Dispute[];
}
