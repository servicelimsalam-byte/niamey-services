import { useRequestStore } from '../request.store';

describe('request store', () => {
  beforeEach(() => {
    useRequestStore.getState().reset();
  });

  test('starts with an empty draft', () => {
    const { draft } = useRequestStore.getState();
    expect(draft.serviceId).toBeNull();
    expect(draft.serviceName).toBeNull();
    expect(draft.pickup).toBe('');
    expect(draft.paymentMethod).toBeNull();
  });

  test('set merges partial updates', () => {
    useRequestStore.getState().set({ serviceId: 's1', serviceName: 'Course en ville' });
    useRequestStore.getState().set({ pickup: 'Rond-point' });
    const { draft } = useRequestStore.getState();
    expect(draft).toMatchObject({ serviceId: 's1', serviceName: 'Course en ville', pickup: 'Rond-point' });
  });

  test('reset restores initial state', () => {
    useRequestStore.getState().set({ serviceId: 's1', notes: 'fragile' });
    useRequestStore.getState().reset();
    const { draft } = useRequestStore.getState();
    expect(draft.serviceId).toBeNull();
    expect(draft.notes).toBe('');
  });
});
