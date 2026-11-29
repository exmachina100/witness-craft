// Lovable Cloud login — Google via Lovable auth, plus email + password.
// Replaces ArtCraft's own (Storyteller) login modal entirely.
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { isCloudConfigured, supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next: typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//") ? s.next : "/studio",
  }),
  head: () => ({ meta: [{ title: "Sign in — Witness Craft" }, { name: "robots", content: "noindex" }] }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { next = "/studio" } = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const cloud = isCloudConfigured();

  useEffect(() => {
    if (!cloud) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: next });
    });
  }, [navigate, next, cloud]);

  async function onEmail(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + next, data: { full_name: name || email.split("@")[0] } },
        });
        if (error) throw error;
        toast.success("Account created. Check your inbox to verify, then sign in.");
        setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: next });
      }
    } catch (err) {
      toast.error((err as Error).message ?? "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle() {
    setBusy(true);
    try {
      const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + next });
      if (r.error) throw r.error;
      if (!r.redirected) navigate({ to: next });
    } catch (err) {
      toast.error((err as Error).message ?? "Google sign-in failed");
      setBusy(false);
    }
  }

  async function onReset() {
    if (!email.trim()) return toast.error("Enter your email first, then tap reset.");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + "/auth" });
    if (error) toast.error(error.message);
    else toast.success("If that address has an account, a reset link is on its way.");
  }

  return (
    <div className="min-h-dvh w-grid grid place-items-center p-6">
      <div className="w-panel w-frame w-full max-w-md p-8 sm:p-10">
        <div className="flex items-center gap-3">
          <span className="w-brand-mark text-4xl">W</span>
          <div>
            <div className="w-label">SYSTEM_ACCESS</div>
            <div className="w-brand-word text-2xl leading-none">WITNESS CRAFT</div>
          </div>
        </div>

        <h1 className="mt-8 font-[family-name:var(--font-display)] text-2xl font-black uppercase tracking-tight">
          {mode === "signin" ? "Studio access" : "Create account"}
        </h1>
        <p className="w-label mt-2 normal-case tracking-[0.08em]">
          {mode === "signin" ? "Sign in to open the crafting studio." : "New accounts start with free credits."}
        </p>

        {!cloud && (
          <div className="mt-6 border border-[var(--color-brand)] bg-[var(--color-brand-soft)] p-3">
            <div className="w-label text-[var(--color-brand)]">BACKEND_NOT_CONNECTED</div>
            <p className="mt-1 text-xs">Enable Lovable Cloud on this project to turn on sign-in.</p>
          </div>
        )}

        <button type="button" onClick={onGoogle} disabled={busy || !cloud} className="w-btn w-btn-primary mt-6 w-full">
          Continue with Google →
        </button>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[var(--color-line)]" />
          <span className="w-label">or</span>
          <div className="h-px flex-1 bg-[var(--color-line)]" />
        </div>

        <form onSubmit={onEmail} className="space-y-2">
          {mode === "signup" && (
            <input className="w-input" required placeholder="full name" value={name} onChange={(e) => setName(e.target.value)} />
          )}
          <input className="w-input" required type="email" autoComplete="email" placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input
            className="w-input" required type="password" minLength={6} placeholder="password" value={password}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button type="submit" disabled={busy || !cloud} className="w-btn w-full">
            {busy ? "…" : mode === "signin" ? "Sign in with email" : "Create account"}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between">
          <button type="button" className="w-label hover:text-[var(--color-brand)]" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
            {mode === "signin" ? "New? Register →" : "← Sign in"}
          </button>
          {mode === "signin" && (
            <button type="button" className="w-label hover:text-[var(--color-brand)]" onClick={onReset}>
              Forgot password?
            </button>
          )}
        </div>

        <Link to="/" className="w-label mt-8 inline-block hover:text-[var(--color-brand)]">← Back to home</Link>
      </div>
    </div>
  );
}
