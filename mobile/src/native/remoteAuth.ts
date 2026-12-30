import { backend, serviceEnv } from '@seen/services/backend';
import { getSupabaseClient } from '@seen/services/supabase/client';
import { AuthError, passwordChecks, type Me } from './auth';

/**
 * Supabase-backed accounts for the native app, used only when the bundle was built with
 * EXPO_PUBLIC_BACKEND=supabase plus the project URL and anon key (see services/backend.ts).
 * The Supabase client keeps its session in the shared localStorage shim, which persists to
 * AsyncStorage, so sign-in survives restarting the app. Everything falls back to the
 * device-local account store in storage.tsx when this is not configured.
 */

type Client = Awaited<ReturnType<typeof getSupabaseClient>>;
type AuthErrorLike = { message?: string; status?: number; code?: string };

export const remoteAuthEnabled = () => backend.mode === 'supabase';

/** Where the reset email lands: the web app's recovery screen. Override with EXPO_PUBLIC_SITE_URL. */
const SITE_URL = 'https://seen-sigma-eight.vercel.app';
const resetRedirect = () => `${(serviceEnv().VITE_SITE_URL ?? SITE_URL).replace(/\/$/, '')}/#/reset-password/recovery`;

async function meFor(client: Client, user: { id: string; email?: string; user_metadata?: Record<string, unknown> }): Promise<Me> {
  let name = '';
  try {
    const { data } = await client.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
    name = (data as { display_name?: string } | null)?.display_name ?? '';
  } catch {
    /* the profile row is created by a database trigger; metadata still has the name */
  }
  const meta = (user.user_metadata ?? {}) as Record<string, string | undefined>;
  return { id: user.id, email: user.email ?? '', name: name || meta.name || meta.full_name || (user.email ?? '').split('@')[0] };
}

function toAuthError(e: unknown): AuthError {
  const err = (e ?? {}) as AuthErrorLike;
  const msg = err.message ?? '';
  const code = err.code ?? '';
  if (err.status === 429 || code.includes('rate_limit')) return new AuthError('error');
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return new AuthError('wrong');
  if (code === 'user_already_exists' || /already (been )?registered|already exists/i.test(msg)) return new AuthError('exists');
  if (code === 'weak_password' || /password should be|password is too weak/i.test(msg)) return new AuthError('weak');
  if (/fetch|network|failed to fetch|timed? ?out/i.test(msg)) return new AuthError('offline');
  return new AuthError('error');
}

/** The signed-in account, or null. Throws AuthError('offline') when the server can't be reached. */
export async function remoteSession(): Promise<Me | null> {
  const client = await getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw toAuthError(error);
  if (!data.session?.user) return null;
  return meFor(client, data.session.user);
}

export async function remoteSignUp(input: { name: string; email: string; password: string }): Promise<Me> {
  const email = input.email.trim().toLowerCase();
  if (!input.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError('invalid');
  if (!passwordChecks(input.password).ok) throw new AuthError('weak');
  const client = await getSupabaseClient();
  const { data, error } = await client.auth.signUp({ email, password: input.password, options: { data: { name: input.name.trim() } } });
  if (error) throw toAuthError(error);
  // Email confirmation is on: no session yet, the person must confirm before signing in.
  if (!data.session?.user) throw new AuthError('confirm');
  return meFor(client, data.session.user);
}

export async function remoteSignIn(emailRaw: string, password: string): Promise<Me> {
  const client = await getSupabaseClient();
  const { data, error } = await client.auth.signInWithPassword({ email: emailRaw.trim().toLowerCase(), password });
  if (error) throw toAuthError(error);
  if (!data.session?.user) throw new AuthError('wrong');
  return meFor(client, data.session.user);
}

/** Emails a password-reset link. The link opens the web recovery screen; the person signs back in here after. */
export async function remoteResetPassword(emailRaw: string): Promise<void> {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError('invalid');
  const client = await getSupabaseClient();
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: resetRedirect() });
  if (error) throw toAuthError(error);
}

export async function remoteSignOut(): Promise<void> {
  await (await getSupabaseClient()).auth.signOut();
}

/** Server-side deletion (delete_my_account cascades to all account data), then drops the session. */
export async function remoteDeleteAccount(): Promise<void> {
  const client = await getSupabaseClient();
  const { error } = await client.rpc('delete_my_account');
  if (error) throw toAuthError(error);
  await client.auth.signOut().catch(() => {});
}
