# Security Verification — 2026-12-30

Dated re-verification of the two historical security concerns ahead of beta, against the
current code (branch `fix/mobile-beta-readiness`). Supersedes nothing; adds evidence to
`docs/security/SECURITY_AUDIT.md`, `AUTHORIZATION_MATRIX.md`, and `THREAT_MODEL.md`.

## Concern 1 — plaintext password / PII logging

**Verdict: not present in current code.**

Evidence:

- `src/app/observability.ts` — analytics `track()` accepts only an allow-listed event
  catalogue (ids/enums). A `FORBIDDEN` regex strips any prop matching
  `email|name|password|card|cvc|token|phone|address|query|text` before an event can leave
  the device. Events go to an in-memory ring buffer; optional `sendBeacon` only when
  `VITE_TELEMETRY_ENDPOINT` is configured. No third-party SDK.
- Repo-wide grep for `console.*` near `password|email|credential|secret|token` across
  `src/` and `mobile/src/`: no hits.
- Mobile local accounts (`mobile/src/native/auth.ts`): passwords are salted
  (`seen:<email>:<pw>`) and stored as SHA-256 via `expo-crypto` (`storage.tsx:60`).
  Plaintext is never persisted; sign-in compares hashes and returns one generic error for
  unknown-email vs wrong-password (no account probing).
- Supabase mode delegates all credential handling to Supabase Auth; the anon key is the
  only client secret and is public by design.

Residual note: `AuthContext.tsx` demo accounts use fixed demo credentials
(`viewer@seen.demo` etc.) — demo-only, documented, never valid against Supabase.

## Concern 2 — user-controlled administrator / moderator assignment

**Verdict: fixed server-side; demo-mode caveat documented.**

Evidence (Supabase path — the only path that matters in production):

- `0001_core_schema.sql`: `profiles.role` has column-level protection —
  `revoke insert, update on public.profiles` then `grant insert (id, display_name)` /
  `grant update (display_name)` only. **Clients cannot write `role` at all.** Insert
  policy additionally requires `role = 'viewer'`.
- `is_staff()` is `security definer` — staff checks can't be spoofed by client claims.
- `0006_artist_intake_and_moderation.sql`:
  - `create_artist_invitation` requires `is_staff()`, whitelists `granted_role` to
    `('creator','moderator')` — **admin can never be granted by invitation** — hashes the
    token (SHA-256), binds optional email, enforces 1–90 day expiry, writes `audit_log`.
  - `redeem_artist_invitation` is single-use (`for update` + redeemed check), expiry- and
    email-checked, and `set role = case when role in ('admin','moderator') then role else
    inv.granted_role end` — redemption can never demote existing staff.
  - Both functions `revoke execute ... from public, anon`; execute granted to `authenticated`
    only after in-function authorization.
- Signup: `SELF_ASSIGNABLE` in `SupabaseAuthProvider.tsx` limits client-requested roles to
  viewer/creator; the DB insert policy rejects anything else anyway (defense in depth).
- `audit_log` is staff-read-only (`is_staff()` select policy, all revoked from anon).
- `delete_my_account` is a `security definer` RPC — users can only delete themselves.
- Rate limits enforced in DB: daily note/report caps raise errcode `54000` → surfaced as
  `rate_limited` (`safety.ts`).

Demo-mode caveat (accepted, documented): the local/demo adapters keep roles in
`localStorage` (`seenos_users_db`, `seenos_user_role`), which is inherently client-writable.
This is safe **only because** demo data never leaves the device and the Supabase adapter
enforces roles server-side. Mobile's `syncSharedAuthSession` stamping `role: 'creator'`
into that local DB is the same class of issue — cosmetic, local-only. If demo mode is ever
exposed to shared/hosted data, this becomes a blocker.

## Other posture checks performed

- RLS enabled on every table in `0001`–`0006`; policies reviewed for stories, chapters,
  profiles, invitations, stories intake, rights grants, reviews, media assets, notes,
  blocks, reports, preferences, audit log.
- Account deletion scrubs device-local state and calls `delete_my_account` remotely;
  deadline-alert notifications are cancelled on delete.
- Legal pages (`/app-privacy/`, `/app-terms/`) exist in `site/` EN/FR/ES — but
  `seen.verse.one` currently has no DNS record (infra blocker, not a code issue).

## Not verified (requires live infrastructure)

- Migrations applied to the real Supabase project (project is paused; restore per
  `docs/release/RESTORE_SUPABASE.md`, then confirm `supabase/tests/rls.test.sql` passes
  against it).
- Edge/network behaviour, secret scanning of deployed env, store privacy labels.
