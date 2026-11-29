// POST /api/generate — the single metered entry point for every Witness Craft app.
//
// 1. Authenticate (Lovable Cloud session token).
// 2. Price from provider USD × (1 + markup) — never from the client's number.
// 3. Debit up-front (idempotent), run Kie or Gemini, refund on any failure.
// Images finish in this request; video returns a job id polled via /api/jobs/:id.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { adminClient } from "@/integrations/supabase/client.server";
import { debit, json, pricingSettings, refund, requireUser, storeAsset } from "@/lib/credits.server";
import { MODEL_BY_ID, creditsFor, providerUsd, snapSeconds } from "@/lib/pricing";
import { runKieImage, createKieVideo } from "@/lib/kie.server";
import { geminiImage, geminiVideoStart } from "@/lib/gemini.server";

const Image = z.object({ base64: z.string().max(14_000_000), mimeType: z.string().regex(/^image\//) });
const Body = z.object({
  app: z.string().min(1).max(40),
  model: z.string().min(1).max(80),
  prompt: z.string().max(4000).default(""),
  aspectRatio: z.string().max(10).optional(),
  seconds: z.number().int().min(1).max(20).optional(),
  resolution: z.enum(["720p", "1080p"]).optional(),
  audio: z.boolean().optional(),
  images: z.array(Image).max(4).optional(),
  idem: z.string().min(8).max(80),
});

async function handle(request: Request) {
  let admin;
  try {
    admin = adminClient();
  } catch {
    return json(500, { error: "server_misconfigured" });
  }
  const user = await requireUser(request, admin);
  if (!user) return json(401, { error: "unauthorized" });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, { error: "bad_request", issues: parsed.error.issues.slice(0, 3) });
  const b = parsed.data;

  const m = MODEL_BY_ID[b.model];
  if (!m) return json(400, { error: "unknown_model" });
  if (m.requiresImage && !b.images?.length) return json(400, { error: "image_required" });
  if (m.kind !== "edit" && !b.prompt.trim()) return json(400, { error: "prompt_required" });

  const seconds = m.kind === "video" ? snapSeconds(m, b.seconds) : undefined;
  const usd = providerUsd({ model: m.id, seconds, resolution: b.resolution, audio: b.audio })!;
  const { markup, creditsPerUsd } = await pricingSettings(admin);
  const credits = creditsFor(usd, markup, creditsPerUsd);
  const idem = `gen:${user.id}:${b.idem}`;

  const { data: row, error: rowErr } = await admin
    .from("generations")
    .insert({
      user_id: user.id, app: b.app, kind: m.kind === "video" ? "video" : "image",
      provider: m.provider, model: m.id, prompt: b.prompt.slice(0, 4000),
      params: { aspectRatio: b.aspectRatio, seconds, resolution: b.resolution, audio: b.audio, refs: b.images?.length ?? 0 },
      provider_usd: usd, markup, credits, idempotency_key: idem,
    })
    .select("id")
    .single();
  if (rowErr || !row) return json(500, { error: "job_create_failed", message: rowErr?.message });

  const charged = await debit(admin, user.id, credits, `${m.provider}:${m.kind}`, idem, { model: m.id, usd, markup, generation_id: row.id });
  if (!charged.ok) {
    await admin.from("generations").update({ status: "failed", error: charged.insufficient ? "insufficient_credits" : "debit_failed" }).eq("id", row.id);
    return json(charged.insufficient ? 402 : 500, { error: charged.insufficient ? "insufficient_credits" : "debit_failed", credits });
  }

  const fail = async (status: number, error: string) => {
    await refund(admin, user.id, idem);
    await admin.from("generations").update({ status: "failed", error, updated_at: new Date().toISOString() }).eq("id", row.id);
    return json(status >= 400 && status < 600 ? status : 502, { error, refunded: true, id: row.id });
  };

  try {
    // ---------------------------------------------------------------- video
    if (m.kind === "video") {
      const started = m.provider === "kie"
        ? await createKieVideo({ model: m.id, prompt: b.prompt, aspectRatio: b.aspectRatio, resolution: b.resolution, duration: seconds!, audio: b.audio, images: b.images })
        : await geminiVideoStart({ model: m.id, prompt: b.prompt, aspectRatio: b.aspectRatio, seconds: seconds!, resolution: b.resolution, image: b.images?.[0] });
      if (!started.ok) return fail(started.status, started.error);
      const task = "taskId" in started ? started.taskId : started.operation;
      await admin.from("generations").update({ upstream_task: task }).eq("id", row.id);
      return json(202, { id: row.id, status: "running", credits, balance: charged.balance });
    }

    // ---------------------------------------------------------------- image / edit
    let asset;
    if (m.provider === "kie") {
      const r = await runKieImage({ model: m.id, prompt: b.prompt, aspectRatio: b.aspectRatio, images: b.images });
      if (!r.ok) return fail(r.status, r.error);
      asset = await storeAsset(admin, user.id, row.id, { url: r.url });
    } else {
      const r = await geminiImage({ model: m.id, prompt: b.prompt, aspectRatio: b.aspectRatio, images: b.images });
      if (!r.ok) return fail(r.status, r.error);
      asset = await storeAsset(admin, user.id, row.id, r.images[0]);
    }
    await admin.from("generations").update({ status: "succeeded", asset_path: asset.path, asset_url: asset.url, updated_at: new Date().toISOString() }).eq("id", row.id);
    return json(200, { id: row.id, status: "succeeded", url: asset.url, credits, balance: charged.balance });
  } catch (e) {
    return fail(502, (e as Error).message || "provider_error");
  }
}

export const Route = createFileRoute("/api/generate")({
  server: { handlers: { POST: ({ request }) => handle(request) } },
});
