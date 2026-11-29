// One page for every live ArtCraft app: a generation feed with a floating prompt
// box (ArtCraft's DesktopCreatePageShell + PromptBox), priced live from the
// provider cost + 60% markup.
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ANGLE_PRESETS, APP_BY_SLUG, type CraftApp } from "@/lib/apps";
import { MODEL_BY_ID, modelsFor, quote, snapSeconds } from "@/lib/pricing";
import { fileToImage, generate, pollJob, type JobState } from "@/lib/api";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/studio/$app")({
  loader: ({ params }) => {
    const app = APP_BY_SLUG[params.app];
    if (!app) throw notFound();
    return { app };
  },
  component: AppPage,
});

function AppPage() {
  const { app } = Route.useLoaderData();
  return app.status === "live" ? <CreatePage key={app.id} app={app} /> : <Porting app={app} />;
}

function Porting({ app }: { app: CraftApp }) {
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="w-panel w-frame max-w-md p-8 text-center">
        <div className="w-label">{app.code} // PORTING_FROM_ARTCRAFT</div>
        <h1 className="mt-3 text-2xl font-semibold">{app.label}</h1>
        <p className="mt-2 text-sm text-[var(--color-ink-2)]">{app.description}</p>
        <p className="mt-4 text-sm text-[var(--color-ink-3)]">This tool is being moved over from the ArtCraft desktop app. It isn't wired to Witness credits yet.</p>
        <Link to="/studio" className="w-btn mt-6">← All apps</Link>
      </div>
    </div>
  );
}

type Item = { id: string; status: JobState["status"]; url?: string | null; prompt?: string | null; model: string; kind: string; error?: string | null };
type Ref = { base64: string; mimeType: string; preview: string };

const RATIOS = ["1:1", "4:3", "3:4", "16:9", "9:16", "21:9"];

function CreatePage({ app }: { app: CraftApp }) {
  const session = useSession();
  const models = useMemo(() => (app.fixedModel ? [MODEL_BY_ID[app.fixedModel]] : modelsFor(app.kind!)), [app]);
  const [model, setModel] = useState(models[0].id);
  const [prompt, setPrompt] = useState("");
  const [ratio, setRatio] = useState(app.kind === "video" ? "16:9" : "1:1");
  const [seconds, setSeconds] = useState(5);
  const [resolution, setResolution] = useState<"720p" | "1080p">("720p");
  const [audio, setAudio] = useState(false);
  const [count, setCount] = useState(1);
  const [angle, setAngle] = useState(ANGLE_PRESETS[1].id);
  const [refs, setRefs] = useState<Ref[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [lightbox, setLightbox] = useState<Item | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const m = MODEL_BY_ID[model];
  const isVideo = m.kind === "video";
  const runs = isVideo ? 1 : count;
  const q = quote({ model, seconds, resolution, audio });
  const total = q ? q.credits * runs : null;

  // Feed: this user's past generations for this app (ArtCraft's merged feed).
  useEffect(() => {
    if (!session) return;
    supabase
      .from("generations")
      .select("id,status,asset_url,prompt,model,kind,error")
      .eq("app", app.id)
      .order("created_at", { ascending: false })
      .limit(60)
      .then(({ data }) => setItems((data ?? []).map((r: any) => ({ ...r, url: r.asset_url }))));
  }, [session, app.id]);

  // Poll running video jobs.
  useEffect(() => {
    const running = items.filter((i) => i.status === "running" && i.kind === "video");
    if (!running.length) return;
    const t = setTimeout(async () => {
      for (const r of running) {
        const s = await pollJob(r.id).catch(() => null);
        if (s && s.status !== "running") {
          setItems((xs) => xs.map((x) => (x.id === r.id ? { ...x, status: s.status, url: s.url, error: s.error } : x)));
          window.dispatchEvent(new Event("credits-changed"));
          if (s.status === "failed") toast.error(`Video failed: ${s.error}. Credits refunded.`);
        }
      }
    }, 6000);
    return () => clearTimeout(t);
  }, [items]);

  async function addFiles(files: FileList | null) {
    if (!files) return;
    const next = await Promise.all(Array.from(files).slice(0, 4).map(fileToImage));
    setRefs((r) => [...r, ...next].slice(0, 4));
  }

  async function run() {
    if ((app.needsImage || m.requiresImage) && !refs.length) return toast.error("Add an image first.");
    const anglePrompt = ANGLE_PRESETS.find((a) => a.id === angle)!.prompt;
    const finalPrompt = app.id === "ANGLES" ? `${anglePrompt} ${prompt}`.trim() : prompt;
    if (!app.fixedModel && !finalPrompt.trim()) return toast.error("Write a prompt first.");

    for (let n = 0; n < runs; n++) {
      const tempId = `pending-${crypto.randomUUID()}`;
      setItems((xs) => [{ id: tempId, status: "running", prompt: finalPrompt, model, kind: isVideo ? "video" : "image" }, ...xs]);
      generate({
        app: app.id, model, prompt: finalPrompt, aspectRatio: refs.length && !isVideo ? undefined : ratio,
        seconds: isVideo ? seconds : undefined, resolution: isVideo ? resolution : undefined, audio: isVideo ? audio : undefined,
        images: refs.map(({ base64, mimeType }) => ({ base64, mimeType })),
      })
        .then((job) => {
          setItems((xs) => xs.map((x) => (x.id === tempId ? { ...x, id: job.id, status: job.status, url: job.url } : x)));
          window.dispatchEvent(new Event("credits-changed"));
        })
        .catch((e: Error) => {
          setItems((xs) => xs.map((x) => (x.id === tempId ? { ...x, status: "failed", error: e.message } : x)));
          toast.error(e.message);
          window.dispatchEvent(new Event("credits-changed"));
        });
    }
  }

  return (
    <div className="relative h-full">
      {/* ---- feed */}
      <div className="h-full overflow-auto px-4 pb-72 pt-6 sm:px-8">
        {items.length === 0 ? (
          <div className="grid h-[60vh] place-items-center text-center">
            <div>
              <div className="w-label">{app.code} // {app.label.toUpperCase()}</div>
              <h1 className="mt-3 font-[family-name:var(--font-display)] text-4xl font-black uppercase">{app.label}</h1>
              <p className="mt-2 text-[var(--color-ink-2)]">{app.needsImage ? "Add an image, then generate" : "Add a prompt, then generate"}</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {items.map((it) => (
              <button
                key={it.id}
                onClick={() => it.url && setLightbox(it)}
                className="w-panel group relative aspect-square overflow-hidden text-left"
              >
                {it.status === "succeeded" && it.url ? (
                  it.kind === "video" ? (
                    <video src={it.url} className="h-full w-full object-cover" muted loop playsInline onMouseEnter={(e) => e.currentTarget.play()} onMouseLeave={(e) => e.currentTarget.pause()} />
                  ) : (
                    <img src={it.url} alt={it.prompt ?? ""} className="h-full w-full object-cover" loading="lazy" />
                  )
                ) : it.status === "running" ? (
                  <div className="w-grid relative grid h-full place-items-center overflow-hidden">
                    <div className="animate-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-[var(--color-brand-soft)] to-transparent" />
                    <span className="w-label">RENDERING…</span>
                  </div>
                ) : (
                  <div className="grid h-full place-items-center p-4 text-center">
                    <div>
                      <div className="w-label text-[var(--color-brand)]">FAILED · REFUNDED</div>
                      <p className="mt-2 line-clamp-3 text-xs text-[var(--color-ink-3)]">{it.error}</p>
                    </div>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 translate-y-full bg-black/70 p-2 text-[11px] text-white transition-transform group-hover:translate-y-0">
                  <div className="truncate">{it.prompt}</div>
                  <div className="w-label text-white/60">{MODEL_BY_ID[it.model]?.label ?? it.model}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ---- prompt box */}
      <div className="absolute inset-x-0 bottom-4 mx-auto w-full max-w-5xl px-2 sm:px-4">
        <div className="w-panel w-frame p-3 shadow-2xl">
          {app.id === "ANGLES" && (
            <div className="mb-3 flex flex-wrap gap-1">
              {ANGLE_PRESETS.map((a) => (
                <button key={a.id} className="w-chip" data-on={angle === a.id} onClick={() => setAngle(a.id)}>{a.label}</button>
              ))}
            </div>
          )}

          <div className="flex gap-3">
            <div className="flex shrink-0 gap-2">
              {refs.map((r, i) => (
                <button key={i} title="Remove" onClick={() => setRefs((xs) => xs.filter((_, j) => j !== i))} className="h-16 w-16 overflow-hidden border">
                  <img src={r.preview} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
              {(m.acceptsImage || m.requiresImage || app.needsImage) && refs.length < 4 && (
                <button onClick={() => fileInput.current?.click()} className="grid h-16 w-16 place-items-center border border-dashed w-label">+ IMG</button>
              )}
              <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            </div>
            {!app.fixedModel && (
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run(); }}
                placeholder={app.id === "ANGLES" ? "Optional notes for the new angle…" : app.kind === "edit" ? "Describe the change…" : "Describe what you want to see…"}
                rows={3}
                className="min-h-16 flex-1 resize-none bg-transparent text-sm outline-none"
              />
            )}
            {app.fixedModel && <p className="flex-1 self-center text-sm text-[var(--color-ink-2)]">{app.description}</p>}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
            {!app.fixedModel && (
              <select value={model} onChange={(e) => setModel(e.target.value)} className="w-chip bg-transparent">
                {models.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label} · {x.provider.toUpperCase()}
                  </option>
                ))}
              </select>
            )}
            {app.kind !== "edit" && (
              <select value={ratio} onChange={(e) => setRatio(e.target.value)} className="w-chip bg-transparent">
                {RATIOS.map((r) => <option key={r}>{r}</option>)}
              </select>
            )}
            {isVideo ? (
              <>
                <select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className="w-chip bg-transparent">
                  {(m.durations ?? [5]).map((s) => <option key={s} value={s}>{s}s</option>)}
                </select>
                {m.usd1080 && (
                  <select value={resolution} onChange={(e) => setResolution(e.target.value as "720p" | "1080p")} className="w-chip bg-transparent">
                    <option>720p</option>
                    <option>1080p</option>
                  </select>
                )}
                {m.audioUsd ? (
                  <button className="w-chip" data-on={audio} onClick={() => setAudio(!audio)}>Sound</button>
                ) : null}
              </>
            ) : (
              <div className="flex">
                {[1, 2, 4].map((n) => (
                  <button key={n} className="w-chip -ml-px" data-on={count === n} onClick={() => setCount(n)}>×{n}</button>
                ))}
              </div>
            )}
            <div className="ml-auto flex items-center gap-3">
              <span className="w-label" title={q ? `Provider $${(q.usd * runs).toFixed(3)} + ${Math.round(q.markup * 100)}%` : ""}>
                {total ?? "—"} CR{isVideo ? ` · ${snapSeconds(m, seconds)}s` : ""}
              </span>
              <button className="w-btn w-btn-primary" onClick={run}>Generate →</button>
            </div>
          </div>
        </div>
      </div>

      {/* ---- lightbox */}
      {lightbox?.url && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-6" onClick={() => setLightbox(null)}>
          <div className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            {lightbox.kind === "video" ? (
              <video src={lightbox.url} controls autoPlay className="max-h-[80vh]" />
            ) : (
              <img src={lightbox.url} alt={lightbox.prompt ?? ""} className="max-h-[80vh]" />
            )}
            <div className="mt-3 flex items-center justify-between gap-4 text-white">
              <p className="text-sm">{lightbox.prompt}</p>
              <a href={lightbox.url} download target="_blank" rel="noreferrer" className="w-btn border-white text-white">Download</a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
