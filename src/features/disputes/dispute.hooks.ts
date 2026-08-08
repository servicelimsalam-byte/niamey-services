import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createDispute, listMyDisputes } from './dispute.service';

export const useMyDisputes = () =>
  useQuery({ queryKey: ['my-disputes'], queryFn: listMyDisputes });

export const useCreateDispute = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createDispute,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-disputes'] });
    },
  });
};
