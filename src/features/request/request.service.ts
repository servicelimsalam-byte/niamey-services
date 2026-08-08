import { supabase } from '@/infrastructure/supabase/client';
import type { ServiceRequest } from '@/infrastructure/supabase/types';

export type CreateRequestInput = {
  service_id: string;
  pickup_address: string;
  dropoff_address?: string | null;
  notes?: string | null;
  scheduled_at?: string | null;
};

export async function createRequest(input: CreateRequestInput): Promise<ServiceRequest> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');
  // Insertion en brouillon (seul état autorisé par RLS), puis soumission via RPC sécurisé
  const { data, error } = await supabase
    .from('service_requests')
    .insert({
      service_id: input.service_id,
      customer_id: user.id,
      status: 'draft',
      pickup_address: input.pickup_address,
      dropoff_address: input.dropoff_address ?? null,
      notes: input.notes ?? null,
      scheduled_at: input.scheduled_at ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  const { error: submitError } = await supabase.rpc('submit_request', {
    p_request_id: (data as ServiceRequest).id,
  });
  if (submitError) {
    // Nettoyage du brouillon si la soumission échoue (pas de ligne orpheline)
    await supabase.from('service_requests').delete().eq('id', (data as ServiceRequest).id);
    throw submitError;
  }
  return data as ServiceRequest;
}

export async function listMyRequests(): Promise<ServiceRequest[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('service_requests')
    .select('*, services(id, name, slug, base_price)')
    .eq('customer_id', user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as ServiceRequest[];
}

export async function getRequest(id: string): Promise<ServiceRequest | null> {
  const { data, error } = await supabase
    .from('service_requests')
    .select('*, services(id, name, slug, base_price)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as ServiceRequest) ?? null;
}

export async function cancelRequest(id: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_request', { p_request_id: id });
  if (error) throw error;
}
