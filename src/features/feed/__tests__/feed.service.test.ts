import { supabase } from '@/infrastructure/supabase/client';
import {
  createPost,
  deletePost,
  listFeed,
  postMediaUrl,
  togglePostLike,
} from '../feed.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('feed service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('listFeed appelle la RPC paginée et mappe les résultats', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: [{ id: 'p-1', like_count: 3 }], error: null });
    const posts = await listFeed(2);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('list_feed', { p_page: 2, p_page_size: 10 });
    expect(posts).toEqual([{ id: 'p-1', like_count: 3 }]);
  });

  test('listFeed lève en cas d’erreur RPC', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('RPC_FAIL') });
    await expect(listFeed(1)).rejects.toThrow('RPC_FAIL');
  });

  test('createPost insère avec l’auteur authentifié et le payload nettoyé', async () => {
    mockSupabase.__setChain({ data: null, error: null });
    await createPost({ kind: 'work', title: '  Salon rénové  ', body: '  Avant/après complet  ', serviceId: 's-1', location: '  Niamey V  ' });
    expect(mockSupabase.from).toHaveBeenCalledWith('posts');
    const builder = mockSupabase.from.mock.results[0]?.value as { insert: jest.Mock };
    expect(builder.insert.mock.calls[0]?.[0]).toMatchObject({
      author_id: 'user-1',
      kind: 'work',
      title: 'Salon rénové',
      body: 'Avant/après complet',
      service_id: 's-1',
      location: 'Niamey V',
      status: 'published',
    });
  });

  test('createPost exige une authentification', async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    await expect(createPost({ kind: 'post', body: 'Bonjour' })).rejects.toThrow('AUTH_REQUIRED');
  });

  test('togglePostLike appelle la RPC et retourne le nouvel état', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: true, error: null });
    await expect(togglePostLike('p-1')).resolves.toBe(true);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('toggle_post_like', { p_post_id: 'p-1' });
  });

  test('deletePost supprime par id', async () => {
    mockSupabase.__setChain({ data: null, error: null });
    await deletePost('p-1');
    expect(mockSupabase.from).toHaveBeenCalledWith('posts');
    const builder = mockSupabase.from.mock.results[0]?.value as { delete: jest.Mock };
    expect(builder.delete).toHaveBeenCalled();
  });

  test('postMediaUrl construit une URL publique du bucket post-media', () => {
    expect(postMediaUrl('user-1/x.jpg')).toBe('https://cdn.supabase.co/post-media/user-1/x.jpg');
    expect(mockSupabase.storage.from).toHaveBeenCalledWith('post-media');
  });
});
