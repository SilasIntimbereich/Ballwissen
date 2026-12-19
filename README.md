# FOOTBALL ARCADE V4

A mobile-first World Cup squad memory game with a colourful retro-football look. V4 is a local-first static release. Online accounts, ranked scores, leaderboards and backend gameplay are intentionally disabled.

## What is playable

- Daily Common, Daily Niche and Daily Legendary: three squads from the selected difficulty tier, with a stable daily selection on the device.
- Normal Easy and Hard: choose a supported World Cup edition and national team. Easy shows position hints and club details where available; Hard hides the hints.
- Practice: play a squad without a timer.
- World Cup Challenge: choose a tournament and team.
- Gameplay: surname and compound-surname matching, accent-insensitive names, typo tolerance, duplicate feedback, shirt-number disambiguation, player rarity, a 120-second timer, Give Up, full roster reveal and Daily results.
- Local statistics, settings and offline support.

All games are local and unranked. Answers are bundled for offline play, so player names are visible in the downloaded static data.

## Supported tournament data

| Data | Coverage | Status |
|---|---:|---|
| Historical World Cups, 2010–2022 | 128 teams / 3,039 player records | 60 teams have complete player-level, position, tournament-club and independent-source audits. The other 68 remain unverified and practice-only for future ranked play. |
| World Cup 2026 | 48 teams / 1,248 player records | All 48 squads were reviewed player-by-player against FIFA's final squad-list PDF and the independent OpenFootball-derived snapshot. |
| Daily exclusions | 31 squad editions | Exact team-edition IDs are excluded from all Daily tiers. |

The historical audit covers 128 squads across 2010, 2014, 2018 and 2022. It parsed 128 FIFA PDF pages. A roster-clean result means every shirt-numbered player identity matches the source dataset; a fully audited result additionally passes independent-source and club-evidence rules.

| Tournament | Teams roster-clean / ledger-verified | Fully audited teams | Remaining roster mismatches |
|---|---:|---:|---:|
| 2010 | 15 / 32 | 11 | 31 |
| 2014 | 11 / 32 | 9 | 61 |
| 2018 | 10 / 32 | 19 | 108 |
| 2022 | 32 / 32 | 21 | 0 |
| **Total** | **68 / 128** | **60 / 128** | **200** |

The 2022 Iran source squad contains 25 players and is not padded with an invented player. Unverified squads remain practice-only for any future ranked or Daily backend.

The 2002 and 2006 source squads are **archived, not deleted**. Their 64 team rosters are retained in `data/archive/world-cup-2002-2006.json`, with the corresponding audit ledger in `data/archive/roster-audit-2002-2006.json`. The 2002 audit reports are retained under `reports/archive/`. These archive files are not loaded by the app, copied into the public build or included in the supported tournament selector.

## Player rarity

Rarity represents how widely a player is known, not player quality or squad difficulty. The order from most common to rarest is Common → Rare → Niche → Legendary → Ball Knowledge. The target distribution (40% / 30% / 20% / 7% / 3%) is a global review guideline, not a per-squad quota.

## Run and validate

Requirements: Node.js 20 or newer.

~~~sh
npm test
npm run build
~~~

For a real browser smoke test:

~~~sh
npm install --no-save playwright
npx playwright install --with-deps chromium webkit
npm run test:browser
~~~

The static site is written to dist/. Netlify publishes that folder. The online backend code and migrations are retained for a later phase but are not loaded by the browser app.

## Sources and licensing

- Historical squads: [Fjelstul World Cup Database via DataHub](https://datahub.io/football/worldcup), licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- 2026 squad snapshot: [Erick Alfaro's World Cup 2026 dataset](https://github.com/erickalfaro/world-cup-data-2026), based on [OpenFootball](https://github.com/openfootball/worldcup.json) squad data.
- The app footer also displays source attribution and audit coverage.
