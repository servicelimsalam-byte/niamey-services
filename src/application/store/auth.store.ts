import { create } from 'zustand'; import type { Profile } from '@/infrastructure/supabase/types';
type State={profile:Profile|null;setProfile:(p:Profile|null)=>void;}; export const useAuthStore=create<State>(set=>({profile:null,setProfile:profile=>set({profile})}));
