import { supabase } from '@/infrastructure/supabase/client';
import type { Address } from '@/infrastructure/supabase/types';

export async function listMyAddresses(): Promise<Address[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('addresses')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Address[];
}

export async function createAddress(input: {
  label: string;
  address_text: string;
  latitude?: number | null;
  longitude?: number | null;
}): Promise<Address> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');
  const { data, error } = await supabase
    .from('addresses')
    .insert({
      user_id: user.id,
      label: input.label,
      address_text: input.address_text,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data as Address;
}

export async function deleteAddress(id: string): Promise<void> {
  const { error } = await supabase.from('addresses').delete().eq('id', id);
  if (error) throw error;
}
