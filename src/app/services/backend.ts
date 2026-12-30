/**
 * Which data layer the app uses. Demo (localStorage) is the default and needs no
 * server, so the app can be shown to anyone while the Supabase project is paused.
 * Supabase is used only when VITE_BACKEND=supabase AND both VITE_SUPABASE_URL and
 * VITE_SUPABASE_ANON_KEY are set; anything missing falls back to demo.
 *
 * The native app (Expo/Metro) has no import.meta.env; it reads EXPO_PUBLIC_*
 * instead, which Metro inlines at bundle time. serviceEnv() accepts both.
 */
export type BackendMode = "demo" | "supabase";

export interface BackendEnv {
  VITE_BACKEND?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  VITE_SITE_URL?: string;
  EXPO_PUBLIC_BACKEND?: string;
  EXPO_PUBLIC_SUPABASE_URL?: string;
  EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
  EXPO_PUBLIC_SITE_URL?: string;
}

export function resolveBackend(env: BackendEnv): { mode: BackendMode; reason: string } {
  if (env.VITE_BACKEND !== "supabase") return { mode: "demo", reason: "VITE_BACKEND is not 'supabase'" };
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) return { mode: "demo", reason: "Supabase URL or anon key missing" };
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.VITE_SUPABASE_URL)) return { mode: "demo", reason: "Supabase URL looks wrong" };
  return { mode: "supabase", reason: "configured" };
}

function processEnv(): Record<string, string | undefined> {
  return (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
}

/** Vite's import.meta.env on web, Expo's EXPO_PUBLIC_* on native — normalised to the VITE_* names. */
export function serviceEnv(): BackendEnv {
  const vite = (((import.meta as { env?: BackendEnv }).env) ?? {}) as BackendEnv;
  const proc = processEnv();
  return {
    VITE_BACKEND: vite.VITE_BACKEND ?? proc.EXPO_PUBLIC_BACKEND ?? proc.VITE_BACKEND,
    VITE_SUPABASE_URL: vite.VITE_SUPABASE_URL ?? proc.EXPO_PUBLIC_SUPABASE_URL ?? proc.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: vite.VITE_SUPABASE_ANON_KEY ?? proc.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? proc.VITE_SUPABASE_ANON_KEY,
    VITE_SITE_URL: vite.VITE_SITE_URL ?? proc.EXPO_PUBLIC_SITE_URL ?? proc.VITE_SITE_URL,
  };
}

export const backend = resolveBackend(serviceEnv());
