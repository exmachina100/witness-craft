// Server-side credit service: auth, live pricing settings, debit, refund.
import { adminClient } from "@/integrations/supabase/client.server";
import { DEFAULT_CREDITS_PER_USD, DEFAULT_MARKUP } from "./pricing";

export type Admin = ReturnType<typeof adminClient>;

export function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Resolve the signed-in user from the bearer token the client sends. */
export async function requireUser(request: Request, admin: Admin) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error || !data.user ? null : data.user;
}

/** Live markup + conversion; the defaults keep pricing correct if the table is empty. */
export async function pricingSettings(admin: Admin) {
  const { data } = await admin.from("pricing_settings").select("key, value").in("key", ["markup", "credits_per_usd"]);
  const get = (k: string) => Number(data?.find((r: any) => r.key === k)?.value);
  const markup = Number.isFinite(get("markup")) ? get("markup") : DEFAULT_MARKUP;
  const perUsd = Number.isFinite(get("credits_per_usd")) && get("credits_per_usd") > 0 ? get("credits_per_usd") : DEFAULT_CREDITS_PER_USD;
  return { markup: Math.max(0, markup), creditsPerUsd: perUsd };
}

export async function debit(admin: Admin, userId: string, credits: number, action: string, idem: string, meta: Record<string, unknown>) {
  const { data, error } = await admin.rpc("debit_credits", {
    _user_id: userId, _action: action, _credits: credits, _idempotency_key: idem,
    _ref_id: null, _metadata: meta,
  });
  if (error) {
    return { ok: false as const, insufficient: (error.message ?? "").includes("insufficient_credits"), message: error.message };
  }
  return { ok: true as const, balance: (data as any)?.[0]?.balance_after as number | undefined };
}

export async function refund(admin: Admin, userId: string, idem: string) {
  const { error } = await admin.rpc("refund_credits", { _user_id: userId, _original_idempotency_key: idem });
  if (error) console.warn("[credits] refund failed", idem, error.message);
  return !error;
}

/** Copy a provider result into our bucket so links never expire. */
export async function storeAsset(
  admin: Admin, userId: string, genId: string,
  src: { url: string } | { base64: string; mimeType: string } | { bytes: ArrayBuffer; mimeType: string },
) {
  let body: ArrayBuffer | Uint8Array;
  let mimeType: string;
  if ("url" in src) {
    const res = await fetch(src.url);
    if (!res.ok) throw new Error(`download_${res.status}`);
    body = await res.arrayBuffer();
    mimeType = res.headers.get("content-type") || "application/octet-stream";
  } else if ("base64" in src) {
    body = Uint8Array.from(atob(src.base64), (c) => c.charCodeAt(0));
    mimeType = src.mimeType;
  } else {
    body = src.bytes;
    mimeType = src.mimeType;
  }
  const ext = mimeType.includes("mp4") ? "mp4" : mimeType.includes("jpeg") ? "jpg" : mimeType.includes("webp") ? "webp" : "png";
  const path = `${userId}/${genId}.${ext}`;
  const { error } = await admin.storage.from("generations").upload(path, body, { contentType: mimeType, upsert: true });
  if (error) throw new Error(error.message);
  const { data } = admin.storage.from("generations").getPublicUrl(path);
  return { path, url: data.publicUrl };
}
