import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createTicket, listMyTickets } from './support.service';

export const useMyTickets = () =>
  useQuery({ queryKey: ['my-tickets'], queryFn: listMyTickets });

export const useCreateTicket = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createTicket,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-tickets'] }),
  });
};
