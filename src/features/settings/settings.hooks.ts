import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getMySettings, upsertSettings } from './settings.service';

export const useMySettings = () =>
  useQuery({ queryKey: ['my-settings'], queryFn: getMySettings });

export const useUpdateSettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: upsertSettings,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-settings'] });
    },
  });
};
