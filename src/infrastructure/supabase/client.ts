import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) console.warn('Supabase env vars are not configured. The app can run in local demo mode.');
const storage = { getItem:(k:string)=>SecureStore.getItemAsync(k), setItem:(k:string,v:string)=>SecureStore.setItemAsync(k,v), removeItem:(k:string)=>SecureStore.deleteItemAsync(k) };
export const supabase = createClient(url ?? 'https://placeholder.supabase.co', key ?? 'placeholder', { auth:{storage,autoRefreshToken:true,persistSession:true,detectSessionInUrl:false} });
