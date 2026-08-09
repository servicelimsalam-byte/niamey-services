import { supabase } from '@/infrastructure/supabase/client';
import type { Profile, ProviderProfile } from '@/infrastructure/supabase/types';

export type MyProviderProfile = ProviderProfile & {
  profiles?: Pick<Profile, 'id' | 'full_name' | 'phone'> | null;
};

export async function getMyProviderProfile(): Promise<MyProviderProfile | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('provider_profiles')
    .select('*, profiles(id, full_name, phone)')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw error;
  return (data as MyProviderProfile | null) ?? null;
}

export async function applyProvider(input?: {
  vehicle_type?: string | null;
  service_radius_km?: number | null;
}): Promise<void> {
  const { error } = await supabase.rpc('apply_provider', {
    p_vehicle_type: input?.vehicle_type ?? null,
    p_service_radius_km: input?.service_radius_km ?? null,
  });
  if (error) throw error;
}

export async function setAvailability(available: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_availability', { p_available: available });
  if (error) throw error;
}

export async function updateProviderInfo(input: {
  vehicle_type?: string | null;
  service_radius_km?: number | null;
  bio?: string | null;
  location?: string | null;
  cover_url?: string | null;
}): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');
  const { error } = await supabase
    .from('provider_profiles')
    .update(input)
    .eq('id', user.id);
  if (error) throw error;
}
