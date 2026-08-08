import { supabase } from '@/infrastructure/supabase/client';
import { createDispute, listMyDisputes } from '../dispute.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('dispute.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('createDispute appelle la RPC et retourne l’id', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: 'd-1', error: null });
    const id = await createDispute({ requestId: 'r-1', reason: 'Objet endommagé', details: 'Le colis est arrivé abîmé.' });
    expect(id).toBe('d-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('create_dispute', {
      p_request_id: 'r-1',
      p_reason: 'Objet endommagé',
      p_details: 'Le colis est arrivé abîmé.',
    });
  });

  test('createDispute propage les erreurs', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('DISPUTE_ALREADY_OPEN') });
    await expect(createDispute({ requestId: 'r-1', reason: 'Objet endommagé' })).rejects.toThrow('DISPUTE_ALREADY_OPEN');
  });

  test('listMyDisputes interroge la table des litiges', async () => {
    mockSupabase.__setChain({ data: [{ id: 'd-1', request_id: 'r-1', raised_by: 'user-1', reason: 'Test', status: 'open' }], error: null });
    const disputes = await listMyDisputes();
    expect(disputes).toHaveLength(1);
    expect(mockSupabase.from).toHaveBeenCalledWith('disputes');
  });
});
