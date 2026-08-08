import { supabase } from '@/infrastructure/supabase/client';
import type { ProviderSlot } from '@/infrastructure/supabase/types';

export const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

export async function listMySlots(): Promise<ProviderSlot[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('provider_slots')
    .select('*')
    .eq('provider_id', user.id)
    .order('day_of_week')
    .order('start_minute');
  if (error) throw error;
  return (data ?? []) as ProviderSlot[];
}

export async function upsertSlot(input: {
  slotId?: string | null;
  day: number;
  startMinute: number;
  endMinute: number;
  active?: boolean;
}): Promise<string | null> {
  const { data, error } = await supabase.rpc('upsert_provider_slot', {
    p_slot_id: input.slotId ?? null,
    p_day: input.day,
    p_start_minute: input.startMinute,
    p_end_minute: input.endMinute,
    p_active: input.active ?? true,
  });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function deleteSlot(slotId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_provider_slot', { p_slot_id: slotId });
  if (error) throw error;
}

// --- Helpers ---

export function minuteToLabel(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
}

export function slotLabel(slot: Pick<ProviderSlot, 'day_of_week' | 'start_minute' | 'end_minute'>): string {
  const day = DAYS[slot.day_of_week] ?? '—';
  return `${day} · ${minuteToLabel(slot.start_minute)} → ${minuteToLabel(slot.end_minute)}`;
}

export function timeToMinute(hour: number, minute = 0): number {
  return Math.max(0, Math.min(1439, hour * 60 + minute));
}

export function parseMinuteInput(text: string): number | null {
  const m = /^(\d{1,2})[:h](\d{2})$/.exec(text.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23 || minute > 59) return null;
  return timeToMinute(hour, minute);
}
