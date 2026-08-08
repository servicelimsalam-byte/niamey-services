import { supabase } from '@/infrastructure/supabase/client';
import type { Profile } from '@/infrastructure/supabase/types';

// --- Connexion par mot de passe (téléphone + mot de passe) ---

export async function signInWithPassword(phone: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ phone, password });
  if (error) throw error;
}

// --- Inscription avec mot de passe ---
// Le projet est configuré avec sms_autoconfirm : le compte est créé immédiatement,
// sans SMS de confirmation. Le trigger handle_new_user crée le profil.

// Retourne true si une session est établie (sms_autoconfirm activé).
export async function signUpWithPassword(phone: string, password: string, fullName: string): Promise<boolean> {
  const { data, error } = await supabase.auth.signUp({
    phone,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) throw error;
  // Le profil est créé par le trigger ; on complète le nom dès la création.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    await supabase.from('profiles').update({ full_name: fullName }).eq('id', user.id);
  }
  // Si aucune session n'a été établie (ex. confirmation requise côté serveur),
  // on tente une connexion directe — l'utilisateur ne doit jamais rester bloqué.
  if (!data.session) {
    const { error: signInError } = await supabase.auth.signInWithPassword({ phone, password });
    if (signInError) throw signInError;
  }
  return true;
}

// --- Connexion par code SMS (OTP) : option secondaire ---

export async function signIn(phone: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) throw error;
}

export async function verifyOtp(phone: string, token: string) {
  const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
  if (error) throw error;
  return data;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getCurrentProfile(): Promise<Profile | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw error;
  return (data as Profile) ?? null;
}

export async function updateProfile(input: { full_name?: string; avatar_url?: string }): Promise<Profile> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');
  const { data, error } = await supabase
    .from('profiles')
    .update(input)
    .eq('id', user.id)
    .select()
    .single();
  if (error) throw error;
  return data as Profile;
}
