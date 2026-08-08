import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteSlot, listMySlots, upsertSlot } from './scheduling.service';

export const useMySlots = () =>
  useQuery({ queryKey: ['my-slots'], queryFn: listMySlots });

export const useUpsertSlot = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: upsertSlot,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-slots'] });
    },
  });
};

export const useDeleteSlot = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteSlot,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-slots'] });
    },
  });
};
