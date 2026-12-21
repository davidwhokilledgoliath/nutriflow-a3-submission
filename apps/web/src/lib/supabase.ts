import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? "http://localhost:54321";
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "local-development-key";

export const supabase = createClient(supabaseUrl, publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

