import { assignRosterRarities, summarizeRarityDistribution, RARITY_TIERS, RARITY_DISTRIBUTION_TARGET, RARITY_DISTRIBUTION_REVIEW_TOLERANCE_PP } from "../assets/js/rarity.js";
import { hasIndependentHttpsSources } from "./source-url-validation.mjs";
import { isVerifiedPlayerSourceName } from "./verified-roster-ledger.mjs";
import { cp, mkdir, readFile, rm, writeFile, stat } from "node:fs/promises";

const readJson = async path => JSON.parse(await readFile(path, "utf8"));
const [worldCup2026, historical, difficulty, audit] = await Promise.all([
  readJson("data/worldcup-2026.json"),
  readJson("data/historical-squads.json"),
  readJson("data/team-difficulty.json"),
  readJson("data/roster-audit.json")
]);
const tierOf = name => Object.entries(difficulty.tiers || {}).find(([, names]) => names.includes(name))?.[0] || "niche";
const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const slug = name => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const verified = team => {
  const record = audit.teams?.[team.id];
  if (!record || record.status !== "verified") return false;
  if (record.tournament !== team.year || record.teamNameInDataset !== team.name ||
      !String(record.teamNameInFifaPdf || record.teamNameInPrimarySource || "").trim() || !/^\d{4}-\d{2}-\d{2}$/.test(record.reviewedAt || ""))
    throw new Error("Verified audit metadata is incomplete: " + team.id);
  if (!Array.isArray(record.players) || record.players.length !== (team.players || []).length)
    throw new Error("Verified audit row count mismatch: " + team.id);
  const keys = record.players.map(row => Number(row.number) + "|" + normalize(row.playerName));
  if (new Set(keys).size !== keys.length) throw new Error("Duplicate audit rows: " + team.id);
  for (const player of team.players || []) {
    const row = record.players.find(item => Number(item.number) === Number(player.number) && normalize(item.playerName) === normalize(player.name));
    const sources = [row?.primarySource || record.primarySource, row?.secondarySource || record.secondarySource];
    if (!row || !["matched","corrected"].includes(row.status) ||
        !isVerifiedPlayerSourceName(player, row, record) ||
        row.position !== player.position || (row.clubAtTournament ?? null) !== (player.club ?? null) ||
        !hasIndependentHttpsSources(sources))
      throw new Error("Verified audit has an unresolved or incomplete player row: " + team.id + " / " + player.name);
  }
  return true;
};

const allTeams = [];
for (const [year, teams] of Object.entries(historical.tournaments || {})) {
  for (const team of teams) allTeams.push({ ...team, year: Number(year) });
}
const grouped2026 = new Map();
for (const p of worldCup2026.players) {
  if (!grouped2026.has(p.team)) grouped2026.set(p.team, []);
  grouped2026.get(p.team).push({
    name: p.player || p.name,
    position: p.pos || p.position,
    club: p.club || null,
    number: Number(p.number),
    teamCode: p.fifa_code || p.teamCode
  });
}
for (const [name, players] of grouped2026) {
  allTeams.push({ id: slug(name) + "-2026", name, year: 2026, players });
}

const publicTeams = [];
const practiceTeams = [];
for (const team of allTeams) {
  const isAudited = verified(team);
  const players = [...(team.players || [])].map(player => ({ ...player })).sort((a, b) => Number(a.number) - Number(b.number));
  if (isAudited && players.length !== 26 && team.year === 2026)
    throw new Error("Verified 2026 team has unexpected roster size: " + team.id);
  publicTeams.push({
    id: team.id,
    name: team.name,
    year: team.year,
    teamDifficulty: team.teamDifficulty || tierOf(team.name),
    verified: isAudited,
    total: players.length,
    teamCode: team.teamCode || players[0]?.teamCode || null
  });
  practiceTeams.push({ id: team.id, players });
}
if (publicTeams.length !== 176) throw new Error("Expected 176 total squads, got " + publicTeams.length);
if (practiceTeams.length !== publicTeams.length) throw new Error("Every public squad must have a local roster.");
const localById = new Map(practiceTeams.map(team => [team.id, team]));
if (localById.size !== publicTeams.length) throw new Error("Duplicate or missing local roster IDs.");
for (const team of publicTeams) {
  const local = localById.get(team.id);
  if (!local || !Array.isArray(local.players) || local.players.length !== team.total || !team.total)
    throw new Error("Local roster is incomplete: " + team.id);
}

assignRosterRarities({ teams: practiceTeams }, { teams: publicTeams });
const raritySummary = summarizeRarityDistribution({ teams: practiceTeams }, { teams: publicTeams });
console.log("Verified unique-player rarity distribution (" + raritySummary.uniquePlayers + " players; " + raritySummary.appearances + " squad appearances):");
for (const tier of RARITY_TIERS) {
  const actual = raritySummary.percentages[tier];
  const target = RARITY_DISTRIBUTION_TARGET[tier];
  const delta = raritySummary.deviations[tier];
  console.log("  " + tier + ": " + raritySummary.counts[tier] + " (" + actual + "%; target " + target + "%; delta " + (delta > 0 ? "+" : "") + delta + " pp)");
}
const distributionDrift = RARITY_TIERS.filter(tier => Math.abs(raritySummary.deviations[tier]) > RARITY_DISTRIBUTION_REVIEW_TOLERANCE_PP);
if (distributionDrift.length) console.warn("Rarity distribution review recommended: " + distributionDrift.join(", ") + " exceed the 5 percentage-point guideline. Fame assignments remain player-specific; no quotas are applied.");

await rm("dist", { recursive: true, force: true });
await mkdir("dist/data", { recursive: true });
await cp("assets", "dist/assets", { recursive: true });
await cp("images", "dist/images", { recursive: true });
await cp("index.html", "dist/index.html");
await cp("manifest.webmanifest", "dist/manifest.webmanifest");
await cp("sw.js", "dist/sw.js");
await cp("data/daily-exclusions.json", "dist/data/daily-exclusions.json");
await cp("data/ATTRIBUTION.txt", "dist/data/ATTRIBUTION.txt");
await writeFile("dist/data/public-teams.json", JSON.stringify({ version: 1, teams: publicTeams }, null, 2) + "\n");
await writeFile("dist/data/practice-rosters.json", JSON.stringify({ version: 1, teams: practiceTeams }, null, 2) + "\n");

const verifiedIds = new Set(publicTeams.filter(t => t.verified).map(t => t.id));
if (practiceTeams.length !== publicTeams.length || practiceTeams.some(t => !verifiedIds.has(t.id) && !t.players.length)) throw new Error("Local roster package is incomplete.");
for (const path of ["dist/data/worldcup-2026.json", "dist/data/historical-squads.json", "dist/data/roster-audit.json"])
  try { await stat(path); throw new Error("Private source data leaked into public build: " + path); } catch (e) { if (e.code !== "ENOENT") throw e; }

console.log("Offline public build created: " + publicTeams.length + " teams with " + practiceTeams.reduce((sum, team) => sum + team.players.length, 0) + " local player records.");
