// Server-only Gemini adapter: Nano Banana / Imagen images and Veo video.
// Uses the Gemini API (generativelanguage.googleapis.com) with GEMINI_API_KEY.

import type { ImageInput } from "./kie.server";

const UPSTREAM = "https://generativelanguage.googleapis.com/v1beta";
const key = () => process.env.GEMINI_API_KEY || null;

export type GeminiImageResult =
  | { ok: true; images: { base64: string; mimeType: string }[] }
  | { ok: false; status: number; error: string };

async function call(path: string, body: unknown) {
  const k = key();
  if (!k) return { res: null, json: null as any, error: "gemini_not_configured" };
  const res = await fetch(`${UPSTREAM}/${path}`, {
    method: "POST",
    headers: { "x-goog-api-key": k, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(110_000),
  });
  const json: any = await res.json().catch(() => null);
  return { res, json, error: res.ok ? null : json?.error?.message || `gemini_${res.status}` };
}

/** Nano Banana family (generateContent with IMAGE modality). Also used for edits. */
export async function geminiImage(opts: {
  model: string; prompt: string; aspectRatio?: string; images?: ImageInput[];
}): Promise<GeminiImageResult> {
  const model = opts.model === "gemini-2.5-flash-image-edit" ? "gemini-2.5-flash-image" : opts.model;

  if (model.startsWith("imagen-")) {
    const { res, json, error } = await call(`models/${model}:predict`, {
      instances: [{ prompt: opts.prompt }],
      parameters: { sampleCount: 1, aspectRatio: opts.aspectRatio || "1:1" },
    });
    if (error) return { ok: false, status: res?.status ?? 503, error };
    const images = (json?.predictions ?? [])
      .filter((p: any) => p?.bytesBase64Encoded)
      .map((p: any) => ({ base64: p.bytesBase64Encoded, mimeType: p.mimeType || "image/png" }));
    return images.length ? { ok: true, images } : { ok: false, status: 422, error: "blocked_or_empty" };
  }

  const parts: any[] = [{ text: opts.prompt }];
  for (const img of opts.images ?? []) parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
  const { res, json, error } = await call(`models/${model}:generateContent`, {
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseModalities: ["IMAGE"],
      ...(opts.aspectRatio ? { imageConfig: { aspectRatio: opts.aspectRatio } } : {}),
    },
  });
  if (error) return { ok: false, status: res?.status ?? 503, error };
  const out = (json?.candidates?.[0]?.content?.parts ?? [])
    .map((p: any) => p.inlineData ?? p.inline_data)
    .filter(Boolean)
    .map((d: any) => ({ base64: d.data, mimeType: d.mimeType || d.mime_type || "image/png" }));
  return out.length
    ? { ok: true, images: out }
    : { ok: false, status: 422, error: json?.promptFeedback?.blockReason || "blocked_or_empty" };
}

/** Veo: start a long-running operation. */
export async function geminiVideoStart(opts: {
  model: string; prompt: string; aspectRatio?: string; seconds: number; resolution?: string; image?: ImageInput;
}) {
  const instance: any = { prompt: opts.prompt };
  if (opts.image) instance.image = { bytesBase64Encoded: opts.image.base64, mimeType: opts.image.mimeType };
  const { res, json, error } = await call(`models/${opts.model}:predictLongRunning`, {
    instances: [instance],
    parameters: {
      aspectRatio: opts.aspectRatio === "9:16" ? "9:16" : "16:9",
      durationSeconds: opts.seconds,
      ...(opts.resolution ? { resolution: opts.resolution } : {}),
    },
  });
  if (error || !json?.name) return { ok: false as const, status: res?.status ?? 503, error: error || "no_operation" };
  return { ok: true as const, operation: String(json.name) };
}

/** Veo: one poll. On success returns the video bytes (the file URI needs the API key). */
export async function geminiVideoPoll(operation: string): Promise<
  { done: false } | { done: true; error: string } | { done: true; bytes: ArrayBuffer; mimeType: string }
> {
  const k = key();
  if (!k) return { done: true, error: "gemini_not_configured" };
  const res = await fetch(`${UPSTREAM}/${operation}`, { headers: { "x-goog-api-key": k } });
  const json: any = await res.json().catch(() => null);
  if (!json?.done) return { done: false };
  if (json.error) return { done: true, error: json.error.message || "veo_failed" };
  const uri = json.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
  if (!uri) return { done: true, error: "blocked_or_empty" };
  const file = await fetch(uri, { headers: { "x-goog-api-key": k }, redirect: "follow" });
  if (!file.ok) return { done: true, error: `veo_download_${file.status}` };
  return { done: true, bytes: await file.arrayBuffer(), mimeType: file.headers.get("content-type") || "video/mp4" };
}
