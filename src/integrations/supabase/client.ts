// Browser + SSR Supabase client for Lovable Cloud.
// Lovable regenerates this file when Cloud is enabled; keep the export name.
import { createClient } from "@supabase/supabase-js";

const env = () => ({
  url: import.meta.env.VITE_SUPABASE_URL || (typeof process !== "undefined" ? process.env.SUPABASE_URL : undefined),
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || (typeof process !== "undefined" ? process.env.SUPABASE_PUBLISHABLE_KEY : undefined),
});

/** False until Lovable Cloud is enabled and its env vars are injected. */
export const isCloudConfigured = () => Boolean(env().url && env().key);

function make() {
  const { url, key } = env();
  if (!url || !key) {
    throw new Error("Missing Supabase env. Enable Lovable Cloud on this project.");
  }
  return createClient(url, key, {
    auth: {
      storage: typeof window !== "undefined" ? window.localStorage : undefined,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

let _client: ReturnType<typeof make> | undefined;
export const supabase = new Proxy({} as ReturnType<typeof make>, {
  get(_, prop, receiver) {
    if (!_client) _client = make();
    return Reflect.get(_client, prop, receiver);
  },
});
