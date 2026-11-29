// /api/admin — admin-only: read/update pricing settings, grant credits by email.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { adminClient } from "@/integrations/supabase/client.server";
import { json, requireUser } from "@/lib/credits.server";

async function requireAdmin(request: Request) {
  const admin = adminClient();
  const user = await requireUser(request, admin);
  if (!user) return { admin, error: json(401, { error: "unauthorized" }) };
  const { data } = await admin.rpc("has_role", { _user_id: user.id, _role: "admin" });
  if (!data) return { admin, error: json(403, { error: "forbidden" }) };
  return { admin, user };
}

const Update = z.object({
  action: z.literal("settings"),
  markup: z.number().min(0).max(5),
  credits_per_usd: z.number().positive().max(10_000),
  signup_grant: z.number().int().min(0).max(100_000),
});
const Grant = z.object({
  action: z.literal("grant"),
  email: z.string().email(),
  delta: z.number().int().min(-1_000_000).max(1_000_000),
  note: z.string().max(200).default(""),
});

export const Route = createFileRoute("/api/admin")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { admin, error } = await requireAdmin(request);
        if (error) return error;
        const { data: settings } = await admin.from("pricing_settings").select("key,value");
        const { data: ledger } = await admin
          .from("credit_ledger").select("user_id,delta,reason,action_type,created_at").order("created_at", { ascending: false }).limit(50);
        return json(200, { settings, ledger });
      },
      POST: async ({ request }) => {
        const { admin, error } = await requireAdmin(request);
        if (error) return error;
        const raw = await request.json().catch(() => null);
        const upd = Update.safeParse(raw);
        if (upd.success) {
          const now = new Date().toISOString();
          const rows = (["markup", "credits_per_usd", "signup_grant"] as const).map((k) => ({ key: k, value: upd.data[k], updated_at: now }));
          const { error: e } = await admin.from("pricing_settings").upsert(rows);
          return e ? json(500, { error: e.message }) : json(200, { ok: true });
        }
        const g = Grant.safeParse(raw);
        if (!g.success) return json(400, { error: "bad_request" });
        const { data: prof } = await admin.from("profiles").select("id").ilike("email", g.data.email).maybeSingle();
        if (!prof) return json(404, { error: "user_not_found" });
        const { data: bal, error: e } = await admin.rpc("admin_adjust_credits", { _user_id: prof.id, _delta: g.data.delta, _note: g.data.note });
        return e ? json(500, { error: e.message }) : json(200, { ok: true, balance: bal });
      },
    },
  },
});
