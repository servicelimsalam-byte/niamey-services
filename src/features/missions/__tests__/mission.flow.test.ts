import { supabase } from '@/infrastructure/supabase/client';
import { createRequest } from '@/features/request/request.service';
import { acceptOffer, completeMission, startMission } from '../mission.service';

jest.mock('@/infrastructure/supabase/client', () => {
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

const REQUEST_ROW = {
  id: 'req-1',
  customer_id: 'user-1',
  service_id: 's1',
  status: 'draft',
  pickup_address: 'Rond-point',
  created_at: '2026-08-08T08:00:00Z',
  updated_at: '2026-08-08T08:00:00Z',
};

describe('parcours critique : demande → offre → mission → complétion', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('chaîne complète : création, soumission, acceptation d’offre, démarrage, complétion', async () => {
    // 1. Création de la demande : insertion brouillon puis RPC de soumission
    mockSupabase.__setChain({ data: REQUEST_ROW, error: null });
    mockSupabase.rpc.mockResolvedValueOnce({ data: 'req-1', error: null });

    const request = await createRequest({ service_id: 's1', pickup_address: 'Rond-point' });
    expect(request.id).toBe('req-1');
    expect(mockSupabase.from).toHaveBeenCalledWith('service_requests');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('submit_request', { p_request_id: 'req-1' });

    // 2. Le client accepte une offre → la mission est créée côté serveur
    mockSupabase.rpc.mockResolvedValueOnce({ data: 'mission-1', error: null });
    const missionId = await acceptOffer('offer-1');
    expect(missionId).toBe('mission-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('accept_offer', { p_offer_id: 'offer-1' });

    // 3. Le prestataire démarre puis termine la mission
    mockSupabase.rpc.mockResolvedValue({ data: 'mission-1', error: null });
    await startMission('mission-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('start_mission', { p_mission_id: 'mission-1' });
    await completeMission('mission-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('complete_mission', { p_mission_id: 'mission-1' });
  });

  test('échec de la soumission → le brouillon est supprimé et l’erreur propagée', async () => {
    mockSupabase.__setChain({ data: REQUEST_ROW, error: null });
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('PICKUP_REQUIRED') });

    await expect(createRequest({ service_id: 's1', pickup_address: '' })).rejects.toThrow(
      'PICKUP_REQUIRED',
    );

    // from() a été appelé pour l'insertion (0) puis pour le nettoyage du brouillon (1)
    expect(mockSupabase.from).toHaveBeenCalledTimes(2);
    const cleanupBuilder = mockSupabase.from.mock.results[1]?.value as { eq: jest.Mock };
    expect(cleanupBuilder.eq).toHaveBeenCalledWith('id', 'req-1');
  });

  test('idempotence : une offre déjà acceptée est rejetée côté serveur', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('ALREADY_ASSIGNED') });
    await expect(acceptOffer('offer-1')).rejects.toThrow('ALREADY_ASSIGNED');
  });
});
