// Admin console: live markup / credit conversion, credit grants, recent ledger.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { MODELS, creditsFor } from "@/lib/pricing";

export const Route = createFileRoute("/studio/admin")({ component: Admin });

async function call(method: "GET" | "POST", body?: unknown) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/admin", {
    method,
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error ?? `HTTP ${res.status}`);
  return out;
}

function Admin() {
  const [state, setState] = useState<"loading" | "forbidden" | "ok">("loading");
  const [markup, setMarkup] = useState(0.6);
  const [perUsd, setPerUsd] = useState(59.52);
  const [grant, setGrant] = useState(50);
  const [ledger, setLedger] = useState<any[]>([]);
  const [email, setEmail] = useState("");
  const [delta, setDelta] = useState(100);

  const load = () =>
    call("GET")
      .then((d) => {
        const get = (k: string) => Number(d.settings?.find((s: any) => s.key === k)?.value);
        if (Number.isFinite(get("markup"))) setMarkup(get("markup"));
        if (Number.isFinite(get("credits_per_usd"))) setPerUsd(get("credits_per_usd"));
        if (Number.isFinite(get("signup_grant"))) setGrant(get("signup_grant"));
        setLedger(d.ledger ?? []);
        setState("ok");
      })
      .catch(() => setState("forbidden"));
  useEffect(() => { load(); }, []);

  if (state === "loading") return <div className="p-10 w-label">LOADING…</div>;
  if (state === "forbidden") return <div className="p-10 w-label">ADMIN_ONLY // ACCESS DENIED</div>;

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-6 py-10">
      <div>
        <div className="w-label">// ADMIN_CONSOLE</div>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-black uppercase">Pricing & credits</h1>
      </div>

      <section className="w-panel p-6">
        <div className="w-label mb-4">PRICING — credits = ceil(provider USD × (1 + markup) × credits/USD)</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="w-label">Markup<input className="w-input mt-1" type="number" step="0.01" value={markup} onChange={(e) => setMarkup(Number(e.target.value))} /></label>
          <label className="w-label">Credits per USD<input className="w-input mt-1" type="number" step="0.01" value={perUsd} onChange={(e) => setPerUsd(Number(e.target.value))} /></label>
          <label className="w-label">Signup grant<input className="w-input mt-1" type="number" value={grant} onChange={(e) => setGrant(Number(e.target.value))} /></label>
        </div>
        <button className="w-btn w-btn-primary mt-4" onClick={() => call("POST", { action: "settings", markup, credits_per_usd: perUsd, signup_grant: grant }).then(() => toast.success("Saved")).catch((e) => toast.error(e.message))}>
          Save pricing
        </button>
        <table className="mt-6 w-full text-sm">
          <thead><tr className="w-label text-left"><th className="py-2">Model</th><th>Provider</th><th>Cost USD</th><th>Credits</th></tr></thead>
          <tbody>
            {MODELS.map((m) => (
              <tr key={m.id} className="border-t">
                <td className="py-1.5">{m.label}</td>
                <td className="w-label">{m.provider}</td>
                <td className="font-[family-name:var(--font-mono)]">${m.usd}{m.kind === "video" ? "/s" : ""}</td>
                <td className="font-[family-name:var(--font-mono)]">{creditsFor(m.usd, markup, perUsd)}{m.kind === "video" ? "/s" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="w-panel p-6">
        <div className="w-label mb-4">GRANT / ADJUST CREDITS</div>
        <div className="flex flex-wrap gap-2">
          <input className="w-input max-w-xs" placeholder="user email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="w-input max-w-32" type="number" value={delta} onChange={(e) => setDelta(Number(e.target.value))} />
          <button className="w-btn" onClick={() => call("POST", { action: "grant", email, delta, note: "admin console" }).then((r) => { toast.success(`Balance: ${r.balance}`); load(); window.dispatchEvent(new Event("credits-changed")); }).catch((e) => toast.error(e.message))}>
            Apply
          </button>
        </div>
      </section>

      <section className="w-panel p-6">
        <div className="w-label mb-4">RECENT LEDGER</div>
        <table className="w-full text-sm">
          <tbody>
            {ledger.map((l, i) => (
              <tr key={i} className="border-t">
                <td className="py-1.5 font-[family-name:var(--font-mono)] text-xs">{new Date(l.created_at).toLocaleString()}</td>
                <td className="w-label">{l.reason}</td>
                <td>{l.action_type}</td>
                <td className="text-right font-[family-name:var(--font-mono)]" style={{ color: l.delta < 0 ? "var(--color-brand)" : undefined }}>{l.delta}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
