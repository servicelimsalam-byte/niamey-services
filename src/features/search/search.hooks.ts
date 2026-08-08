import { useState } from 'react';
import type { SearchResult } from '@/infrastructure/supabase/types';
import { searchCatalog } from './search.service';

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
