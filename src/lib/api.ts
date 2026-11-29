// Browser-side calls to the Witness Craft server routes.
import { supabase } from "@/integrations/supabase/client";

export type GenerateRequest = {
  app: string;
  model: string;
  prompt: string;
  aspectRatio?: string;
  seconds?: number;
  resolution?: "720p" | "1080p";
  audio?: boolean;
  images?: { base64: string; mimeType: string }[];
};

export type JobState = { id: string; status: "running" | "succeeded" | "failed"; url?: string; error?: string; balance?: number; credits?: number };

async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in required");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

const MESSAGES: Record<string, string> = {
  insufficient_credits: "Not enough credits for this generation.",
  image_required: "Add an image first.",
  prompt_required: "Write a prompt first.",
  kie_not_configured: "Kie isn't connected yet (KIE_API_KEY missing).",
  gemini_not_configured: "Gemini isn't connected yet (GEMINI_API_KEY missing).",
  blocked_or_empty: "The provider returned nothing (likely a safety block). Credits refunded.",
};

export async function generate(req: GenerateRequest): Promise<JobState> {
  const res = await fetch("/api/generate", {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ ...req, idem: crypto.randomUUID() }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(MESSAGES[body.error] ?? body.error ?? `Request failed (${res.status})`);
  return body;
}

export async function pollJob(id: string): Promise<JobState> {
  const res = await fetch(`/api/jobs/${id}`, { headers: await authHeaders() });
  return res.json();
}

export function fileToImage(file: File): Promise<{ base64: string; mimeType: string; preview: string }> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      resolve({ base64: s.slice(s.indexOf(",") + 1), mimeType: file.type || "image/png", preview: s });
    };
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
