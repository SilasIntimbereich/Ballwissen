# FOOTBALL ARCADE technical audit

Audit date: 2026-12-19  
Audited ref: `main` at `a5de9c7131838f849c920c266003901ac5b44df1`

This is a repository-level static audit. The project was inspected through the GitHub repository API. No local `npm test`, browser test, database migration, or deployed Supabase integration test was run as part of this audit.

## Current architecture

- Static, mobile-first browser app built from `index.html`, `assets/js/*`, CSS, JSON data and a service worker.
- Node.js 20+ scripts validate/import data and build the public static site into `dist/`.
- Local gameplay is implemented in `assets/js/main.js` and `assets/js/gameplay.js`.
- Local statistics and settings are stored in browser `localStorage` by `assets/js/menu.js`.
- The app currently loads bundled answer rosters for offline, unranked gameplay.
- Supabase migrations and seven Edge Functions exist under `supabase/`, but the active browser app does not call them. `assets/js/config.js` has empty Supabase URL and anon-key values; `main.js` does not import the API client or leaderboard module.
- `database/schema.sql` is a small initial schema. The deploy workflow applies `supabase/migrations/`, so the migrations are the operative schema history.

## Confirmed findings

### P0 — Current validation is not confirmed on latest main

- Latest main commit at audit time is `a5de9c7`, dated 2026-12-14.
- The latest visible full `Validate FOOTBALL ARCADE` workflow run was 2026-11-30 and succeeded.
- More recent runs on 2026-12-14 were data-audit workflows, not the full project validation workflow.
- The main commit status endpoint returned no status entries. This does not prove a failure, but it does not provide a current green validation result either.
- Action: run the complete CI suite against the current main and resolve any failures before feature work is merged.

### P1 — Historical audit pull requests remain open

The following PRs were still open at audit time:
- #6 — 2002 independent roster/club audit.
- #8 — 2010 independent roster/club audit.
- #9 — 2014 and 2018 independent roster/club audit.

These PRs are not automatically safe to merge. Their bases are older than current main, so they need diff review, rebase/compatibility checks, audit-report comparison, and tests. Preserve the rule that unresolved source disagreements must not be silently promoted into verified game data.

### P1 — Player appearance identity is not modelled in local data

- `data/practice-rosters.json` contains player name, position, club and shirt number, but no stable player ID.
- Normal-mode player cards are created without a `data-player-id`.
- Daily mode currently synthesizes a UI ID from team ID and array index, but that is not a shared identity contract.
- The requested album is one card per player per World Cup appearance. It therefore needs a deterministic appearance ID scoped to the team/tournament, with tests for stable IDs, duplicate names, spelling variants and multiple tournament appearances.
- The unlock operation must be called only after a correct accepted guess in every mode. Give Up and roster reveal must never unlock cards.

### P1 — No collection or audio feature exists yet

- There is no album UI, collection persistence, collection event, sound engine, audio asset directory or audio preference.
- Existing settings only persist reduced-motion and compact-layout preferences.
- Add a sound preference and collection storage with versioned, defensive local-storage handling. Keep audio optional and respect reduced motion independently.

### P1 — Live 1v1 is not implemented

- No challenge, participant, room, invite-token, realtime channel or match-state implementation exists in the frontend or migrations.
- Existing server functions support solo normal/Daily games and weekly leaderboard retrieval, not simultaneous two-player sessions.
- Live 1v1 needs a new server-authoritative match lifecycle: create challenge, join by opaque expiring link, ready-up, common server start time, synchronized timer, private server-side answer validation, atomic scoring, disconnect/reconnect handling, match completion and result comparison.
- Do not expose answer names or service-role credentials to clients. Supabase Realtime can distribute state/events, but authoritative validation and clock boundaries must remain server-side.

### P1 — Online backend groundwork is disconnected and unverified

- Supabase config in the frontend is blank.
- No current frontend calls to the existing Edge Functions are wired into the local game.
- The online functions and migrations have CI type-check coverage, but the inspected repository has no dedicated automated end-to-end suite for deployed auth, RLS, RPC concurrency, timer boundaries, or realtime behavior.
- The deploy workflow is manual and requires repository secrets and a real Supabase project.
- Action: retain local-first gameplay while building the new online path behind a distinct mode/feature gate. Do not label online play available until deployed integration tests pass.

### P2 — Documentation and UI are out of sync

- README describes all 48 teams in the 2026 snapshot as independently reviewed.
- The footer in `index.html` still says only 20 of 48 teams have been reviewed.
- Update the footer and other user-facing claims from the current reproducible audit artifacts, not from stale hard-coded counts.
- The README and roadmap should distinguish completed local V4 functionality from future online work and the newly approved album/audio/live-1v1 scope.

### P2 — Browser persistence and offline behavior need extension tests

- Existing local stats and settings use separate localStorage keys and defensive parsing.
- The collection will substantially increase stored data and needs migration/version handling, corrupt-data recovery, duplicate idempotency, reset/export policy and tests.
- Sound assets and new app modules must be included in the service-worker shell/cache strategy. Verify first-load and offline reload behavior.

## Approved product decisions

- Collection granularity: one collectible card per player per World Cup appearance. The same footballer at different World Cups creates separate cards.
- Unlock rule: a card is permanently unlocked after that exact appearance is guessed correctly in any supported mode. Reveals do not count.
- Multiplayer: live simultaneous 1v1, not asynchronous. Both players share the same squad, difficulty, rules and authoritative start/end time.

## Recommended implementation order

1. Run and repair full validation on latest main.
2. Review and reconcile PRs #6, #8 and #9 with current main; complete the historical data audit without unsafe merges.
3. Introduce stable per-appearance IDs and tests.
4. Implement the collection model and cross-mode unlock event; then build album UI, filters and progress.
5. Implement retro audio engine, original sound effects, mute/volume preferences and offline caching.
6. Design and implement live 1v1 backend schema, Edge Functions, realtime protocol and security tests.
7. Wire the live mode into the UI, including invite links, ready state, synchronized match, reconnect and final results.
8. Add deployed Supabase integration/E2E tests, reconcile docs and run complete browser/device QA before release.

## Audit limitations

This report records static findings from repository files and GitHub metadata. It does not claim that tests were run locally, that open PRs are mergeable, or that the Supabase backend has been deployed. Those require subsequent execution and verification.
