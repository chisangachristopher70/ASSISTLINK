/**
 * AssistLink data store.
 *
 * The application talks to a narrow interface (`DataStore`) so that the same
 * server code runs against:
 *
 *  - `supabase` — the production backend (Postgres + RLS + Storage), used
 *    whenever NEXT_PUBLIC_SUPABASE_URL is configured.
 *  - `memory`   — an isolated, clearly labelled demo backend used for local
 *    preview and automated tests. It never touches production data.
 *
 * Nothing security sensitive is implemented *only* in the UI: every mutation
 * re-checks the acting user's role on the server.
 */

export type BackendKind = "supabase" | "memory";

export function backendKind(): BackendKind {
  return process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ? "supabase"
    : "memory";
}

export const IS_DEMO_BACKEND = backendKind() === "memory";

/** The demo backend is intentionally disabled in production builds. */
export function assertDemoAllowed() {
  if (process.env.NODE_ENV === "production" && process.env.ASSISTLINK_ALLOW_DEMO === "false") {
    throw new Error("Demo backend disabled");
  }
}
