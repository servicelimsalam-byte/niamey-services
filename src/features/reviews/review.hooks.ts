import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createReview, listMyReviews } from './review.service';

export const useMyReviews = () =>
  useQuery({ queryKey: ['my-reviews'], queryFn: listMyReviews });

export const useCreateReview = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createReview,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-reviews'] });
      qc.invalidateQueries({ queryKey: ['mission'] });
    },
  });
};
