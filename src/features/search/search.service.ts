import { supabase } from '@/infrastructure/supabase/client';
import type { PlatformSearchResult, SearchResult } from '@/infrastructure/supabase/types';

export async function searchCatalog(query: string, limit = 20): Promise<SearchResult[]> {
  const { data, error } = await supabase.rpc('search_catalog', {
    p_query: query,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []) as SearchResult[];
}

/**
 * Recherche plateforme : prestataires + services + publications
 * (RPC `search_platform`, SECURITY DEFINER — respecte le cloisonnement RLS).
 */
export async function searchPlatform(query: string, limit = 20): Promise<PlatformSearchResult[]> {
  const { data, error } = await supabase.rpc('search_platform', {
    p_query: query,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []) as PlatformSearchResult[];
}
