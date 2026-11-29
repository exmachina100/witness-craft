// @lovable.dev/vite-tanstack-config already wires tanstackStart, React, Tailwind,
// tsconfig paths, nitro, VITE_* env injection and the @ alias. Do not re-add them.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

// Non-VITE_ env vars (KIE_API_KEY, GEMINI_API_KEY, service role) stay server-side.
const serverEnv = loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), "");
Object.assign(process.env, serverEnv);

export default defineConfig({});
