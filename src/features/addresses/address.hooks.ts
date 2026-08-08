import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createAddress, deleteAddress, listMyAddresses } from './address.service';

export const useAddresses = () =>
  useQuery({ queryKey: ['my-addresses'], queryFn: listMyAddresses });

export const useCreateAddress = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createAddress,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-addresses'] }),
  });
};

export const useDeleteAddress = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteAddress,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-addresses'] }),
  });
};
