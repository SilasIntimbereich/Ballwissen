import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(path, "utf8");

test("home menu exposes every offline mode and utility screen", async () => {
  const html = await read("dist/index.html");
  const main = await read("dist/assets/js/main.js");
  const css = await read("dist/assets/css/styles.css");
  const modes = [...html.matchAll(/data-mode="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(modes, ["daily-common", "daily-niche", "daily-legendary", "easy", "hard"]);
  assert.match(html, /data-open-screen="stats"/);
  assert.match(html, /data-open-screen="settings"/);
  assert.match(html, /id="stats" class="screen"/);
  assert.match(html, /id="settings" class="screen"/);
  assert.match(html, /Fjelstul World Cup Database via DataHub/);
  assert.match(html, /48 of 48 teams/);
  const years = [...html.matchAll(/<option(?: selected)?>(\d{4})<\/option>/g)].map(match => Number(match[1]));
  assert.deepEqual(years, [2010, 2014, 2018, 2022, 2026]);
  assert.match(html, /Play offline after the first load/);
  assert.doesNotMatch(html, /assets\/js\/config\.js/);
  assert.match(html, /assets\/js\/menu\.js/);
  assert.match(main, /querySelectorAll\("\[data-mode\]"\)/);
  assert.doesNotMatch(main, /supabase|normalSessionId|normalHints/);
  assert.match(css, /\.shell\{[^}]*z-index:1/);
  assert.match(css, /\.stadium\{[^}]*z-index:0/);
  assert.match(css, /\.utility-grid\{display:grid/);
  assert.match(css, /button:focus-visible/);
  assert.ok(css.includes(".normal-grid .mode-card:nth-child(1)"));
  assert.ok(css.includes(".normal-grid .mode-card:nth-child(2)"));
  assert.ok(css.includes(".daily-grid .mode-card,.normal-grid .mode-card{grid-column:span 1!important}"));
  assert.ok(css.includes("h1 span{background:none;color:#f0c64a"));
  const manifest = JSON.parse(await read("dist/manifest.webmanifest"));
  assert.equal(manifest.name, "WORLD CUP BALL KNOWLEDGE");
  assert.equal(manifest.short_name, "WORLD CUP BALL");
  const appIcon = await read("dist/assets/icons/football-arcade.svg");
  assert.match(appIcon, /World Cup Ball Knowledge app icon/);
  assert.doesNotMatch(appIcon, />FA</);
  const serviceWorker = await read("dist/sw.js");
  assert.match(serviceWorker, /\.\/assets\/js\/menu\.js/);
  assert.match(serviceWorker, /ATTRIBUTION\.txt/);
});

test("public build includes a complete local roster for every tournament team", async () => {
  const publicData = JSON.parse(await read("dist/data/public-teams.json"));
  const localData = JSON.parse(await read("dist/data/practice-rosters.json"));
  assert.equal(publicData.teams.length, 176);
  assert.equal(new Set(publicData.teams.map(team => team.id)).size, 176);
  assert.equal(localData.teams.length, publicData.teams.length);
  const localById = new Map(localData.teams.map(team => [team.id, team]));
  assert.equal(localById.size, publicData.teams.length);
  for (const team of publicData.teams) {
    const local = localById.get(team.id);
    assert.ok(local, "missing local roster: " + team.id);
    assert.equal(local.players.length, team.total, "wrong roster size: " + team.id);
    assert.ok(local.players.length > 0, "empty local roster: " + team.id);
    assert.ok(["common","niche","legendary"].includes(team.teamDifficulty), "missing difficulty: "+team.id);
  }
  const exclusions = JSON.parse(await read("dist/data/daily-exclusions.json"));
  assert.equal(exclusions.teams.length, 31);
  assert.equal(new Set(exclusions.teams.map(team => team.id)).size, 31);
  const excludedIds = new Set(exclusions.teams.map(team => team.id));
  const eligibleDailyTeams = publicData.teams.filter(team => !excludedIds.has(team.id) && localById.has(team.id));
  assert.ok(eligibleDailyTeams.length >= 3, "offline Daily needs at least three eligible squads");
});

test("normal gameplay is local, input-enabled and handles every end state", async () => {
  const main = await read("dist/assets/js/main.js");
  const css = await read("dist/assets/css/styles.css");
  assert.match(main, /\$\("#guess-form"\)\.addEventListener\("submit"/);
  assert.match(main, /async function finish\(giveUp,completed=false\)/);
  assert.match(main, /Perfect run! You found every player\./);
  assert.match(main, /Every squad member is now revealed\./);
  assert.match(main, /roundState=createRound\(team\.players\)/);
  assert.match(main, /Local practice round · unranked/);
  assert.match(main, /function enableGuessControls\(\)/);
  assert.match(main, /input\.removeAttribute\("disabled"\)/);
  assert.match(main, /button\.removeAttribute\("disabled"\)/);
  assert.match(main, /if\(practiceOnly\)\{deadlineAt=0;const timer=\$\("#timer"\);timer\.textContent="∞";timer\.classList\.remove\("timer-warning","timer-critical"\);timer\.setAttribute\("aria-label","Practice mode, no time limit"\);return;\}/);
  assert.match(main, /deadlineAt=Date\.now\(\)\+seconds\*1000/);
  assert.match(main, /document\.addEventListener\("visibilitychange"/);
  assert.match(main, /ACCURACY · /);
  assert.match(main, /PRACTICE · NO TIMER/);
  assert.doesNotMatch(main, /supabase|normalSessionId|normalHints/);
  assert.ok(css.includes("Gameplay usability fix: keep the revealed roster visible"));
  assert.match(css, /\.result\{\s*position:relative/);
});

test("Daily modes are local, stable, tier-specific and respect exclusions", async () => {
  const main = await read("dist/assets/js/main.js");
  const data = await read("dist/assets/js/data.js");
  const sw = await read("dist/sw.js");
  assert.match(data, /dailyExclusions=new Set/);
  assert.match(main, /DAILY · /);
  assert.match(main, /Local unranked challenge with three squads from this tier/);
  assert.match(main, /function dailyRandom\(tier\)/);
  assert.match(main, /const random=dailyRandom\(tier\)/);
  assert.match(main, /dailyState=\{mode:modeName,teams,current:1,score:0,total:0,finalShown:false,recorded:false,results:\[\]\}/);
  assert.match(main, /function recordDailyResultOnce\(\)/);
  assert.match(main, /if\(dailyState\.current>=dailyState\.teams\.length\)recordDailyResultOnce\(\)/);
  assert.match(main, /dailyState\.recorded\|\|!dailyState\.total/);
  assert.match(main, /submitGuess\(roundState,value,matches\)/);
  assert.match(main, /All three squads and their players are revealed/);
  assert.match(main, /!dailyExclusions\.has\(item\.id\)/);
  assert.match(main, /startDailyTeam\(1\)/);
  assert.match(main, /VIEW FINAL RESULTS/);
  assert.doesNotMatch(main, /demoFallback|MIXED TEST POOL/);
  assert.match(sw, /daily-exclusions\.json/);
});

test("local stats update from completed results and settings persist locally", async () => {
  const main = await read("dist/assets/js/main.js");
  const menu = await read("dist/assets/js/menu.js");
  assert.match(main, /football-arcade:result/);
  assert.match(main, /recordLocalResult\(dailyState\.score,dailyState\.total\)/);
  assert.match(menu, /football-arcade:result/);
  assert.match(menu, /Local unranked results on this device/);
  assert.match(menu, /stats\.played \+= 1/);
  assert.match(menu, /clear-local-stats/);
  assert.match(menu, /SETTINGS_KEY/);
  assert.match(menu, /compact-ui/);
  assert.match(menu, /reduce-motion/);
});


test("home menu uses the supplied World Cup trophy PNG", async () => {
  const homeMenu = await read("dist/assets/css/home-menu.css");
  const baseStyles = await read("dist/assets/css/styles.css");
  const serviceWorker = await read("dist/sw.js");
  const trophy = await readFile("dist/images/world-cup-trophy.png");
  assert.match(homeMenu, /world-cup-trophy\.png/);
  assert.doesNotMatch(homeMenu, /world-cup-trophy-pixel\.svg/);
  assert.match(baseStyles, /world-cup-trophy\.png/);
  assert.doesNotMatch(baseStyles, /world-cup-trophy-pixel\.svg/);
  assert.match(homeMenu, /mix-blend-mode:normal/);
  assert.match(serviceWorker, /world-cup-trophy\.png/);
  assert.match(serviceWorker, /football-arcade-v[0-9]+-[a-z0-9-]+/);
  assert.equal(trophy.toString("ascii", 1, 4), "PNG");
  assert.equal(trophy.readUInt32BE(16), 1024);
  assert.equal(trophy.readUInt32BE(20), 1536);
  assert.equal(trophy[24], 8, "trophy PNG must retain 8-bit channel depth");
  assert.equal(trophy[25], 6, "trophy PNG must use RGBA color with per-pixel alpha transparency");
  assert.ok(homeMenu.includes("width:clamp(150px,38vw,190px)!important"));
  assert.match(homeMenu, /background-size:auto 100%/);
  assert.ok(homeMenu.includes("width:clamp(220px,30vh,330px)!important"));
});
