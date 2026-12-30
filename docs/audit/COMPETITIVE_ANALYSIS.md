# Competitive Analysis — 2026-12-30

Benchmarks for SEEN's positioning. SEEN is not a social network: it is a curated,
editorially-reviewed storytelling platform with creator funding. The matrix below maps
what each competitor does well to what SEEN should learn — and deliberately do differently.

## Positioning

| | Instagram | TikTok | YouTube | Reddit | Publishers | Substack | **SEEN** |
|---|---|---|---|---|---|---|---|
| Core loop | Visual scroll | Video FYP | Watch/browse | Community discussion | Read articles | Newsletter publish | Read/listen to reviewed stories |
| Content gate | None | None | None | Community mods | Editorial desk | Author-owned | **Editorial review before publish** |
| Creator economics | Ad share | Creator fund | AdSense | None | Salaries | Subscriptions | **Funding listings + tracked deadlines** |
| Identity | Social graph | Interest graph | Channel subs | Communities | Masthead | Publication | **Creator-owned stories + collections** |
| Trust model | Report/block | For You controls | Brand safety | Mods/karma | Masthead credibility | Direct relationship | **Review pipeline + report/block + notes** |

## What to learn from each

- **Instagram** — frictionless creation and sharing; profile as identity surface. SEEN
  already has share sheet + creator profiles; creation is intentionally heavier (review).
- **TikTok** — discovery quality and instant consumption. SEEN's analogue is narration +
  follow-along reading; Explore needs stronger topic/topic-diversity signals (partially
  there via interest chips + themes).
- **YouTube** — the full creator lifecycle: publish → audience → analytics. SEEN has
  publish + followers; **creator analytics is the biggest lifecycle gap** (views/reads are
  not surfaced to creators).
- **Reddit** — community trust infrastructure and feedback controls. SEEN has report/block
  and, since the beta-readiness pass, "not interested" feedback on For You cards
  (`hiddenStories` in mobile storage; hidden stories leave For You but stay in Explore,
  with an unhide action on the story page).
- **NYT / publishers** — editorial hierarchy, long-form typography, credibility markers.
  SEEN's reader themes + collections move this direction; chapter-jump UI and richer
  story-page metadata would close more of the gap.
- **Substack** — direct creator↔audience ownership. SEEN's private notes-to-creator is a
  differentiated version of this; funding listings extend it toward sustainability.

## Deliberate differences (do not copy)

- No infinite engagement-optimised feed; For You is curated rails, not an algorithmic slot machine.
- No public comments/social graph; interaction is save/follow/private-note — keeps the
  "not social media" promise that onboarding leads with.
- Publishing requires editorial review — slower than TikTok/IG, but it is the trust
  differentiator vs. user-generated slop.

## Priority opportunities (evidence-ranked)

1. **Creator analytics** — partially shipped: `engagement_events` + `record_engagement` /
   `my_story_stats` RPCs (migration 0007, RLS-tested), mobile records opens/chapters/finishes
   for `db_` stories and CreateHub shows reads+finishes per published story. Still missing:
   web instrumentation, richer metrics (listen time, followers), and a dedicated analytics view.
2. ~~**Recommendation feedback**~~ — shipped: "not interested" button on For You cards,
   persisted per-device, unhide via the story page.
3. ~~**Discovery depth**~~ — shipped: "New this week" rail (backend-published stories with
   `publishedAt` ≤ 7 days; hides when empty) and a "Creators to follow" rail on For You.
4. ~~**Chapter-jump / resume UX**~~ — shipped: the "CHAPTER X OF Y" eyebrow in Reader opens
   a chapter picker; long stories no longer require sequential paging.
5. **Media richness** — catalogue is text+narration; image galleries per chapter would
   close the editorial-quality gap vs. publishers (media pipeline exists in schema:
   `media_assets`, `chapters.media`).

## What SEEN should not chase pre-beta

- Real-time chat/messaging, public comments, livestreaming, short-form video — all
  off-mission and off-roadmap for the Jan 1 store deadline.
