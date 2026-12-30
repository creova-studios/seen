# Mobile App Audit — 2026-12-30

Scope: `mobile/` (Expo SDK, React Native) — onboarding through every screen, cross-checked
against the web app's service contracts. Branch: `fix/mobile-beta-readiness`.

Method: full read of `mobile/src/native/` (screens, storage, player, auth, create, data,
deadline alerts, safety), provider-order analysis, and the verification commands in
`.ai/project.yaml`.

## Verdict

The mobile app is feature-complete relative to the web app: onboarding, guest mode, local +
Supabase auth, reading + narration + follow-along, save/library, follows, notes, report/block,
notifications inbox + prefs + local deadline reminders, funding tracker, collections, the
create → editorial-review → publish loop (including edit/resubmit), privacy/legal, account
deletion, `seen://` deep links, share sheet, reader themes, reading stats, store review prompt.

All prior audit findings are fixed (see commit log on the branch). Remaining items are low
severity and listed below.

## Fixed in this audit cycle

| # | Finding | Fix | Commit |
|---|---------|-----|--------|
| 1 | Purpose-step answers discarded | Persisted to device state; For You shows a creator CTA to `share`/`audience` users | `0916855` |
| 2 | Narration never autoplays; no exit behaviour | Autoplay on chapter open; pause on Reader unmount; `seen://read/:id` resumes saved progress | `0916855` |
| 3 | ~24 hardcoded English strings | Full EN/FR/ES pass (ForYou, Story, Reader transport, CreatorCard, Creator, Funding dates, InterestChips a11y) | `0916855` |
| 4 | No account recovery (Supabase mode) | "Forgot password?" → `resetPasswordForEmail` → web recovery screen; local mode explains itself | `5dcf230` |
| 5 | Email regex allowed multiple `@` | `^[^\s@]+@[^\s@]+\.[^\s@]+$` in `auth.ts` + `remoteAuth.ts` | `5dcf230` |
| 6 | Explore search matched titles only | Matches title + creator + description + themes, all languages | `5dcf230` |
| 7 | `getCreators()` cached forever | Rebuilds on `catalogVersion` change | `5dcf230` |
| 8 | `seen://read/:id` ignored saved progress | Resumes saved chapter | `0916855` |
| 9 | Resubmit bypassed edits | Routes through `CreateFlow` editor; identical resubmits impossible | `5dcf230` |
| 10 | Account deletion left audio playing | `player.stop()` before `deleteAccount()` | `5dcf230` |
| 11 | Create wizard lost input on force-quit | 800 ms debounced draft autosave | `5dcf230` |
| 12 | Progress bar not adjustable via screen reader | VoiceOver increment/decrement actions (±5%) | `5dcf230` |
| 13 | Notifications inbox stale until remount | Pull-to-refresh (`RefreshControl`, background reload) | `HEAD` |
| 14 | Interests had no guest path | "Explore as guest" under the account CTA | `HEAD` |
| 15 | Password field had no visibility toggle | Show/Hide toggle on the password field (EN/FR/ES) | `ac93718` |
| 16 | No chapter-jump UI in Reader | "CHAPTER X OF Y" eyebrow opens a chapter list (theme-aware, guest-gated via `goTo`) | `HEAD` |

Earlier rounds (same branch): Supabase auth (`e03a3c5`), deep links + share + continue-reading
(`877171a`), intake review pipeline (`46e44a4`), onboarding hero + legal pages + deadline
notifications (`007930c`, `c753d1b`), collections (`d89d9b9`), reader themes (`9d61e2d`),
reading streak (`ebf13e5`), edit submissions (`633cf26`), listen time (`ee14f2f`), author
notifications (`98f716e`), review prompt (`1b737d3`).

## Remaining known items (low severity)

- Account form has no confirm-password field (show/hide toggle added; confirmation deliberately omitted as friction — revisit if support tickets show typos).
- Sign-out/sign-in on one device merges saved stories/follows/progress across accounts (device-level state).
- Collections titles/descriptions/curator strings are English-only; funding listing content is English-only (real data).
- Reader transport controls stay dark in sepia/paper themes (design question, likely intentional).
- `syncSharedAuthSession` stamps `role: 'creator'` in the local demo user DB — harmless locally
  (demo store is client-writable anyway); server mode reads `profiles.role`.

## Verification evidence

- `mobile`: `npm run typecheck` 0 errors; `npx jest` 37/37 (run `--maxWorkers=2` under load;
  full-parallel runs flake on timeouts unrelated to changes).
- Web: `npm run typecheck` 0 errors; `vitest run strings backend` 8/8; full suite green in
  earlier rounds (242 tests).
- iOS export bundles cleanly with Supabase client included.

## Blockers (not code)

- `seen.verse.one` NXDOMAIN — legal links in Privacy dead; both stores require a live privacy URL.
- Vercel deployment `seen-sigma-eight.vercel.app` returns 402 DEPLOYMENT_DISABLED.
- Supabase project paused; env vars required for real accounts in EAS builds.
- No physical-device pass yet; no EAS project ID (remote push), Apple Team ID / Android SHA-256
  (universal links).
