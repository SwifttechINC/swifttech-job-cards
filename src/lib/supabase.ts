import { createClient } from '@supabase/supabase-js';

const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any).env || {} : {};
const procEnv = typeof process !== 'undefined' ? process.env || {} : {};

const SUPABASE_URL =
  procEnv.SUPABASE_URL ||
  metaEnv.VITE_SUPABASE_URL ||
  'https://ikpztzawjtsmymmzhunz.supabase.co';

const SUPABASE_KEY =
  procEnv.SUPABASE_SERVICE_ROLE_KEY ||
  procEnv.SUPABASE_ANON_KEY ||
  metaEnv.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrcHp0emF3anRzbXltbXpodW56Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUyMzA1MjIsImV4cCI6MjEwMDgwNjUyMn0.BAXEF-Pzp76T9JSn0_unx2_zidZDGEYql-y_QV2WC8g';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export const supabaseConfig = {
  url: SUPABASE_URL,
  isConfigured: Boolean(SUPABASE_URL && SUPABASE_KEY),
};
