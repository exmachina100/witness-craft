// Service-role client. Server routes only — never import from components.
import { createClient } from "@supabase/supabase-js";

export function adminClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("server_misconfigured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
