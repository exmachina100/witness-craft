import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HeadContent, Link, Outlet, Scripts, createRootRouteWithContext } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";
import appCss from "../styles.css?url";

export const THEME_KEY = "witness-craft-theme";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Witness Craft — the crafting studio for AI images and video" },
      { name: "description", content: "Compose, generate and edit images and video with the best Kie and Gemini models in one Witness studio." },
      { property: "og:title", content: "Witness Craft" },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Archivo:wght@500;800;900&family=Geist:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&family=Jockey+One&family=Tiny5&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: () => (
    <div className="min-h-dvh grid place-items-center p-6 text-center">
      <div>
        <div className="w-label">ERR_404 // ROUTE_NOT_FOUND</div>
        <h1 className="mt-3 font-[family-name:var(--font-display)] text-6xl font-black">404</h1>
        <Link to="/" className="w-btn mt-6">← Home</Link>
      </div>
    </div>
  ),
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    const apply = () =>
      document.documentElement.classList.toggle("dark", localStorage.getItem(THEME_KEY) === "dark");
    apply();
    window.addEventListener("storage", apply);
    return () => window.removeEventListener("storage", apply);
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <Toaster position="bottom-right" theme="system" />
    </QueryClientProvider>
  );
}
