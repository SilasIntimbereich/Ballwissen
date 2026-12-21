import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const readJson = async path => JSON.parse(await readFile(path, "utf8"));
const readText = path => readFile(path, "utf8");

test("active historical roster data contains only supported editions", async () => {
  const active = await readJson("data/historical-squads.json");
  assert.deepEqual(Object.keys(active.tournaments).sort(), ["2010", "2014", "2018", "2022"]);
  for (const [year, teams] of Object.entries(active.tournaments)) {
    assert.equal(teams.length, 32, year + " must contain 32 teams");
    assert.ok(teams.every(team => Number(team.year) === Number(year)));
  }
});

test("2002 and 2006 squad data is retained in the archive, not active data", async () => {
  const active = await readJson("data/historical-squads.json");
  const archive = await readJson("data/archive/world-cup-2002-2006.json");
  assert.deepEqual(Object.keys(archive.tournaments).sort(), ["2002", "2006"]);
  for (const year of ["2002", "2006"]) {
    assert.equal(archive.tournaments[year].length, 32, year + " archive must contain 32 teams");
    assert.equal(
      archive.tournaments[year].reduce((sum, team) => sum + team.players.length, 0),
      736,
      year + " archive must retain all 736 source-listed players"
    );
    assert.equal(active.tournaments[year], undefined, year + " must not be active");
  }
  const audit = await readJson("data/archive/roster-audit-2002-2006.json");
  assert.equal(Object.keys(audit.teams).length, 34, "archived audit ledger must retain all 34 existing entries");
});

test("database cleanup removes even unplayed attempts tied to unsupported Daily schedules", async () => {
  const sql = await readText("supabase/migrations/202612190001_supported_tournament_cleanup.sql");
  assert.match(sql, /delete\s+from\s+public\.daily_attempts\s+a/i);
  assert.ok(sql.includes("from public.daily_challenges d"));
  assert.match(sql, /d\.challenge_date\s*=\s*a\.challenge_date/i);
  assert.match(sql, /d\.mode\s*=\s*a\.mode/i);
  assert.match(sql, /delete\s+from\s+public\.daily_attempt_teams/i);
  assert.ok(sql.indexOf("delete from public.daily_attempts") < sql.indexOf("delete from public.daily_challenges"));
  assert.ok(sql.indexOf("delete from public.daily_challenges") < sql.indexOf("delete from public.arcade_teams"));
});

test("historical audit workflow is read-only and cannot push to main or PR branches", async () => {
  const workflow = await readText(".github/workflows/audit-historical-squads.yml");
  assert.match(workflow, /permissions:\s+contents:\s+read/);
  assert.doesNotMatch(workflow, /contents:\s+write/);
  assert.doesNotMatch(workflow, /git\s+push/);
  assert.doesNotMatch(workflow, /git\s+commit/);
});

test("2026 FIFA audit workflow is read-only and publishes reports as artifacts", async () => {
  const workflow = await readText(".github/workflows/audit-2026-squads.yml");
  assert.match(workflow, /permissions:\s+contents:\s+read/);
  assert.doesNotMatch(workflow, /contents:\s+write/);
  assert.doesNotMatch(workflow, /git\s+push/);
  assert.doesNotMatch(workflow, /git\s+commit/);
  assert.match(workflow, /actions\/upload-artifact@/);
});

test("both Cloudflare Workers have explicit build and deploy commands", async () => {
  const pkg = await readJson("package.json");
  assert.equal(pkg.scripts["deploy:ballwissen"], "npm run build && wrangler deploy --config wrangler.ballwissen.jsonc");
  assert.equal(pkg.scripts["deploy:ballwissenwc"], "npm run build && wrangler deploy --config wrangler.ballwissenwc.jsonc");
  assert.equal(pkg.scripts["preview:ballwissen"], "npm run build && wrangler preview --config wrangler.ballwissen.jsonc");
  assert.equal(pkg.scripts["preview:ballwissenwc"], "npm run build && wrangler preview --config wrangler.ballwissenwc.jsonc");
  for (const [path, workerName] of [
    ["wrangler.ballwissen.jsonc", "ballwissen"],
    ["wrangler.ballwissenwc.jsonc", "ballwissenwc"]
  ]) {
    const config = await readText(path);
    assert.match(config, new RegExp('"name"\\s*:\\s*"' + workerName + '"'));
    assert.match(config, /"assets"\s*:\s*\{[^}]*"directory"\s*:\s*".\/dist"/s);
  }
});
