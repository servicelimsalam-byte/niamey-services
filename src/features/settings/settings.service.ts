import { supabase } from '@/infrastructure/supabase/client';
import type { UserSettings } from '@/infrastructure/supabase/types';

export const DEFAULT_SETTINGS: UserSettings = {
  user_id: '',
  locale: 'fr',
  notifications_enabled: true,
  push_enabled: true,
  email_notifications: true,
  theme_mode: 'system',
  updated_at: '',
};

export async function getMySettings(): Promise<UserSettings | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return (data as UserSettings | null) ?? null;
}

export async function upsertSettings(input: {
  locale?: string;
  notifications_enabled?: boolean;
  push_enabled?: boolean;
  email_notifications?: boolean;
  theme_mode?: 'light' | 'dark' | 'system';
}): Promise<void> {
  const { error } = await supabase.rpc('upsert_user_settings', {
    p_locale: input.locale ?? 'fr',
    p_notifications_enabled: input.notifications_enabled ?? true,
    p_push_enabled: input.push_enabled ?? true,
    p_email_notifications: input.email_notifications ?? true,
    p_theme_mode: input.theme_mode ?? 'system',
  });
  if (error) throw error;
}
