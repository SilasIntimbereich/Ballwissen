import test from "node:test";
import assert from "node:assert/strict";
import { auditRarityDistribution } from "../scripts/audit-rarity-distribution.mjs";

test("rarity audit reports verified coverage, global deviations and concentrated squads", () => {
  const rosters = { teams: [
    { id: "team-a", players: [
      { name: "Lionel Messi" }, { name: "Cristiano Ronaldo" },
      { name: "Neymar" }, { name: "Marek Hamsik" }
    ] },
    { id: "team-b", players: [
      { name: "Unlisted Player One" }, { name: "Unlisted Player Two" }
    ] },
    { id: "practice", players: [{ name: "Kylian Mbappé" }] }
  ] };
  const publicData = { teams: [
    { id: "team-a", verified: true },
    { id: "team-b", verified: true },
    { id: "practice", verified: false }
  ] };

  const report = auditRarityDistribution(rosters, publicData);
  assert.deepEqual(report.coverage, {
    totalTeams: 3,
    verifiedTeams: 2,
    unverifiedTeams: 1,
    verifiedAppearances: 6,
    uniqueVerifiedPlayers: 6
  });
  assert.equal(report.perTeam[0].warnings.length, 1);
  assert.ok(report.globalWarnings.some(warning => warning.startsWith("Common differs")));
  assert.equal(rosters.teams[2].players[0].rarity, undefined);
});
