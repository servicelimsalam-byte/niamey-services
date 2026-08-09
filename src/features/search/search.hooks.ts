import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PlatformSearchResult, SearchResult } from '@/infrastructure/supabase/types';
import { searchCatalog, searchPlatform } from './search.service';

export const useSearchCatalog = () => {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  // Retourne les résultats : l'appelant ne lit pas `results` juste après l'await
  // (fermeture périmée) mais le retour de search().
  const search = async (query: string): Promise<SearchResult[]> => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setSearched(false);
      return [];
    }
    setLoading(true);
    try {
      const found = await searchCatalog(q);
      setResults(found);
      setSearched(true);
      return found;
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setResults([]);
    setSearched(false);
  };

  return { search, results, loading, searched, reset };
};

/**
 * Recherche plateforme avec debounce (300 ms) et annulation implicite des
 * requêtes périmées (React Query). Active à partir de 2 caractères.
 */
export function usePlatformSearch(debounceMs = 300) {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), debounceMs);
    return () => clearTimeout(t);
  }, [query, debounceMs]);

  const q = useQuery<PlatformSearchResult[]>({
    queryKey: ['platform-search', debounced],
    queryFn: () => searchPlatform(debounced),
    enabled: debounced.trim().length >= 2,
  });

  return {
    query,
    setQuery,
    searched: debounced.trim().length >= 2,
    results: q.data ?? [],
    isLoading: q.isLoading || q.isFetching,
    isError: q.isError,
    error: q.error,
    refetch: q.refetch,
  };
}
