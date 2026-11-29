// Server-only Kie adapter (FLUX · Qwen · Seedream · Wan · Kling · ...).
// Ported from Witness AI's kie.server.ts. Callers pass an internal model id and
// get back a result URL (images: after polling; video: a task id to poll).

const API_BASE = "https://api.kie.ai";
const UPLOAD_BASE = "https://kieai.redpandaai.co";

type Style =
  | "flux" | "qwen" | "qwen-edit" | "seedream5" | "zimage" | "qwen3" | "wan-image"
  | "grok2" | "seedream45" | "ideogram" | "ideogram-edit" | "topaz" | "recraft-removebg";

type EngineSpec = { t2i?: string; i2i?: string; style: Style; kontext?: "flux-kontext-pro" | "flux-kontext-max" };

export const KIE_ENGINES: Record<string, EngineSpec> = {
  "z-image": { t2i: "z-image", style: "zimage" },
  "grok-imagine-2": { t2i: "grok-imagine-image-2-0/text-to-image", style: "grok2" },
  qwen3: { t2i: "qwen3/text-to-image", i2i: "qwen3/image-to-image", style: "qwen3" },
  "qwen3-pro": { t2i: "qwen3-pro/text-to-image", i2i: "qwen3-pro/image-to-image", style: "qwen3" },
  "wan-2.7-image": { t2i: "wan/2-7-image", i2i: "wan/2-7-image", style: "wan-image" },
  "wan-2.7-image-pro": { t2i: "wan/2-7-image-pro", i2i: "wan/2-7-image-pro", style: "wan-image" },
  "seedream-5-lite": { t2i: "seedream/5-lite-text-to-image", i2i: "seedream/5-lite-image-to-image", style: "seedream5" },
  "seedream-4.5": { t2i: "seedream/4.5-text-to-image", i2i: "seedream/4.5-edit", style: "seedream45" },
  "seedream-pro": { t2i: "seedream/5-pro-text-to-image", i2i: "seedream/5-pro-image-to-image", style: "seedream5" },
  "ideogram-v3": { t2i: "ideogram/v3-text-to-image", style: "ideogram" },
  "flux-2-pro": { t2i: "flux-2/pro-text-to-image", i2i: "flux-2/pro-image-to-image", style: "flux" },
  "flux-2-flex": { t2i: "flux-2/flex-text-to-image", i2i: "flux-2/flex-image-to-image", style: "flux" },
  // edit / utility
  "ideogram-v3-edit": { i2i: "ideogram/v3-edit", style: "ideogram-edit" },
  "topaz-upscale": { i2i: "topaz/image-upscale", style: "topaz" },
  "recraft-remove-bg": { i2i: "recraft/remove-background", style: "recraft-removebg" },
  "qwen-image-edit": { i2i: "qwen/image-edit", style: "qwen-edit" },
  "flux-kontext-pro": { style: "flux", kontext: "flux-kontext-pro" },
  "flux-kontext-max": { style: "flux", kontext: "flux-kontext-max" },
};

export const KIE_VIDEO_MODELS: Record<string, { text?: string; image?: string }> = {
  "pixverse-v6": { text: "pixverse-v6/text-to-video", image: "pixverse-v6/image-to-video" },
  "wan-2.5": { text: "wan/2-5-text-to-video", image: "wan/2-5-image-to-video" },
  "hailuo-2.3-pro": { image: "hailuo/2-3-image-to-video-pro" },
  "wan-3.0": { text: "wan/3-0-video", image: "wan/3-0-video" },
  "kling-3.0": { text: "kling-3.0/video", image: "kling-3.0/video" },
  "seedance-2-fast": { text: "bytedance/seedance-2-fast", image: "bytedance/seedance-2-fast" },
  runway: { text: "runway", image: "runway" },
};

export type ImageInput = { base64: string; mimeType: string };
export type KieImageRequest = { model: string; prompt: string; aspectRatio?: string; images?: ImageInput[] };
export type KieVideoRequest = {
  model: string; prompt: string; aspectRatio?: string; resolution?: "720p" | "1080p";
  duration: number; audio?: boolean; images?: ImageInput[];
};
export type KieResult = { ok: true; url: string } | { ok: false; status: number; error: string };

const key = () => process.env.KIE_API_KEY || null;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const RATIOS: Partial<Record<Style, string[]>> = {
  flux: ["21:9", "16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16"],
  seedream5: ["21:9", "16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16"],
  seedream45: ["21:9", "16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16"],
  qwen3: ["21:9", "16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16"],
  zimage: ["16:9", "4:3", "1:1", "3:4", "9:16"],
  grok2: ["16:9", "3:2", "1:1", "2:3", "9:16"],
  "wan-image": ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
};
const SIZE: Record<string, string> = {
  "1:1": "square_hd", "4:3": "landscape_4_3", "3:2": "landscape_4_3", "16:9": "landscape_16_9",
  "21:9": "landscape_16_9", "3:4": "portrait_4_3", "2:3": "portrait_4_3", "9:16": "portrait_16_9",
};

function ratioValue(r?: string) {
  if (!r) return null;
  const [w, h] = r.split(":").map(Number);
  return w && h ? w / h : null;
}
/** Snap a requested ratio to the nearest one the engine accepts. */
export function snapRatio(allowed: string[] | undefined, r?: string) {
  if (!allowed?.length) return undefined;
  const t = ratioValue(r);
  if (t === null) return allowed.includes("16:9") ? "16:9" : allowed[0];
  return allowed.reduce((best, c) =>
    Math.abs(Math.log(ratioValue(c)! / t)) < Math.abs(Math.log(ratioValue(best)! / t)) ? c : best);
}

async function upload(k: string, img: ImageInput): Promise<string | null> {
  try {
    const res = await fetch(`${UPLOAD_BASE}/api/file-base64-upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        base64Data: `data:${img.mimeType};base64,${img.base64}`,
        uploadPath: "witness-craft/inputs",
        fileName: `input-${Date.now()}.${img.mimeType === "image/jpeg" ? "jpg" : "png"}`,
      }),
    });
    const json: any = await res.json().catch(() => null);
    return json?.data?.downloadUrl || json?.data?.fileUrl || null;
  } catch {
    return null;
  }
}

function buildInput(spec: EngineSpec, req: KieImageRequest, urls: string[]) {
  const input: Record<string, unknown> = { prompt: req.prompt };
  const ratio = snapRatio(RATIOS[spec.style], req.aspectRatio);
  const size = (req.aspectRatio && SIZE[req.aspectRatio]) || "square_hd";
  switch (spec.style) {
    case "flux": Object.assign(input, { aspect_ratio: urls.length && !req.aspectRatio ? "auto" : ratio, resolution: "1K", nsfw_checker: true }, urls.length ? { input_urls: urls } : {}); break;
    case "qwen-edit": Object.assign(input, { image_size: size, image_url: urls[0], output_format: "png", enable_safety_checker: true }); break;
    case "qwen": Object.assign(input, { image_size: size, output_format: "png" }, urls[0] ? { image_url: urls[0] } : {}); break;
    case "seedream5": Object.assign(input, { aspect_ratio: ratio, quality: "basic", output_format: "png", nsfw_checker: true }, urls.length ? { image_urls: urls } : {}); break;
    case "seedream45": Object.assign(input, { aspect_ratio: ratio ?? "1:1", quality: "basic", nsfw_checker: true }, urls.length ? { image_urls: urls } : {}); break;
    case "zimage": Object.assign(input, { aspect_ratio: ratio ?? "1:1", nsfw_checker: true }); break;
    case "grok2": input.aspect_ratio = ratio ?? "1:1"; break;
    case "qwen3": Object.assign(input, { resolution: "1K", image_size: ratio ?? "1:1", output_format: "png" }, urls.length ? { image_urls: urls } : {}); break;
    case "wan-image": Object.assign(input, { aspect_ratio: ratio ?? "1:1", resolution: "1K" }, urls.length ? { input_urls: urls } : {}); break;
    case "ideogram": Object.assign(input, { image_size: size, rendering_speed: "BALANCED", style: "AUTO", expand_prompt: false }); break;
    case "ideogram-edit": Object.assign(input, { rendering_speed: "BALANCED", expand_prompt: false, image_url: urls[0] }); break;
    case "topaz": delete input.prompt; Object.assign(input, { image_url: urls[0], upscale_factor: "2" }); break;
    case "recraft-removebg": delete input.prompt; input.image = urls[0]; break;
  }
  return input;
}

function firstUrl(v: any): string | null {
  if (typeof v === "string") return v;
  if (!Array.isArray(v)) return null;
  return typeof v[0] === "string" ? v[0] : v[0]?.url ?? null;
}

async function createTask(k: string, model: string, input: Record<string, unknown>) {
  const res = await fetch(`${API_BASE}/api/v1/jobs/createTask`, {
    method: "POST",
    headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, input }),
  });
  const json: any = await res.json().catch(() => null);
  const taskId = json?.data?.taskId || json?.data?.task_id;
  if (!res.ok || (json?.code && json.code !== 200) || !taskId) {
    return { ok: false as const, status: res.status || 502, error: json?.msg || "kie_create_failed" };
  }
  return { ok: true as const, taskId: String(taskId) };
}

/** One poll of a market-jobs task. */
export async function readKieTask(taskId: string): Promise<{ done: boolean; url?: string; error?: string }> {
  const k = key();
  if (!k) return { done: true, error: "kie_not_configured" };
  const res = await fetch(`${API_BASE}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, {
    headers: { Authorization: `Bearer ${k}` },
  });
  const json: any = await res.json().catch(() => null);
  const d = json?.data;
  if (!d) return { done: false };
  const state = String(d.state || d.status || "").toLowerCase();
  if (["fail", "failed", "error"].includes(state)) return { done: true, error: d.failMsg || "kie_job_failed" };
  if (!["success", "succeeded", "completed"].includes(state)) return { done: false };
  const raw = d.resultJson ?? d.result;
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  const url = firstUrl(parsed?.resultUrls ?? parsed?.result_urls ?? parsed?.images ?? parsed?.videos);
  return url ? { done: true, url } : { done: true, error: "kie_empty_result" };
}

async function runKontext(k: string, model: string, req: KieImageRequest, urls: string[]): Promise<KieResult> {
  const body: Record<string, unknown> = { model, prompt: req.prompt, enableTranslation: true, inputImage: urls[0] };
  if (req.aspectRatio) body.aspectRatio = snapRatio(RATIOS.flux, req.aspectRatio);
  const res = await fetch(`${API_BASE}/api/v1/flux/kontext/generate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json: any = await res.json().catch(() => null);
  const taskId = json?.data?.taskId;
  if (!taskId) return { ok: false, status: res.status || 502, error: json?.msg || "kie_create_failed" };
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    await sleep(2000);
    const r = await fetch(`${API_BASE}/api/v1/flux/kontext/record-info?taskId=${encodeURIComponent(taskId)}`, {
      headers: { Authorization: `Bearer ${k}` },
    });
    const d: any = (await r.json().catch(() => null))?.data;
    const flag = Number(d?.successFlag ?? 0);
    if (flag === 2 || flag === 3) return { ok: false, status: 502, error: d?.errorMessage || "kie_job_failed" };
    if (flag === 1) {
      const url = d.response?.resultImageUrl || firstUrl(d.response?.resultUrls);
      return url ? { ok: true, url } : { ok: false, status: 502, error: "kie_empty_result" };
    }
  }
  return { ok: false, status: 504, error: "kie_timeout" };
}

/** Image generation or edit, polled to completion (Kie image jobs land in seconds). */
export async function runKieImage(req: KieImageRequest): Promise<KieResult> {
  const k = key();
  if (!k) return { ok: false, status: 503, error: "kie_not_configured" };
  const spec = KIE_ENGINES[req.model];
  if (!spec) return { ok: false, status: 400, error: "model_not_allowed" };
  const urls: string[] = [];
  for (const img of req.images ?? []) {
    const u = await upload(k, img);
    if (!u) return { ok: false, status: 502, error: "kie_upload_failed" };
    urls.push(u);
  }
  if (spec.kontext) return runKontext(k, spec.kontext, req, urls);
  const upstream = urls.length ? spec.i2i || spec.t2i : spec.t2i;
  if (!upstream) return { ok: false, status: 400, error: urls.length ? "no_edit_mode" : "requires_image" };
  const task = await createTask(k, upstream, buildInput(spec, req, urls));
  if (!task.ok) return task;
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    await sleep(2000);
    const r = await readKieTask(task.taskId).catch(() => ({ done: false }) as { done: boolean; url?: string; error?: string });
    if (r.done) return r.url ? { ok: true, url: r.url } : { ok: false, status: 502, error: r.error || "kie_job_failed" };
  }
  return { ok: false, status: 504, error: "kie_timeout" };
}

/** Video: create the task and return its id; the client polls /api/jobs/:id. */
export async function createKieVideo(req: KieVideoRequest) {
  const k = key();
  if (!k) return { ok: false as const, status: 503, error: "kie_not_configured" };
  const spec = KIE_VIDEO_MODELS[req.model];
  if (!spec) return { ok: false as const, status: 400, error: "model_not_allowed" };
  const urls: string[] = [];
  for (const img of (req.images ?? []).slice(0, 4)) {
    const u = await upload(k, img);
    if (!u) return { ok: false as const, status: 502, error: "kie_upload_failed" };
    urls.push(u);
  }
  const upstream = urls.length ? spec.image : spec.text;
  if (!upstream) return { ok: false as const, status: 400, error: "requires_image" };
  const ar = req.aspectRatio || "16:9";
  const base = { prompt: req.prompt, duration: req.duration };
  const res720 = req.resolution === "1080p";
  const input: Record<string, Record<string, unknown>> = {
    "pixverse-v6": { ...base, ...(urls.length ? { image_urls: urls } : { aspect_ratio: ar }), quality: req.resolution || "720p", generate_audio_switch: !!req.audio },
    "wan-2.5": { ...base, ...(urls[0] ? { image_url: urls[0] } : {}), duration: String(req.duration), resolution: req.resolution || "720p" },
    "hailuo-2.3-pro": { ...base, image_url: urls[0], duration: String(req.duration), resolution: res720 ? "1080P" : "768P" },
    "wan-3.0": { ...base, ...(urls[0] ? { first_frame_url: urls[0] } : {}), resolution: res720 ? "1080P" : "720P", aspect_ratio: ar },
    "kling-3.0": { ...base, ...(urls.length ? { image_urls: urls } : { aspect_ratio: ar }), duration: String(req.duration), sound: !!req.audio, mode: res720 ? "pro" : "std" },
    "seedance-2-fast": { ...base, reference_image_urls: urls, resolution: "720p", aspect_ratio: ar },
    runway: { prompt: req.prompt, duration: req.duration >= 8 ? 10 : 5, quality: res720 ? "1080p" : "720p", ...(urls[0] ? { image_url: urls[0] } : { aspect_ratio: ar }) },
  };
  return createTask(k, upstream, input[req.model]);
}
