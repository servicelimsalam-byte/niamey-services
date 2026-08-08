import { supabase } from '@/infrastructure/supabase/client';
import type { Message, Mission, MissionOffer, ServiceRequest } from '@/infrastructure/supabase/types';

// --- Demandes ouvertes visibles par les prestataires ---
export async function listOpenRequests(): Promise<ServiceRequest[]> {
  const { data, error } = await supabase
    .from('service_requests')
    .select('*, services(id, name, slug, base_price)')
    .eq('status', 'submitted')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as ServiceRequest[];
}

// --- Offres ---
export async function listMyOffers(): Promise<MissionOffer[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('mission_offers')
    .select('*, service_requests(*, services(id, name, slug, base_price))')
    .eq('provider_id', user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as MissionOffer[];
}

export async function listOffersForRequest(requestId: string): Promise<MissionOffer[]> {
  const { data, error } = await supabase
    .from('mission_offers')
    .select('*, provider_profiles(id, rating, status, vehicle_type)')
    .eq('request_id', requestId)
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as MissionOffer[];
}

export async function createOffer(input: {
  request_id: string;
  price?: number | null;
  message?: string | null;
}): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');
  const { error } = await supabase.from('mission_offers').insert({
    request_id: input.request_id,
    provider_id: user.id,
    price: input.price ?? null,
    message: input.message ?? null,
  });
  if (error) throw error;
}

export async function withdrawOffer(id: string): Promise<void> {
  const { error } = await supabase.from('mission_offers').update({ status: 'withdrawn' }).eq('id', id);
  if (error) throw error;
}

// --- Missions ---
export async function listMyMissions(): Promise<Mission[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('missions')
    .select(
      '*, service_requests(*, services(id, name, slug, base_price)), provider_profiles(id, rating, status, vehicle_type, profiles(id, full_name, phone))',
    )
    .or(`provider_id.eq.${user.id},service_requests.customer_id.eq.${user.id}`)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Mission[];
}

export async function getMission(id: string): Promise<Mission | null> {
  const { data, error } = await supabase
    .from('missions')
    .select(
      '*, service_requests(*, services(id, name, slug, base_price)), provider_profiles(id, rating, status, vehicle_type, profiles(id, full_name, phone))',
    )
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as Mission) ?? null;
}

export async function startMission(id: string): Promise<void> {
  const { error } = await supabase.rpc('start_mission', { p_mission_id: id });
  if (error) throw error;
}

export async function completeMission(id: string): Promise<void> {
  const { error } = await supabase.rpc('complete_mission', { p_mission_id: id });
  if (error) throw error;
}

export async function acceptOffer(id: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('accept_offer', { p_offer_id: id });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function cancelMission(id: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_mission', { p_mission_id: id });
  if (error) throw error;
}

// --- Messages ---
export async function listMessages(missionId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('mission_id', missionId)
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as Message[];
}

export async function sendMessage(missionId: string, body: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');
  const { error } = await supabase.from('messages').insert({
    mission_id: missionId,
    sender_id: user.id,
    body,
  });
  if (error) throw error;
}

export function subscribeMission(
  missionId: string,
  onUpdate: () => void,
  onMessage: (payload: { new: Message }) => void,
) {
  const channel = supabase
    .channel(`mission-${missionId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'missions', filter: `id=eq.${missionId}` },
      onUpdate,
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `mission_id=eq.${missionId}` },
      onMessage,
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
