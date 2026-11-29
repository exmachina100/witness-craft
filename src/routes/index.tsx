import { createFileRoute, Link } from "@tanstack/react-router";
import { APPS } from "@/lib/apps";
import { MODELS } from "@/lib/pricing";

export const Route = createFileRoute("/")({ component: Landing });

function Landing() {
  const live = APPS.filter((a) => a.status === "live").length;
  return (
    <div className="min-h-dvh">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <span className="w-brand-mark grid h-7 w-7 place-items-center border border-[var(--color-brand)] text-lg">W</span>
            <span className="w-brand-word text-xl">WITNESS CRAFT</span>
            <span className="w-label hidden md:inline">AI CRAFTING STUDIO</span>
          </div>
          <Link to="/studio" className="w-btn w-btn-primary">Enter studio →</Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6">
        <div className="flex justify-between border-b py-4 w-label">
          <span>WITNESS_CRAFT // CREATIVE CRAFTING WORKSTATION</span>
          <span className="hidden sm:inline">BASED ON ARTCRAFT V0.41.1 · KIE + GEMINI</span>
        </div>

        <section className="grid gap-12 py-16 lg:grid-cols-2">
          <div>
            <div className="w-label text-[var(--color-brand)]">● SYSTEM_ONLINE // {live} APPS LIVE · {MODELS.length} MODELS</div>
            <h1 className="mt-6 font-[family-name:var(--font-display)] text-6xl font-black uppercase leading-[0.9] tracking-tight sm:text-8xl">
              Prompt less.
              <br />
              <span className="text-[var(--color-brand)]">Craft more.</span>
            </h1>
            <p className="mt-8 max-w-lg text-lg text-[var(--color-ink-2)]">
              Build the shot before you generate it. Images, edits, angles and video from Kie and Gemini models, in one Witness
              studio with one credit balance.
            </p>
            <div className="mt-8 flex gap-3">
              <Link to="/studio" className="w-btn w-btn-primary">Start crafting →</Link>
              <a href="#apps" className="w-btn">See the apps</a>
            </div>
          </div>
          <div className="w-panel w-grid w-frame grid aspect-[16/10] place-items-center">
            <span className="w-label">RENDER FRAME</span>
          </div>
        </section>

        <section id="apps" className="border-t py-12">
          <div className="w-label mb-6">// THE_APPS</div>
          <div className="grid gap-px border bg-[var(--color-line)] sm:grid-cols-2 lg:grid-cols-3">
            {APPS.map((a) => (
              <div key={a.id} className="bg-[var(--color-paper)] p-5">
                <div className="flex items-center justify-between">
                  <span className="w-label">{a.code}</span>
                  <span className="w-label" style={{ color: a.status === "live" ? "var(--color-brand)" : undefined }}>
                    {a.status === "live" ? "LIVE" : "PORTING"}
                  </span>
                </div>
                <div className="mt-3 font-semibold">{a.label}</div>
                <p className="mt-1 text-sm text-[var(--color-ink-2)]">{a.description}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t py-6">
        <div className="mx-auto max-w-7xl px-6 w-label">
          Built on ArtCraft (Apache-2.0 / MIT) by Storyteller. Witness Craft is not affiliated with ArtCraft.
        </div>
      </footer>
    </div>
  );
}
