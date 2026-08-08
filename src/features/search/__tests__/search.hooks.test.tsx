import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useSearchCatalog } from '../search.hooks';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

import { supabase } from '@/infrastructure/supabase/client';

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('useSearchCatalog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('search() retourne les résultats directement (pas de stale closure)', async () => {
    mockSupabase.rpc.mockResolvedValue({
      data: [{ kind: 'service', id: 's-1', slug: 'livraison', title: 'Livraison', subtitle: 'Colis' }],
      error: null,
    });
    const { result } = renderHook(() => useSearchCatalog());
    let found: Awaited<ReturnType<typeof result.current.search>> = [];
    await act(async () => {
      found = await result.current.search('liv');
    });
    expect(found).toHaveLength(1);
    expect(found[0]?.title).toBe('Livraison');
    await waitFor(() => expect(result.current.results).toHaveLength(1));
  });

  test('search() vide réinitialise', async () => {
    const { result } = renderHook(() => useSearchCatalog());
    await act(async () => {
      await result.current.search('   ');
    });
    expect(result.current.results).toHaveLength(0);
    expect(result.current.searched).toBe(false);
  });
});
