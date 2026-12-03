import { createClient } from "@/lib/supabase/server";

// Server actions must re-check auth: they are public POST endpoints.
export async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) {
    return { supabase, user: null } as const;
  }
  return { supabase, user: data.claims } as const;
}
