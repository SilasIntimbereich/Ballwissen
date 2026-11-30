import test from "node:test";
import assert from "node:assert/strict";
import {readFile,access} from "node:fs/promises";
import {assignRosterRarities,summarizeRarityDistribution,RARITY_DISTRIBUTION_TARGET,RARITY_TIERS,RARITY_DISTRIBUTION_REVIEW_TOLERANCE_PP} from "../assets/js/rarity.js";

const publicData=JSON.parse(await readFile("dist/data/public-teams.json","utf8"));
const localData=JSON.parse(await readFile("dist/data/practice-rosters.json","utf8"));
const localById=new Map(localData.teams.map(team=>[team.id,team]));
const allowed=new Set(["Common","Rare","Niche","Legendary","Ball Knowledge"]);

test("public build contains metadata for all 240 tournament squads",()=>{
 assert.equal(publicData.teams.length,240);
 assert.equal(new Set(publicData.teams.map(team=>team.id)).size,240);
});

test("all 240 squads have complete local rosters for unranked offline gameplay",()=>{
 assert.equal(localData.teams.length,240);
 assert.equal(localById.size,240);
 for(const team of publicData.teams){
  const local=localById.get(team.id);
  assert.ok(local,"Missing local roster: "+team.id);
  assert.equal(local.players.length,team.total,"Incorrect roster size: "+team.id);
  assert.ok(local.players.length>0,"Empty roster: "+team.id);
 }
});

test("public build includes complete data attribution and license notes",async()=>{
 const attribution=await readFile("dist/data/ATTRIBUTION.txt","utf8");
 assert.match(attribution,/CC BY-SA 4\.0/);
 assert.match(attribution,/OpenFootball/);
 assert.match(attribution,/answer rosters in dist\/data\/practice-rosters\.json/);
});

test("raw source roster files are absent from the public deployment",async()=>{
 for(const path of ["dist/data/worldcup-2026.json","dist/data/historical-squads.json","dist/data/roster-audit.json"]){
  await assert.rejects(access(path));
 }
});

test("only independently verified players receive rarity assignments",()=>{
 let verifiedTeams=0,verifiedPlayers=0,unverifiedPlayers=0;
 for(const team of publicData.teams){
  const local=localById.get(team.id);
  if(team.verified){
   verifiedTeams++;
   verifiedPlayers+=local.players.length;
   for(const player of local.players){
    assert.ok(allowed.has(player.rarity),"Verified player has no valid rarity: "+team.id+" / "+player.name);
   }
  }else{
   unverifiedPlayers+=local.players.length;
   for(const player of local.players){
    assert.equal(player.rarity,undefined,"Unverified player was assigned a rarity: "+team.id+" / "+player.name);
   }
  }
 }
 assert.ok(verifiedTeams>0);
 assert.ok(verifiedPlayers>0);
 assert.ok(unverifiedPlayers>0);
 assert.equal(localData.teams.reduce((sum,team)=>sum+team.players.length,0),5759);
});

test("rarity rebuild is deterministic and does not alter unverified squads",()=>{
 const generated=structuredClone(localData);
 const beforeUnverified=new Map(generated.teams
  .filter(team=>publicData.teams.find(meta=>meta.id===team.id)?.verified!==true)
  .map(team=>[team.id,JSON.stringify(team.players)]));
 assignRosterRarities(generated,publicData);
 for(const team of generated.teams){
  const verified=publicData.teams.find(meta=>meta.id===team.id)?.verified===true;
  if(!verified)assert.equal(JSON.stringify(team.players),beforeUnverified.get(team.id));
  else for(const player of team.players)assert.ok(allowed.has(player.rarity));
 }
 const first=new Map(generated.teams.map(team=>[team.id,team.players.map(player=>player.rarity)]));
 assignRosterRarities(generated,publicData);
 for(const team of generated.teams){
  assert.deepEqual(team.players.map(player=>player.rarity),first.get(team.id),team.id+" rarity must be deterministic");
 }
 const france=generated.teams.find(team=>team.id==="france-2018");
 const famousFrancePlayers=["Hugo Lloris","Raphaël Varane","Paul Pogba","Antoine Griezmann","Olivier Giroud","Kylian Mbappé","Ousmane Dembélé","N'Golo Kanté"];
 for(const name of famousFrancePlayers){
  assert.equal(france.players.find(player=>player.name===name)?.rarity,"Common",name+" must remain Common");
 }
 assert.equal(france.players.find(player=>player.name==="Steve Mandanda")?.rarity,"Niche");
});


test("verified unique-player rarity distribution stays within the review guideline",()=>{
 const summary=summarizeRarityDistribution(localData,publicData);
 assert.ok(summary.uniquePlayers>0);
 assert.ok(summary.appearances>=summary.uniquePlayers);
 assert.equal(RARITY_TIERS.reduce((sum,tier)=>sum+RARITY_DISTRIBUTION_TARGET[tier],0),100);
 for(const tier of RARITY_TIERS){
  assert.ok(Math.abs(summary.deviations[tier])<=RARITY_DISTRIBUTION_REVIEW_TOLERANCE_PP,
   tier+" distribution drift: "+summary.percentages[tier]+"% vs "+RARITY_DISTRIBUTION_TARGET[tier]+"% target");
 }
});


test("release documentation matches independently verified squad coverage and fame-only rarity",async()=>{
 const verifiedByYear=new Map();
 for(const team of publicData.teams){
  if(team.verified)verifiedByYear.set(team.year,(verifiedByYear.get(team.year)||0)+1);
 }
 const historicalVerified=[2002,2006,2010,2014,2018,2022].reduce((sum,year)=>sum+(verifiedByYear.get(year)||0),0);
 assert.equal(verifiedByYear.get(2026)||0,48,"All 48 2026 teams must remain independently verified");
 assert.equal(historicalVerified,72,"Historical verified-team coverage must include 70 teams from 2006–2022 and two fully audited 2002 teams");
 assert.equal(verifiedByYear.get(2002)||0,2,"Exactly two 2002 teams pass the complete player-level verification gate");
 const [readme,rosterAudit,dataSources,setup,roadmap]=await Promise.all([
  readFile("README.md","utf8"),
  readFile("docs/ROSTER_AUDIT.md","utf8"),
  readFile("docs/DATA_SOURCES.md","utf8"),
  readFile("docs/SETUP.md","utf8"),
  readFile("docs/ROADMAP.md","utf8")
 ]);
 assert.match(readme,/All 48 teams have been independently reviewed/);
 assert.match(readme,/70 of 160 teams as fully audited/);
 assert.match(readme,/That brings the historical total to 72 fully verified squads/);
 assert.match(rosterAudit,/\*\*72 historical teams are fully audited\*\*/);
 assert.match(rosterAudit,/120 of 240 squads/);
 assert.match(rosterAudit,/remaining 120 historical squads/);
 assert.match(rosterAudit,/2\/32 fully audited \(England and France\)/);
 assert.match(readme,/England and France also passed the complete independent player, position and tournament-club checks/);
 assert.match(dataSources,/All 48 teams have complete 26-player audits/);
 assert.match(dataSources,/does not use shirt number, position, team difficulty, squad difficulty or World Cup appearance count/);
 assert.match(setup,/All 48 teams have complete player-level review/);
 assert.match(roadmap,/All 48 teams in the 2026 snapshot have complete player-level review/);
 const combined=[readme,rosterAudit,dataSources,setup,roadmap].join("\n");
 assert.doesNotMatch(combined,/20 teams have (?:been independently reviewed|complete player-level review|complete)/i);
 assert.doesNotMatch(combined,/44 historical teams are fully audited|148 historical squads|0\/32 fully audited/);
 assert.doesNotMatch(dataSources,/Players appearing in three or more distinct World Cup squad editions/);
});
