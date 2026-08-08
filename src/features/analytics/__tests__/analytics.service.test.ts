import { supabase } from '@/infrastructure/supabase/client';
import { getProviderStats } from '../analytics.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('analytics.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('getProviderStats retourne les stats du prestataire', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({
      data: [
        {
          total_missions: 12,
          completed_missions: 10,
          cancelled_missions: 1,
          active_missions: 1,
          total_revenue: 25000,
          rating: 4.6,
          completed_jobs: 10,
          response_rate: 83.3,
          last_7d_missions: 3,
        },
      ],
      error: null,
    });
    const stats = await getProviderStats();
    expect(stats.completed_missions).toBe(10);
    expect(stats.total_revenue).toBe(25000);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('provider_stats');
  });

  test('getProviderStats retourne des zéros quand aucune ligne', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: [], error: null });
    const stats = await getProviderStats();
    expect(stats.total_missions).toBe(0);
    expect(stats.completed_jobs).toBe(0);
  });

  test('getProviderStats propage les erreurs', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('RPC_FAILED') });
    await expect(getProviderStats()).rejects.toThrow('RPC_FAILED');
  });
});
