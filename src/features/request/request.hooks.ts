import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cancelRequest, createRequest, getRequest, listMyRequests } from './request.service';

export const useRequests = () =>
  useQuery({ queryKey: ['my-requests'], queryFn: listMyRequests });

export const useRequest = (id: string) =>
  useQuery({
    queryKey: ['request', id],
    queryFn: () => getRequest(id),
    enabled: Boolean(id),
  });

export const useCreateRequest = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createRequest,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-requests'] });
    },
  });
};

export const useCancelRequest = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: cancelRequest,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-requests'] });
    },
  });
};
