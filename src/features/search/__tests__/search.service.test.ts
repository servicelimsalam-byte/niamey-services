import { supabase } from '@/infrastructure/supabase/client';
import { searchCatalog } from '../search.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('search.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('searchCatalog appelle la RPC et retourne les résultats avec slug', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({
      data: [
        { kind: 'service', id: 's-1', slug: 'livraison-express', title: 'Livraison express', subtitle: 'Colis' },
        { kind: 'category', id: 'c-1', slug: 'transport', title: 'Transport', subtitle: '' },
      ],
      error: null,
    });
    const results = await searchCatalog('livraison');
    expect(results).toHaveLength(2);
    expect(results[0]?.slug).toBe('livraison-express');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('search_catalog', { p_query: 'livraison', p_limit: 20 });
  });

  test('searchCatalog propage les erreurs', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('RPC_FAILED') });
    await expect(searchCatalog('x')).rejects.toThrow('RPC_FAILED');
  });
});
