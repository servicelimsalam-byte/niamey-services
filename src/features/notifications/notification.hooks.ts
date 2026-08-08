import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
} from './notification.service';

export const useNotifications = () => {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: listMyNotifications,
    refetchInterval: 60000,
  });
  useEffect(() => {
    let unsub: (() => void) | undefined;
    subscribeNotifications(() => qc.invalidateQueries({ queryKey: ['notifications'] })).then(
      (fn) => {
        unsub = fn;
      },
    );
    return () => {
      unsub?.();
    };
  }, [qc]);
  return query;
};

export const useMarkNotificationRead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
};

export const useMarkAllNotificationsRead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
};
