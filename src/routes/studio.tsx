// Studio shell — ArtCraft's MainApp chrome (top bar + app rail) in Witness styling.
// Signed-out visitors are sent to the Lovable login.
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCredits, useSession } from "@/lib/session";
import { APPS } from "@/lib/apps";
import { THEME_KEY } from "./__root";

export const Route = createFileRoute("/studio")({ ssr: false, component: StudioShell });

function StudioShell() {
  const session = useSession();
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { balance } = useCredits(session?.user.id);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!session) return;
    supabase.rpc("has_role", { _user_id: session.user.id, _role: "admin" }).then(({ data }) => setIsAdmin(Boolean(data)));
  }, [session]);

  useEffect(() => {
    if (session === null && path.startsWith("/studio")) navigate({ to: "/auth", search: { next: path } });
  }, [session, navigate, path]);

  if (!session) {
    return <div className="grid min-h-dvh place-items-center w-label">LOADING_STUDIO…</div>;
  }

  const toggleTheme = () => {
    const dark = !document.documentElement.classList.contains("dark");
    localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    document.documentElement.classList.toggle("dark", dark);
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex h-12 shrink-0 items-center gap-4 border-b px-4">
        <Link to="/studio" className="flex items-center gap-2">
          <span className="w-brand-mark grid h-7 w-7 place-items-center border border-[var(--color-brand)] text-lg">W</span>
          <span className="w-brand-word hidden text-lg sm:inline">WITNESS CRAFT</span>
        </Link>
        <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {APPS.filter((a) => a.status === "live").map((a) => (
            <Link
              key={a.id}
              to="/studio/$app"
              params={{ app: a.slug }}
              className="w-chip whitespace-nowrap"
              activeProps={{ "data-on": "true" } as never}
            >
              {a.label}
            </Link>
          ))}
          <Link to="/studio" className="w-chip whitespace-nowrap" activeOptions={{ exact: true }} activeProps={{ "data-on": "true" } as never}>
            All apps
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <span className="w-chip" title="Credit balance">
            <span className="text-[var(--color-brand)]">◆</span> {balance ?? "—"} CR
          </span>
          {isAdmin && (
            <Link to="/studio/admin" className="w-chip" activeProps={{ "data-on": "true" } as never}>Admin</Link>
          )}
          <button className="w-chip" onClick={toggleTheme}>Theme</button>
          <button className="w-chip" onClick={() => supabase.auth.signOut().then(() => navigate({ to: "/" }))}>
            Sign out
          </button>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
