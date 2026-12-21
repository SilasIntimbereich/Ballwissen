import { readFile } from "node:fs/promises";
import {
  assignRosterRarities,
  summarizeRarityDistribution,
  RARITY_DISTRIBUTION_TARGET,
  RARITY_DISTRIBUTION_REVIEW_TOLERANCE_PP,
  RARITY_TIERS
} from "../assets/js/rarity.js";

export function auditRarityDistribution(rosters, publicData) {
  const verifiedIds = new Set((publicData?.teams || [])
    .filter(team => team.verified === true)
    .map(team => team.id));
  const allTeams = Array.isArray(rosters?.teams) ? rosters.teams : [];
  const verifiedTeams = allTeams.filter(team => verifiedIds.has(team.id));

  assignRosterRarities(rosters, publicData);
  const global = summarizeRarityDistribution(rosters, publicData);
  const perTeam = verifiedTeams.map(team => {
    const counts = Object.fromEntries(RARITY_TIERS.map(tier => [tier, 0]));
    for (const player of team.players || []) {
      if (RARITY_TIERS.includes(player.rarity)) counts[player.rarity]++;
    }
    const total = (team.players || []).length;
    return {
      id: team.id,
      players: total,
      counts,
      percentages: Object.fromEntries(RARITY_TIERS.map(tier => [
        tier,
        total ? Number((counts[tier] * 100 / total).toFixed(1)) : 0
      ])),
      warnings: counts.Common / Math.max(1, total) >= 0.75
        ? ["Common concentration is at least 75%; manually review this squad."]
        : []
    };
  });

  const deviations = Object.fromEntries(RARITY_TIERS.map(tier => [
    tier,
    Number((global.percentages[tier] - RARITY_DISTRIBUTION_TARGET[tier]).toFixed(2))
  ]));
  const globalWarnings = RARITY_TIERS
    .filter(tier => Math.abs(deviations[tier]) > RARITY_DISTRIBUTION_REVIEW_TOLERANCE_PP)
    .map(tier => tier + " differs from the review target by " + deviations[tier] + " percentage points.");

  return {
    coverage: {
      totalTeams: allTeams.length,
      verifiedTeams: verifiedTeams.length,
      unverifiedTeams: allTeams.length - verifiedTeams.length,
      verifiedAppearances: global.appearances,
      uniqueVerifiedPlayers: global.uniquePlayers
    },
    target: RARITY_DISTRIBUTION_TARGET,
    global,
    deviations,
    globalWarnings,
    perTeam
  };
}

async function main() {
  const rosters = JSON.parse(await readFile(new URL("../data/practice-rosters.json", import.meta.url), "utf8"));
  const publicData = JSON.parse(await readFile(new URL("../data/public-teams.json", import.meta.url), "utf8"));
  const report = auditRarityDistribution(rosters, publicData);
  console.log("FOOTBALL ARCADE · VERIFIED RARITY AUDIT");
  console.log(JSON.stringify(report, null, 2));
  if (report.globalWarnings.length || report.perTeam.some(team => team.warnings.length)) {
    console.warn("Rarity review warnings found. These are review signals, not automatic tier changes.");
  } else {
    console.log("No distribution review warnings found.");
  }
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], "file:").href) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
