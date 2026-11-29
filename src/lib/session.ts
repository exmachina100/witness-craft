import { useEffect, useState, useCallback } from "react";
import type { Session } from "@supabase/supabase-js";
import { isCloudConfigured, supabase } from "@/integrations/supabase/client";

/** Current Lovable Cloud session; `undefined` while loading. */
export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    if (!isCloudConfigured()) return setSession(null);
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

/** Live credit balance from the user's profile row. */
export function useCredits(userId?: string) {
  const [balance, setBalance] = useState<number | null>(null);
  const refresh = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from("profiles").select("credit_balance").eq("id", userId).maybeSingle();
    setBalance(data?.credit_balance ?? 0);
  }, [userId]);
  useEffect(() => {
    refresh();
    window.addEventListener("credits-changed", refresh);
    return () => window.removeEventListener("credits-changed", refresh);
  }, [refresh]);
  return { balance, refresh };
}
