// Witness Craft pricing — the single source of truth for what a call costs.
//
// Every model carries its PROVIDER cost in USD (what Kie or Google bills us).
// The price a user pays is always:
//
//     credits = ceil(provider_usd × (1 + MARKUP) × CREDITS_PER_USD)
//
// MARKUP is 0.60 (cost + 60%) for every Kie and Gemini API. The server reads
// the live markup / conversion from `pricing_settings` and falls back to these
// defaults; the browser uses the defaults to quote estimates.
// Browser-safe: data and pure functions only.

export const DEFAULT_MARKUP = 0.6;
/** Credits sold per USD of revenue (Witness AI rate: 1 credit ≈ $0.0168). */
export const DEFAULT_CREDITS_PER_USD = 59.52;

export type Provider = "kie" | "gemini";
export type Kind = "image" | "video" | "edit";

export type ModelPrice = {
  id: string;
  label: string;
  provider: Provider;
  kind: Kind;
  /** Image/edit: USD per output image. Video: USD per output second. */
  usd: number;
  /** Video only: USD per second at 1080p when it differs. */
  usd1080?: number;
  /** Video only: extra USD per second when native audio is on. */
  audioUsd?: number;
  /** Accepts a reference image (image-to-image / image-to-video). */
  acceptsImage?: boolean;
  /** Requires a reference image. */
  requiresImage?: boolean;
  /** Video only: clip lengths the provider accepts (seconds). */
  durations?: number[];
  shelf?: "FAST" | "PRO" | "MAX";
};

// Provider USD figures come from the Witness AI pricing table comments
// (Kie's published prices; 1 USD = 200 Kie credits) and Google's Gemini API
// price list. Verify against invoices and edit here — the formula does the rest.
export const MODELS: ModelPrice[] = [
  // ---- Kie · image generation
  { id: "z-image", label: "Z-Image", provider: "kie", kind: "image", usd: 0.004, shelf: "FAST" },
  { id: "grok-imagine-2", label: "Grok Imagine 2", provider: "kie", kind: "image", usd: 0.02, shelf: "FAST" },
  { id: "qwen3", label: "Qwen 3", provider: "kie", kind: "image", usd: 0.024, acceptsImage: true, shelf: "FAST" },
  { id: "wan-2.7-image", label: "Wan 2.7 Image", provider: "kie", kind: "image", usd: 0.024, acceptsImage: true, shelf: "FAST" },
  { id: "seedream-5-lite", label: "Seedream 5 Lite", provider: "kie", kind: "image", usd: 0.0275, acceptsImage: true, shelf: "PRO" },
  { id: "seedream-4.5", label: "Seedream 4.5", provider: "kie", kind: "image", usd: 0.032, acceptsImage: true, shelf: "PRO" },
  { id: "qwen3-pro", label: "Qwen 3 Pro", provider: "kie", kind: "image", usd: 0.032, acceptsImage: true, shelf: "PRO" },
  { id: "ideogram-v3", label: "Ideogram V3", provider: "kie", kind: "image", usd: 0.035, shelf: "PRO" },
  { id: "flux-2-pro", label: "FLUX.2 Pro", provider: "kie", kind: "image", usd: 0.04, acceptsImage: true, shelf: "PRO" },
  { id: "wan-2.7-image-pro", label: "Wan 2.7 Image Pro", provider: "kie", kind: "image", usd: 0.06, acceptsImage: true, shelf: "PRO" },
  { id: "flux-2-flex", label: "FLUX.2 Flex", provider: "kie", kind: "image", usd: 0.06, acceptsImage: true, shelf: "PRO" },
  { id: "seedream-pro", label: "Seedream 5 Pro", provider: "kie", kind: "image", usd: 0.08, acceptsImage: true, shelf: "MAX" },

  // ---- Gemini · image generation
  { id: "gemini-2.5-flash-image", label: "Nano Banana (Gemini 2.5 Flash Image)", provider: "gemini", kind: "image", usd: 0.039, acceptsImage: true, shelf: "FAST" },
  { id: "gemini-3-pro-image-preview", label: "Nano Banana Pro (Gemini 3 Pro Image)", provider: "gemini", kind: "image", usd: 0.134, acceptsImage: true, shelf: "MAX" },
  { id: "imagen-4.0-fast-generate-001", label: "Imagen 4 Fast", provider: "gemini", kind: "image", usd: 0.02, shelf: "FAST" },
  { id: "imagen-4.0-generate-001", label: "Imagen 4", provider: "gemini", kind: "image", usd: 0.04, shelf: "PRO" },
  { id: "imagen-4.0-ultra-generate-001", label: "Imagen 4 Ultra", provider: "gemini", kind: "image", usd: 0.06, shelf: "MAX" },

  // ---- Kie · edit / utility
  { id: "recraft-remove-bg", label: "Recraft Remove Background", provider: "kie", kind: "edit", usd: 0.005, requiresImage: true },
  { id: "ideogram-v3-edit", label: "Ideogram V3 Edit", provider: "kie", kind: "edit", usd: 0.035, requiresImage: true },
  { id: "qwen-image-edit", label: "Qwen Image Edit", provider: "kie", kind: "edit", usd: 0.03, requiresImage: true },
  { id: "flux-kontext-pro", label: "FLUX Kontext Pro", provider: "kie", kind: "edit", usd: 0.025, requiresImage: true },
  { id: "flux-kontext-max", label: "FLUX Kontext Max", provider: "kie", kind: "edit", usd: 0.05, requiresImage: true },
  { id: "topaz-upscale", label: "Topaz Upscale 2×", provider: "kie", kind: "edit", usd: 0.05, requiresImage: true },
  { id: "gemini-2.5-flash-image-edit", label: "Nano Banana Edit", provider: "gemini", kind: "edit", usd: 0.039, requiresImage: true },

  // ---- Kie · video (USD per second)
  // Runway bills per clip ($0.06 5s/720p, $0.15 10s/720p or 5s/1080p); quoted at the higher per-second rate.
  { id: "runway", label: "Runway", provider: "kie", kind: "video", usd: 0.015, usd1080: 0.03, acceptsImage: true, durations: [5, 10], shelf: "PRO" },
  { id: "pixverse-v6", label: "PixVerse V6", provider: "kie", kind: "video", usd: 0.03, usd1080: 0.045, audioUsd: 0.012, acceptsImage: true, durations: [5, 8], shelf: "PRO" },
  { id: "wan-2.5", label: "Wan 2.5", provider: "kie", kind: "video", usd: 0.04, usd1080: 0.05, acceptsImage: true, durations: [5, 10], shelf: "PRO" },
  { id: "kling-3.0", label: "Kling 3.0", provider: "kie", kind: "video", usd: 0.07, usd1080: 0.09, audioUsd: 0.03, acceptsImage: true, durations: [5, 10], shelf: "MAX" },
  { id: "wan-3.0", label: "Wan 3.0", provider: "kie", kind: "video", usd: 0.08, usd1080: 0.16, acceptsImage: true, durations: [5, 10], shelf: "PRO" },
  { id: "seedance-2-fast", label: "Seedance 2 Fast", provider: "kie", kind: "video", usd: 0.124, acceptsImage: true, durations: [5, 10], shelf: "PRO" },
  { id: "hailuo-2.3-pro", label: "Hailuo 2.3 Pro", provider: "kie", kind: "video", usd: 0.06, usd1080: 0.08, acceptsImage: true, requiresImage: true, durations: [6, 10], shelf: "PRO" },

  // ---- Gemini · video (Veo, USD per second, audio included where native)
  { id: "veo-3.1-fast-generate-preview", label: "Veo 3.1 Fast", provider: "gemini", kind: "video", usd: 0.15, acceptsImage: true, durations: [4, 6, 8], shelf: "PRO" },
  { id: "veo-3.1-generate-preview", label: "Veo 3.1", provider: "gemini", kind: "video", usd: 0.4, acceptsImage: true, durations: [4, 6, 8], shelf: "MAX" },
];

export const MODEL_BY_ID: Record<string, ModelPrice> = Object.fromEntries(MODELS.map((m) => [m.id, m]));

export type PriceInput = {
  model: string;
  /** Images per request (image/edit). */
  count?: number;
  /** Video seconds. */
  seconds?: number;
  resolution?: "720p" | "1080p";
  audio?: boolean;
};

/** Snap a requested length to the nearest clip length the model accepts. */
export function snapSeconds(m: ModelPrice, seconds?: number): number {
  const want = Math.max(1, Math.round(seconds ?? 5));
  const opts = m.durations;
  if (!opts?.length) return want;
  return opts.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
}

export type Quote = { usd: number; credits: number; markup: number };

/** Provider cost in USD for one request, before markup. */
export function providerUsd(input: PriceInput): number | null {
  const m = MODEL_BY_ID[input.model];
  if (!m) return null;
  if (m.kind === "video") {
    const seconds = snapSeconds(m, input.seconds);
    const perSec = (input.resolution === "1080p" ? m.usd1080 ?? m.usd : m.usd) + (input.audio ? m.audioUsd ?? 0 : 0);
    return perSec * seconds;
  }
  return m.usd * Math.max(1, Math.min(8, Math.round(input.count ?? 1)));
}

export function creditsFor(usd: number, markup = DEFAULT_MARKUP, creditsPerUsd = DEFAULT_CREDITS_PER_USD): number {
  // toFixed guards against float noise like 3.0000000004 rounding up to 4.
  return Math.max(1, Math.ceil(Number((usd * (1 + markup) * creditsPerUsd).toFixed(6))));
}

export function quote(input: PriceInput, markup = DEFAULT_MARKUP, creditsPerUsd = DEFAULT_CREDITS_PER_USD): Quote | null {
  const usd = providerUsd(input);
  if (usd === null) return null;
  return { usd, credits: creditsFor(usd, markup, creditsPerUsd), markup };
}

export const modelsFor = (kind: Kind) => MODELS.filter((m) => m.kind === kind);
