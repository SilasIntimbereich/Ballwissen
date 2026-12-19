# Roster and club-data audit

## Release rule

A team is eligible for future ranked Normal play or Daily challenges only after every player has been checked by shirt number and identity against the final tournament roster, with position and tournament-time club checked against official and independent sources. Discrepancies must be resolved and recorded.

## Sources

| Tournament | Primary source | Independent cross-check | Fully audited |
|---|---|---|---:|
| 2010 | FIFA squad-list PDF (automated fetch unavailable) | Wikipedia + Planet World Cup | 11/32 |
| 2014 | FIFA squad-list PDF (automated fetch unavailable) | Wikipedia + Planet World Cup | 9/32 |
| 2018 | FIFA squad-list PDF (automated fetch unavailable) | Wikipedia + Planet World Cup | 19/32 |
| 2022 | FIFA final squad-list PDF | Wikipedia squad tables plus dated official club statements for loan/contract changes | pending rerun |
| 2026 | FIFA final squad-list PDF | OpenFootball 2026 snapshot, checked player-by-player against FIFA | 48/48 |

## 2026 audited teams

All 48 of 48 2026 squads have been compared player-by-player against FIFA's final squad-list PDF and the OpenFootball-derived snapshot. The audit reports 48 parsed teams, 48 teams with no FIFA/source mismatches, and zero unresolved differences. Each verified team has 26 player rows with matching identity, shirt number, position and tournament-time club.

## Historical dataset status

The historical dataset contains 128 teams and 3,039 player rows across the supported tournaments. **60 historical teams are fully audited**, including tournament-time clubs.

| Tournament | Teams | Player rows | Fully audited teams |
|---|---:|---:|---:|
| 2010 | 32 | 736 | 11 |
| 2014 | 32 | 736 | 9 |
| 2018 | 32 | 736 | 19 |
| 2022 | 32 | 831 | 21 |
| **Total** | **128** | **3,039** | **60** |

The other 68 historical teams remain unverified and must stay practice-only for future ranked or Daily modes. For audited teams, player identity, shirt number, position and tournament-time club are cross-checked against the listed independent sources. The club field represents the active club at tournament start; loan and contract changes are resolved with dated official club evidence when the FIFA PDF was published later. When source display names differ, shirt number and date of birth must agree across both sources. FIFA positions are authoritative when an official final list is available; otherwise both independent archives must agree. Never substitute present-day clubs.

The 2022 source total of 831 matches FIFA's published squad total. Iran has 25 source-listed players; this is not padded. A repeated romanized display name appears in Korea DPR 2010: “Nam-Chol Pak” at shirt numbers 4 and 14. FIFA's list identifies two distinct people with different birthdates, positions and clubs. Keep both records; do not deduplicate by display name alone.

**Current overall audit count: 108 of 176 squads** (48 from 2026 and 60 historical). The remaining 68 historical squads remain practice-only.

## Audit ledger requirements

Every verified team record must contain tournament, team name, review date, exactly one player audit row per roster player, shirt number, normalized player identity, matching FIFA position and tournament-time club, and two independent HTTPS source URLs. Unresolved, missing or extra rows block verification.

## Daily exclusions and secure delivery

The current curated exclusion list is stored in `data/daily-exclusions.json`. IDs refer to a specific country-and-tournament edition. The database migration applies the same exclusions and installs a trigger to reject excluded or unverified Daily squads. The secure-roster migrations keep verified Normal-mode answer names server-side until a correct guess or game completion.

The current V4 static build publishes all 176 local rosters in `dist/data/practice-rosters.json` for offline play. This is intentionally unranked; answer names are inspectable in the browser. The private-answer protections in the Supabase migrations are reserved for a later online release and are not active in the current browser app.


## Archived tournament editions

The 2002 and 2006 editions are no longer supported for active gameplay, Daily selection or future ranked play. Their 64 source squads are preserved in `data/archive/world-cup-2002-2006.json`; 34 corresponding verified audit-ledger entries are preserved in `data/archive/roster-audit-2002-2006.json`. The three 2002 audit reports are preserved under `reports/archive/`. Archive files are deliberately excluded from the public build and service-worker cache.
