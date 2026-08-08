import { create } from 'zustand';

export type DraftRequest = {
  serviceId: string | null;
  serviceName: string | null;
  pickup: string;
  dropoff: string;
  notes: string;
  scheduledAt: string | null;
  amount: number;
  paymentMethod: 'airtel_money' | 'moov_money' | 'cash' | null;
};

const initial: DraftRequest = {
  serviceId: null,
  serviceName: null,
  pickup: '',
  dropoff: '',
  notes: '',
  scheduledAt: null,
  amount: 0,
  paymentMethod: null,
};

export const useRequestStore = create<{
  draft: DraftRequest;
  set: (p: Partial<DraftRequest>) => void;
  reset: () => void;
}>((set) => ({
  draft: initial,
  set: (p) => set((s) => ({ draft: { ...s.draft, ...p } })),
  reset: () => set({ draft: initial }),
}));
