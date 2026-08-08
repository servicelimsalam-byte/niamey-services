import { supabase } from '@/infrastructure/supabase/client';
import type { SearchResult } from '@/infrastructure/supabase/types';

export async function searchCatalog(query: string, limit = 20): Promise<SearchResult[]> {
  const { data, error } = await supabase.rpc('search_catalog', {
    p_query: query,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []) as SearchResult[];
}
