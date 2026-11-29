// GET /api/jobs/:id — poll a video job; settles it (store asset or refund) exactly once.
import { createFileRoute } from "@tanstack/react-router";
import { adminClient } from "@/integrations/supabase/client.server";
import { json, refund, requireUser, storeAsset } from "@/lib/credits.server";
import { readKieTask } from "@/lib/kie.server";
import { geminiVideoPoll } from "@/lib/gemini.server";

const MAX_AGE_MS = 20 * 60_000; // give up (and refund) after 20 minutes

async function handle(request: Request, id: string) {
  const admin = adminClient();
  const user = await requireUser(request, admin);
  if (!user) return json(401, { error: "unauthorized" });

  const { data: job } = await admin.from("generations").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!job) return json(404, { error: "not_found" });
  if (job.status !== "running" || !job.upstream_task) {
    return json(200, { id, status: job.status, url: job.asset_url, error: job.error });
  }

  const settleFail = async (error: string) => {
    // Claim the row first so two concurrent polls cannot double-refund.
    const { data: claimed } = await admin.from("generations").update({ status: "failed", error, updated_at: new Date().toISOString() })
      .eq("id", id).eq("status", "running").select("id");
    if (claimed?.length) await refund(admin, user.id, job.idempotency_key);
    return json(200, { id, status: "failed", error, refunded: true });
  };

  try {
    if (job.provider === "kie") {
      const r = await readKieTask(job.upstream_task);
      if (!r.done) return Date.now() - Date.parse(job.created_at) > MAX_AGE_MS ? settleFail("timeout") : json(200, { id, status: "running" });
      if (!r.url) return settleFail(r.error || "kie_job_failed");
      const asset = await storeAsset(admin, user.id, id, { url: r.url });
      await admin.from("generations").update({ status: "succeeded", asset_path: asset.path, asset_url: asset.url, updated_at: new Date().toISOString() }).eq("id", id);
      return json(200, { id, status: "succeeded", url: asset.url });
    }
    const r = await geminiVideoPoll(job.upstream_task);
    if (!r.done) return Date.now() - Date.parse(job.created_at) > MAX_AGE_MS ? settleFail("timeout") : json(200, { id, status: "running" });
    if ("error" in r) return settleFail(r.error);
    const asset = await storeAsset(admin, user.id, id, { bytes: r.bytes, mimeType: r.mimeType });
    await admin.from("generations").update({ status: "succeeded", asset_path: asset.path, asset_url: asset.url, updated_at: new Date().toISOString() }).eq("id", id);
    return json(200, { id, status: "succeeded", url: asset.url });
  } catch (e) {
    // Transient poll error: keep the job running, the client polls again.
    return json(200, { id, status: "running", warning: (e as Error).message });
  }
}

export const Route = createFileRoute("/api/jobs/$id")({
  server: { handlers: { GET: ({ request, params }) => handle(request, params.id) } },
});
