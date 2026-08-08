import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/infrastructure/supabase/client';
import { useAuthStore } from '@/application/store/auth.store';
import { getCurrentProfile, signOut, updateProfile } from './auth.service';

export function useSession() {
  const [session, setSession] = useState<boolean | null>(null);
  const setProfile = useAuthStore((s) => s.setProfile);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(Boolean(data.session));
        if (!data.session) setProfile(null);
      })
      .catch(() => setSession(false));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(Boolean(nextSession));
      if (!nextSession) setProfile(null);
    });
    return () => sub.subscription.unsubscribe();
  }, [setProfile]);

  return { isAuthenticated: session === true, isLoading: session === null };
}

export function useProfile() {
  const setProfile = useAuthStore((s) => s.setProfile);
  const storeProfile = useAuthStore((s) => s.profile);
  const query = useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      const p = await getCurrentProfile();
      setProfile(p);
      return p;
    },
  });
  return {
    profile: storeProfile ?? query.data ?? null,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      queryClient.clear();
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}
