import { supabase } from '@/infrastructure/supabase/client';
import {
  getPublicProvider,
  listProviderPosts,
  listProviderReviews,
  toggleProviderFavorite,
} from '../provider.public.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('provider public service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('getPublicProvider appelle la RPC de vitrine', async () => {
    const data = { id: 'u-1', full_name: 'Aminou', provider: { verified: true } };
    mockSupabase.rpc.mockResolvedValueOnce({ data, error: null });
    await expect(getPublicProvider('u-1')).resolves.toEqual(data);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('provider_public_profile', {
      p_provider_id: 'u-1',
    });
  });

  test('listProviderPosts appelle la RPC portfolio', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: [{ id: 'p-1' }], error: null });
    const posts = await listProviderPosts('u-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('list_provider_posts', {
      p_provider_id: 'u-1',
      p_limit: 24,
    });
    expect(posts).toEqual([{ id: 'p-1' }]);
  });

  test('listProviderReviews appelle la RPC avis', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: [], error: null });
    await listProviderReviews('u-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('provider_public_reviews', {
      p_provider_id: 'u-1',
      p_limit: 10,
    });
  });

  test('toggleProviderFavorite insère quand le favori n’existe pas (retourne true)', async () => {
    mockSupabase.__setChain({ data: null, error: null });
    await expect(toggleProviderFavorite('u-1')).resolves.toBe(true);
    expect(mockSupabase.from).toHaveBeenCalledWith('provider_favorites');
  });

  test('toggleProviderFavorite supprime quand le favori existe (retourne false)', async () => {
    mockSupabase.__setChain({ data: { provider_id: 'u-1' }, error: null });
    await expect(toggleProviderFavorite('u-1')).resolves.toBe(false);
    expect(mockSupabase.from).toHaveBeenCalledWith('provider_favorites');
  });

  test('toggleProviderFavorite exige une authentification', async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    await expect(toggleProviderFavorite('u-1')).rejects.toThrow('AUTH_REQUIRED');
  });
});
