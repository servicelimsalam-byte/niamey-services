import { supabase } from '@/infrastructure/supabase/client';
import { matchProvidersForRequest } from '../matching.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('matching.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('matchProvidersForRequest appelle la RPC et retourne les prestataires', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({
      data: [
        { provider_id: 'p-1', full_name: 'Moussa', phone: '+22790123456', rating: 4.8, completed_jobs: 42, vehicle_type: 'Moto', service_radius_km: 15 },
      ],
      error: null,
    });
    const providers = await matchProvidersForRequest('r-1');
    expect(providers).toHaveLength(1);
    expect(providers[0]?.full_name).toBe('Moussa');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('match_providers', { p_request_id: 'r-1' });
  });

  test('matchProvidersForRequest propage les erreurs', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('DENIED') });
    await expect(matchProvidersForRequest('r-1')).rejects.toThrow('DENIED');
  });
});
