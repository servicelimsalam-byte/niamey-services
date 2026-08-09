import { supabase } from '@/infrastructure/supabase/client';
import type {
  FavoriteProvider,
  ProviderPost,
  PublicProviderProfile,
  PublicProviderReview,
  TopProvider,
} from '@/infrastructure/supabase/types';

/**
 * Vitrines publiques — toutes les lectures inter-utilisateurs passent par des
 * RPC SECURITY DEFINER : les tables `profiles`/`provider_profiles` ont une RLS
 * « self ou admin » (durcissement antérieur) qui interdit la lecture directe.
 */

export async function getPublicProvider(id: string): Promise<PublicProviderProfile> {
  const { data, error } = await supabase.rpc('provider_public_profile', {
    p_provider_id: id,
  });
  if (error) throw error;
  return data as PublicProviderProfile;
}

export async function listProviderPosts(providerId: string): Promise<ProviderPost[]> {
  const { data, error } = await supabase.rpc('list_provider_posts', {
    p_provider_id: providerId,
    p_limit: 24,
  });
  if (error) throw error;
  return (data ?? []) as ProviderPost[];
}

export async function listProviderReviews(providerId: string): Promise<PublicProviderReview[]> {
  const { data, error } = await supabase.rpc('provider_public_reviews', {
    p_provider_id: providerId,
    p_limit: 10,
  });
  if (error) throw error;
  return (data ?? []) as PublicProviderReview[];
}

export async function listTopProviders(): Promise<TopProvider[]> {
  const { data, error } = await supabase.rpc('top_providers', { p_limit: 6 });
  if (error) throw error;
  return (data ?? []) as TopProvider[];
}

export async function listMyFavorites(): Promise<FavoriteProvider[]> {
  const { data, error } = await supabase.rpc('list_my_favorites');
  if (error) throw error;
  return (data ?? []) as FavoriteProvider[];
}

/** Retourne le nouvel état du favori (true = ajouté). */
export async function toggleProviderFavorite(providerId: string): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');

  const { data: existing } = await supabase
    .from('provider_favorites')
    .select('provider_id')
    .eq('user_id', user.id)
    .eq('provider_id', providerId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('provider_favorites')
      .delete()
      .eq('user_id', user.id)
      .eq('provider_id', providerId);
    if (error) throw error;
    return false;
  }

  const { error } = await supabase
    .from('provider_favorites')
    .insert({ user_id: user.id, provider_id: providerId });
  if (error) throw error;
  return true;
}
