import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Server-side only. It uses the service role key, so never import it from a client component.
let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (!client) {
    client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
  }
  return client;
}
