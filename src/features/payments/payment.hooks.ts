import { useQuery } from '@tanstack/react-query';
import { listMyPayments } from './payment.service';

export const useMyPayments = () =>
  useQuery({ queryKey: ['my-payments'], queryFn: listMyPayments });
