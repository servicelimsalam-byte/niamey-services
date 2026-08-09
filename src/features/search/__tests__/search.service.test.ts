import { supabase } from '@/infrastructure/supabase/client';
import { searchCatalog, searchPlatform } from '../search.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('search service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('searchPlatform appelle la RPC avec la requête et mappe les résultats', async () => {
    const rows = [
      { kind: 'provider', id: 'u-1', title: 'Aminou', subtitle: 'Niamey' },
      { kind: 'service', id: 's-1', title: 'Plomberie', subtitle: 'Dépannage' },
    ];
    mockSupabase.rpc.mockResolvedValueOnce({ data: rows, error: null });
    const results = await searchPlatform('plom');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('search_platform', { p_query: 'plom', p_limit: 20 });
    expect(results).toEqual(rows);
  });

  test('searchPlatform passe une limite personnalisée', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: [], error: null });
    await searchPlatform('coif', 5);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('search_platform', { p_query: 'coif', p_limit: 5 });
  });

  test('searchPlatform lève en cas d’erreur RPC', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('SEARCH_FAIL') });
    await expect(searchPlatform('x')).rejects.toThrow('SEARCH_FAIL');
  });

  test('searchCatalog (legacy) reste fonctionnel', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: [{ kind: 'service', id: 's-9' }], error: null });
    const results = await searchCatalog('livraison');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('search_catalog', { p_query: 'livraison', p_limit: 20 });
    expect(results).toEqual([{ kind: 'service', id: 's-9' }]);
  });
});
