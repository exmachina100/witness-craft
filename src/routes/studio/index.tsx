// ArtCraft's AppsIndexPage — the launcher grid, grouped Create / Edit / Stage.
import { createFileRoute, Link } from "@tanstack/react-router";
import { APPS } from "@/lib/apps";

export const Route = createFileRoute("/studio/")({ component: AppsIndex });

function AppsIndex() {
  const groups = ["Create", "Edit", "Stage"] as const;
  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="w-label">// APPS_INDEX</div>
      <h1 className="mt-2 font-[family-name:var(--font-display)] text-4xl font-black uppercase tracking-tight">What are we crafting?</h1>
      {groups.map((g) => (
        <section key={g} className="mt-10">
          <div className="w-label mb-3">{g.toUpperCase()}</div>
          <div className="grid gap-px border bg-[var(--color-line)] sm:grid-cols-2 lg:grid-cols-3">
            {APPS.filter((a) => a.group === g).map((a) => (
              <Link
                key={a.id}
                to="/studio/$app"
                params={{ app: a.slug }}
                className="group bg-[var(--color-panel)] p-5 transition-colors hover:bg-[var(--color-brand-soft)] dark:bg-[var(--color-night-panel)]"
              >
                <div className="flex items-center justify-between">
                  <span className="grid h-8 w-8 place-items-center border font-[family-name:var(--font-mono)] text-[10px] group-hover:border-[var(--color-brand)] group-hover:text-[var(--color-brand)]">
                    {a.code}
                  </span>
                  <span className="w-label">
                    {a.badge ? `${a.badge} · ` : ""}
                    {a.status === "live" ? <span className="text-[var(--color-brand)]">LIVE</span> : "PORTING"}
                  </span>
                </div>
                <div className="mt-4 font-semibold">{a.label}</div>
                <p className="mt-1 text-sm text-[var(--color-ink-2)] dark:text-[#b9b4ab]">{a.description}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
