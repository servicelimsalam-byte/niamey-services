import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  applyProvider,
  getMyProviderProfile,
  setAvailability,
  updateProviderInfo,
} from './provider.service';

export const useProviderProfile = () =>
  useQuery({ queryKey: ['my-provider-profile'], queryFn: getMyProviderProfile });

export const useApplyProvider = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: applyProvider,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-provider-profile'] });
      qc.invalidateQueries({ queryKey: ['profile'] });
    },
  });
};

export const useSetAvailability = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: setAvailability,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-provider-profile'] }),
  });
};

export const useUpdateProviderInfo = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateProviderInfo,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-provider-profile'] }),
  });
};
