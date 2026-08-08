import { supabase } from '@/infrastructure/supabase/client';
import type { AppSettings, FeatureFlag, LegalPage, ThemeSettings } from '@/infrastructure/supabase/types';

export async function getAppSettings(): Promise<AppSettings | null> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('*')
    .eq('id', true)
    .maybeSingle();
  if (error) throw error;
  return (data as AppSettings | null) ?? null;
}

export async function getThemeSettings(): Promise<ThemeSettings | null> {
  const { data, error } = await supabase
    .from('theme_settings')
    .select('*')
    .eq('id', true)
    .maybeSingle();
  if (error) throw error;
  return (data as ThemeSettings | null) ?? null;
}

export async function getFeatureFlags(): Promise<FeatureFlag[]> {
  const { data, error } = await supabase.from('feature_flags').select('*').order('key');
  if (error) throw error;
  return (data ?? []) as FeatureFlag[];
}

export async function getPublishedPages(): Promise<LegalPage[]> {
  const { data, error } = await supabase
    .from('legal_pages')
    .select('*')
    .eq('status', 'published')
    .order('sort_order');
  if (error) throw error;
  return (data ?? []) as LegalPage[];
}

// --- Écriture admin (via RPC auditées) ---

export async function adminUpdateAppSettings(input: {
  app_name?: string | null;
  short_name?: string | null;
  slogan?: string | null;
  description?: string | null;
  support_phone?: string | null;
  support_email?: string | null;
  logo_url?: string | null;
  contact_whatsapp?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc('admin_update_app_settings', {
    p_app_name: input.app_name ?? null,
    p_short_name: input.short_name ?? null,
    p_slogan: input.slogan ?? null,
    p_description: input.description ?? null,
    p_support_phone: input.support_phone ?? null,
    p_support_email: input.support_email ?? null,
    p_logo_url: input.logo_url ?? null,
    p_contact_whatsapp: input.contact_whatsapp ?? null,
  });
  if (error) throw error;
}

export async function adminUpdateThemeSettings(input: {
  mode?: string | null;
  primary_color?: string | null;
  secondary_color?: string | null;
  accent_color?: string | null;
  success_color?: string | null;
  danger_color?: string | null;
  gradient_start?: string | null;
  gradient_end?: string | null;
  dark_primary?: string | null;
  dark_accent?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc('admin_update_theme_settings', {
    p_mode: input.mode ?? null,
    p_primary_color: input.primary_color ?? null,
    p_secondary_color: input.secondary_color ?? null,
    p_accent_color: input.accent_color ?? null,
    p_success_color: input.success_color ?? null,
    p_danger_color: input.danger_color ?? null,
    p_gradient_start: input.gradient_start ?? null,
    p_gradient_end: input.gradient_end ?? null,
    p_dark_primary: input.dark_primary ?? null,
    p_dark_accent: input.dark_accent ?? null,
  });
  if (error) throw error;
}

export async function adminSetFeatureFlag(
  key: string,
  enabled: boolean,
  description?: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_feature_flag', {
    p_key: key,
    p_enabled: enabled,
    p_description: description ?? null,
  });
  if (error) throw error;
}

export async function adminUpsertLegalPage(input: {
  page_id?: string | null;
  slug: string;
  title: string;
  content?: string | null;
  status?: 'draft' | 'published';
  sort_order?: number;
}): Promise<string | null> {
  const { data, error } = await supabase.rpc('admin_upsert_legal_page', {
    p_page_id: input.page_id ?? null,
    p_slug: input.slug,
    p_title: input.title,
    p_content: input.content ?? null,
    p_status: input.status ?? 'draft',
    p_sort_order: input.sort_order ?? 0,
  });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function adminDeleteLegalPage(pageId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_legal_page', { p_page_id: pageId });
  if (error) throw error;
}
