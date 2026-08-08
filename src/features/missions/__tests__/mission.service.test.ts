import { supabase } from '@/infrastructure/supabase/client';
import { acceptOffer, cancelMission, createOffer, startMission } from '../mission.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('mission service RPCs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('acceptOffer returns the created mission id', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: 'mission-9', error: null });
    await expect(acceptOffer('offer-1')).resolves.toBe('mission-9');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('accept_offer', { p_offer_id: 'offer-1' });
  });

  test('acceptOffer returns null when the RPC returns nothing', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(acceptOffer('offer-1')).resolves.toBeNull();
  });

  test('acceptOffer throws on RPC error', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('ALREADY_ASSIGNED') });
    await expect(acceptOffer('offer-1')).rejects.toThrow('ALREADY_ASSIGNED');
  });

  test('cancelMission calls the cancel RPC with the mission id', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: 'mission-9', error: null });
    await cancelMission('mission-9');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('cancel_mission', { p_mission_id: 'mission-9' });
  });

  test('startMission calls the start RPC', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: 'mission-9', error: null });
    await startMission('mission-9');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('start_mission', { p_mission_id: 'mission-9' });
  });

  test('createOffer inserts with the provider as owner and the payload', async () => {
    mockSupabase.__setChain({ data: { id: 'offer-2' }, error: null });
    await createOffer({ request_id: 'req-1', price: 2500, message: 'Dispo' });
    expect(mockSupabase.from).toHaveBeenCalledWith('mission_offers');
    const builder = mockSupabase.from.mock.results[0]?.value as { insert: jest.Mock };
    const input = builder.insert.mock.calls[0]?.[0];
    expect(input).toMatchObject({
      request_id: 'req-1',
      provider_id: 'user-1',
      price: 2500,
      message: 'Dispo',
    });
  });

  test('createOffer requires an authenticated provider', async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    await expect(createOffer({ request_id: 'req-1' })).rejects.toThrow('AUTH_REQUIRED');
  });
});
