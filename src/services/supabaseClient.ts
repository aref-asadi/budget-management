import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const STORAGE_URL_KEY = 'hesabyar_supabase_url';
const STORAGE_ANON_KEY = 'hesabyar_supabase_anon_key';

let cachedClient: SupabaseClient | null = null;
let cachedConfigSignature = '';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'local' | 'none';
}

export function getSupabaseConfig(): SupabaseConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey, source: 'env' };
  }

  const localUrl = localStorage.getItem(STORAGE_URL_KEY)?.trim() || '';
  const localKey = localStorage.getItem(STORAGE_ANON_KEY)?.trim() || '';

  if (localUrl && localKey) {
    return { url: localUrl, anonKey: localKey, source: 'local' };
  }

  return { url: '', anonKey: '', source: 'none' };
}

export function saveLocalSupabaseConfig(url: string, anonKey: string): void {
  localStorage.setItem(STORAGE_URL_KEY, url.trim());
  localStorage.setItem(STORAGE_ANON_KEY, anonKey.trim());
  cachedClient = null;
  cachedConfigSignature = '';
}

export function clearLocalSupabaseConfig(): void {
  localStorage.removeItem(STORAGE_URL_KEY);
  localStorage.removeItem(STORAGE_ANON_KEY);
  cachedClient = null;
  cachedConfigSignature = '';
}

export function getSupabaseClient(): SupabaseClient | null {
  const config = getSupabaseConfig();
  if (!config.url || !config.anonKey) return null;

  const signature = `${config.url}::${config.anonKey}`;
  if (cachedClient && cachedConfigSignature === signature) {
    return cachedClient;
  }

  cachedClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedConfigSignature = signature;
  return cachedClient;
}
