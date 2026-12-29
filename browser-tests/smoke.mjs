import assert from "node:assert/strict";
import {createServer} from "node:http";
import {mkdir,readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium,webkit} from "playwright";

const root=resolve("dist");
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".svg":"image/svg+xml",".webmanifest":"application/manifest+json"};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url||"/","http://127.0.0.1");
  const requested=url.pathname==="/"?"/index.html":decodeURIComponent(url.pathname);
  const file=resolve(root,"."+requested);
  if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
  const body=await readFile(file);
  res.writeHead(200,{"content-type":mime[extname(file)]||"application/octet-stream","cache-control":"no-store"});
  res.end(body);
 }catch{res.writeHead(404,{"content-type":"text/plain"});res.end("Not found");}
});
await new Promise(done=>server.listen(0,"127.0.0.1",done));
const origin="http://127.0.0.1:"+server.address().port;
await mkdir("artifacts",{recursive:true});
const chooseMode=async(page,mode)=>{
 const menu=mode.startsWith("daily-")?"daily":"practice";
 await page.locator('[data-menu-toggle="'+menu+'"]').click();
 await page.locator('[data-mode="'+mode+'"]').click();
};
let currentStage="browser startup";
const setStage=name=>{currentStage=name;console.log("\n[browser-smoke] START "+name);};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
let webkitBrowser;
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
 context.setDefaultTimeout(15000);context.setDefaultNavigationTimeout(15000);
 setStage("mobile menu, navigation and core gameplay");
 const page=await context.newPage();
 const errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 await page.goto(origin,{waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await page.evaluate(()=>document.fonts.ready);
 await page.screenshot({path:"artifacts/home-mobile.png",fullPage:true});
 // Check the three animated crowd layers and the two minimal utility shortcuts.
 assert.equal(await page.locator(".corner-flag").count(),2,"the far end of the pitch must have two corner flags");
 assert.ok(await page.locator(".corner-flag").first().evaluate(el=>getComputedStyle(el,":after").clipPath.includes("polygon")),"corner flags must keep their pixel-triangle shape");
 assert.equal(await page.locator(".crowd-wave-art").count(),3,"the far stand and both side stands must each render the crowd wave");
 const fieldSvg=await page.evaluate(async()=>await (await fetch("./images/stadium-scene-phone.svg")).text());
 const fieldStructure=await page.evaluate(svg=>{
  const doc=new DOMParser().parseFromString(svg,"image/svg+xml");
  const markings=[...doc.querySelectorAll("#field-markings path")].map(path=>({id:path.id,d:path.getAttribute("d")}));
  const mainRows=[...doc.querySelectorAll("#main-stand-crowd .main-crowd-row")].map(row=>Number(row.getAttribute("data-scale")));
  const sideRows=[...doc.querySelectorAll("#side-stand-crowd .side-crowd-row")].map(row=>Number(row.getAttribute("data-scale")));
  return {markings,fanCount:doc.querySelectorAll(".stand-fan").length,flagCount:doc.querySelectorAll("#winner-flags .winner-flag").length,mainRows,sideRows,clips:["mainStandClip","leftStandClip","rightStandClip"].every(id=>doc.querySelector("#"+id))};
 },fieldSvg);
 const fieldMarkings=fieldStructure.markings;
 assert.equal(fieldMarkings.length,5,"the phone stadium artwork must contain exactly five deliberate pitch-marking paths");
 assert.deepEqual(fieldMarkings.map(path=>path.id),["far-goal-line","penalty-area","six-yard-box","near-halfway-circle","pitch-touchlines"],"field markings must be explicit and consistently named");
 assert.equal(fieldMarkings.filter(path=>path.id==="penalty-area").length,1);
 assert.equal(fieldMarkings.find(path=>path.id==="penalty-area").d.endsWith("Z"),true,"the penalty area must be a closed shape");
 assert.equal(fieldMarkings.find(path=>path.id==="six-yard-box").d.endsWith("Z"),true,"the six-yard box must be a closed shape");
 assert.equal(fieldMarkings.find(path=>path.id==="pitch-touchlines").d.includes("V1600"),false,"touchlines must be two straight perspective edges, not a centre line");
 assert.ok(fieldStructure.fanCount>=400,"the far and side stands must contain a dense, individually drawn crowd");
 assert.equal(fieldStructure.flagCount,15,"winner flags must span the roofline as a single aligned row");
 const mainRows=fieldStructure.mainRows;
 assert.equal(mainRows.length,11,"the main stand must have eleven perspective-scaled spectator rows");
 assert.ok(mainRows.every((scale,index)=>index===0||scale>mainRows[index-1]),"main-stand spectators must grow toward the pitch");
 const sideRows=fieldStructure.sideRows;
 assert.equal(sideRows.length,11,"the side stand must have eleven perspective-scaled spectator rows");
 assert.ok(sideRows.every((scale,index)=>index===0||scale>sideRows[index-1]),"side-stand spectators must grow toward the camera");
 assert.equal(fieldStructure.clips,true,"all three stand sections must have independent perspective boundaries");

 const sideGeometry=await page.locator(".side-stand-left").boundingBox();
 assert.ok(sideGeometry.width>=page.viewportSize().width*.35,"left side stand must occupy the pitch-side stadium space");
 assert.ok(await page.locator(".stands picture>.crowd-wave-far").evaluate(el=>el.getAttribute("src").includes("stadium-crowd-wave.svg")),"the far stand must use its dedicated spectator rows");

 await page.locator(".crowd-wave-art").evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
 assert.equal(await page.locator(".crowd-wave-art").evaluateAll(images=>images.every(image=>image.naturalWidth>0)),true,"all crowd-wave artwork must load");
 const waveMarkup=await page.evaluate(async()=>await (await fetch("./images/stadium-crowd-wave.svg")).text());
 assert.equal((waveMarkup.match(/<animateTransform/g)||[]).length,240,"the far stand must contain 240 independently timed pixel spectators");
 const sideWaveMarkup=await page.evaluate(async()=>await (await fetch("./images/stadium-side-crowd-wave.svg")).text());
 assert.equal((sideWaveMarkup.match(/<animateTransform/g)||[]).length,156,"each side stand must contain 96 independently timed pixel spectators");
 assert.equal((waveMarkup.match(/<animate attributeName="visibility"/g)||[]).length,480,"far-stand spectators must switch between seated and raised-arm poses");
 assert.equal((sideWaveMarkup.match(/<animate attributeName="visibility"/g)||[]).length,312,"side-stand spectators must switch between seated and raised-arm poses");
 const mainWavePhases=[...waveMarkup.matchAll(/begin="(-?[0-9.]+)s"/g)].map(match=>match[1]);
 const sideWavePhases=[...sideWaveMarkup.matchAll(/begin="(-?[0-9.]+)s"/g)].map(match=>match[1]);
 const mainJumpPhases=[...waveMarkup.matchAll(/<animateTransform[^>]*begin="(-?[0-9.]+)s"/g)].map(match=>Number(match[1]));
 const sideJumpPhases=[...sideWaveMarkup.matchAll(/<animateTransform[^>]*begin="(-?[0-9.]+)s"/g)].map(match=>Number(match[1]));
 assert.ok(Math.max(...mainJumpPhases)<2.4,"the full far-stand wave must complete its stagger within one animation loop");
 assert.ok(Math.max(...sideJumpPhases)<2.4,"the side-stand wave must complete its stagger within one animation loop");
 for(let row=0;row<10;row++){
  const farRow=mainJumpPhases.slice(row*24,(row+1)*24);
  assert.ok(farRow.every((phase,index)=>index===0||phase>farRow[index-1]),"far-stand wave timing must move from left to right");
 }
 for(let row=0;row<26;row++){
  const sideRow=sideJumpPhases.slice(row*6,(row+1)*6);
  assert.ok(sideRow.every((phase,index)=>index===0||phase>sideRow[index-1]),"side-stand wave timing must move from left to right");
 }
 assert.ok(new Set(mainWavePhases).size>=24,"the far-stand La Ola must have staggered timing across the row");
 assert.ok(new Set(sideWavePhases).size>=6,"the side-stand La Ola must have staggered timing across the row");
 const reducedMotionVisibility=await page.evaluate(()=>{document.body.classList.add("reduce-motion");const value=getComputedStyle(document.querySelector(".crowd-wave-art")).visibility;document.body.classList.remove("reduce-motion");return value;});
 assert.equal(reducedMotionVisibility,"hidden","the crowd animation must respect the in-game reduced-motion setting");
 const utilityButtons=page.locator(".future-main");
 assert.equal(await utilityButtons.count(),2,"leaderboard and album must remain two icon-only shortcuts");
 for(let i=0;i<2;i++){
  const button=utilityButtons.nth(i);
  assert.equal(await button.locator("span").evaluate(el=>getComputedStyle(el).display),"none","utility shortcut labels must stay hidden");
  const style=await button.evaluate(el=>{const s=getComputedStyle(el);return {background:s.backgroundColor,border:s.borderTopWidth,shadow:s.boxShadow};});
  assert.equal(style.background,"rgba(0, 0, 0, 0)","utility shortcuts must have no tile background");
  assert.equal(style.border,"0px","utility shortcuts must have no frame");
  assert.equal(style.shadow,"none","utility shortcuts must have no tile shadow");
 }
 const primaryBorder=await page.locator(".daily-main").evaluate(el=>({width:getComputedStyle(el).borderTopWidth,shape:getComputedStyle(el).clipPath}));
 assert.equal(primaryBorder.width,"4px","primary menu buttons must retain their thick continuous frame");
 assert.ok(primaryBorder.shape.includes("polygon"),"primary menu buttons must retain stepped pixel corners");
 const subChoiceShape=await page.locator("#daily-choices .mode-card").first().evaluate(el=>getComputedStyle(el).clipPath);
 const utilityShape=await page.locator("#home .utility-card").first().evaluate(el=>getComputedStyle(el).clipPath);
 assert.ok(subChoiceShape.includes("polygon"),"Daily difficulty buttons must use stepped pixel corners");
 const difficultyLabelSize=await page.locator("#daily-choices .mode-card strong").first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
 assert.ok(difficultyLabelSize>=13,"Daily and Practice difficulty labels must remain readable on mobile");
 assert.ok(utilityShape.includes("polygon"),"statistics and settings buttons must use stepped pixel corners");
 assert.equal(await page.locator(".data-sources").evaluate(el=>el.open),false,"source credits must start collapsed to keep the menu compact");
 assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=window.innerHeight+1),"the home menu must fit on one 390x844 mobile viewport without vertical scrolling");
 await page.locator(".data-sources summary").click();
 assert.equal(await page.locator(".data-sources").evaluate(el=>el.open),true,"source credits must expand on demand");
 await page.locator(".data-sources summary").click();
 const dailyToggle=page.locator('[data-menu-toggle="daily"]');
 const practiceToggle=page.locator('[data-menu-toggle="practice"]');
 await dailyToggle.click();
 assert.equal(await dailyToggle.getAttribute("aria-expanded"),"true","Daily toggle must expose its expanded state");
 assert.equal(await page.locator("#daily-choices").isVisible(),true,"Daily choices must open on tap");
 await page.screenshot({path:"artifacts/home-mobile-daily-open.png",fullPage:true});
 await practiceToggle.click();
 assert.equal(await dailyToggle.getAttribute("aria-expanded"),"false","Opening Practice must close Daily");
 assert.equal(await page.locator("#daily-choices").isVisible(),false);
 assert.equal(await practiceToggle.getAttribute("aria-expanded"),"true");
 assert.equal(await page.locator("#practice-choices").isVisible(),true,"Practice choices must open on tap");
 await practiceToggle.click();
 assert.equal(await practiceToggle.getAttribute("aria-expanded"),"false","Tapping an open menu must close it");
 assert.equal(await page.locator("#practice-choices").isVisible(),false);
 const tileBackgrounds=await page.locator(".mode-card").evaluateAll(cards=>cards.map(card=>getComputedStyle(card).backgroundImage));
 assert.ok(tileBackgrounds.every(value=>value==="none"),"menu mode tiles must use flat colours, not gradients");
 assert.equal(await page.locator("[data-mode]").count(),5,"the home menu must expose only the five retained game modes");
 assert.equal(await page.locator("[data-mode^='daily-']:not(:disabled)").count(),3);
 for(const [year,count] of [[2010,32],[2014,32],[2018,32],[2022,32],[2026,48]]){
  await chooseMode(page,"easy");
  await page.locator("#year").selectOption(String(year));
  assert.equal(await page.locator(".team-button").count(),count,year+" must expose every team");
  await page.locator("#select [data-back]").click();
 }
 const openTeam=async(mode,year,name)=>{
  await chooseMode(page,mode);
  await page.locator("#year").selectOption(String(year));
  await page.locator("#team-grid .team-button").getByText(name,{exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll(".player-card").length>0);
 };
 const giveUp=async()=>{
  await page.locator("#give-up").click();
  await page.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
 };
 const assertRarityBurst=async()=>{
  const alert=page.locator("#rarity-alert");
  const classes=await alert.getAttribute("class");
  const counts={"rarity-common":6,"rarity-rare":12,"rarity-niche":24,"rarity-legendary":48,"rarity-ball-knowledge":80};
  const tier=Object.keys(counts).find(name=>classes.includes(name));
  assert.ok(tier,"every accepted player must have a recognised rarity class");
  assert.equal(await alert.locator(".rarity-burst").getAttribute("data-rarity"),tier==="rarity-ball-knowledge"?"Ball Knowledge":tier.slice(7).replace(/^./,letter=>letter.toUpperCase()));
  assert.equal(await alert.locator(".rarity-burst i").count(),counts[tier],"particle count must scale sharply with player rarity");
 };
 await openTeam("easy",2018,"France");
 assert.equal((await page.locator("#game-mode").textContent()).trim(),"PRACTICE EASY","the Easy submenu must be labelled as Practice Easy in-game");
 assert.equal((await page.locator("#game-team > span:last-child").textContent()).trim(),"France");
 assert.equal((await page.locator("#game-team > .pixel-flag").count()),1,"team headers must show the country flag separately from the accessible name");
 assert.match((await page.locator("#game-tournament").textContent()).trim(),/WORLD CUP 2018/);
 assert.equal(await page.locator(".player-card").count(),23);
 assert.equal(await page.locator("#guess").isEnabled(),true);
 await page.locator("#guess").fill("Mbappe");await page.locator("#guess").press("Enter");
 await page.waitForFunction(()=>document.querySelector("#score").textContent==="1");
 assert.ok(await page.locator(".player-card.found .player-rarity").count()===1,"found players must show their rarity label");
 assert.ok(["COMMON","RARE","NICHE","LEGENDARY","BALL KNOWLEDGE"].includes((await page.locator(".player-card.found .player-rarity").textContent()).trim()));
 assert.equal(await page.locator("#rarity-alert").isVisible(),true,"the top reveal ticker must appear after a correct guess");
 await assertRarityBurst();
 assert.match(await page.locator("#rarity-alert").textContent(),/Kylian Mbappé/);
 await page.locator("#guess").fill("Giroud");await page.locator("#guess").press("Enter");
 await page.waitForFunction(()=>document.querySelector("#score").textContent==="2");
 await assertRarityBurst();
 // Regression: the input must remain usable for a full sequence of guesses.
 for(const [name,expected] of [
  ["Griezman","3"],["Llrois","4"],["Varane","5"],
  ["Umtiti","6"],["Pavard","7"],["Pogba","8"],["Kante","9"],["Matuidi","10"]
 ]){
  await page.locator("#guess").fill(name);
  await page.locator("#guess").press("Enter");
  await page.waitForFunction(value=>document.querySelector("#score").textContent===value,expected);
  await assertRarityBurst();
  assert.equal(await page.locator("#guess").isEnabled(),true,"input must remain enabled after each accepted guess");
  assert.equal(await page.locator("#guess").inputValue(),"","input should clear after a correct guess");
 }
 await page.locator("#guess").fill("Mbappe");await page.locator("#guess").press("Enter");
 assert.match(await page.locator("#feedback").textContent(),/Already found/);
 await page.locator("#guess").fill("not a player");await page.locator("#guess").press("Enter");
 assert.match(await page.locator("#feedback").textContent(),/Not in this squad/);
 assert.equal(await page.locator("#guess").inputValue(),"","rejected guesses should leave the input ready for the next attempt");
 assert.equal(await page.locator("#guess").isEnabled(),true,"rejected guesses must not lock the input");
 await giveUp();
 assert.equal((await page.locator("#result-score").textContent()).trim(),"10 / 23");
 assert.equal(await page.locator(".player-card.missed").count(),13);
 assert.equal(await page.locator(".player-card .player-rarity").count(),23,"every revealed player must display a rarity");
 await page.locator("#result-home").click();
 await page.locator('[data-open-screen="stats"]').click();
 assert.equal((await page.locator("#local-played").textContent()).trim(),"1");
 assert.equal((await page.locator("#local-found").textContent()).trim(),"10");
 assert.equal((await page.locator("#local-best").textContent()).trim(),"43%");
 await page.locator("#stats [data-back]").click();
 await openTeam("hard",2018,"Argentina");
 assert.equal((await page.locator("#game-mode").textContent()).trim(),"PRACTICE HARD","the Hard submenu must be labelled as Practice Hard in-game");
 assert.equal((await page.locator(".player-hint").first().textContent()).trim(),"HIDDEN PLAYER");
 await page.locator("#guess").fill("Messi");await page.locator("#guess").press("Enter");
 await page.waitForFunction(()=>document.querySelector(".player-card.found .player-name")?.textContent==="Lionel Messi");
 assert.equal((await page.locator(".player-card.found .player-hint").textContent()).trim(),"FOUND");
 await giveUp();await page.locator("#result-home").click();
  assert.equal(await page.locator('[data-mode="practice"]').count(),0,"Practice must stay hidden from the home menu");
assert.equal(await page.locator('[data-mode="tournament"]').count(),0,"Challenge must stay hidden from the home menu");
 const dailyStart=async tier=>{
  await chooseMode(page,"daily-"+tier);
  await page.waitForFunction(()=>document.querySelector("#game").classList.contains("active"));
  assert.ok(await page.locator(".player-card").count()>0,"Daily must load a squad");
 };
 await dailyStart("common");
 const dailyFirstTeam=(await page.locator("#game-team > span:last-child").textContent()).trim();
 assert.ok(dailyFirstTeam.length>0,"Daily Common must keep the selected team name visible");
 const dailyMeta=(await page.locator("#game-tournament").textContent()).trim();
 assert.ok(dailyMeta.startsWith("WORLD CUP "),"Daily must display the World Cup year");
 assert.ok(dailyMeta.includes(" · DAILY COMMON · 1/3"),"Daily must display its tier and round");
 assert.notEqual((await page.locator(".player-hint").first().textContent()).trim(),"HIDDEN PLAYER");
 for(let round=0;round<3;round++){
  const teamName=(await page.locator("#game-team > span:last-child").textContent()).trim();
  if(round===0){
   const teamId=(await page.locator(".player-card").first().getAttribute("data-player-id")).split(":")[0];
   const playerNames=await page.evaluate(async id=>{
    const data=await fetch("./data/practice-rosters.json").then(response=>response.json());
    return data.teams.find(item=>item.id===id).players.map(player=>player.name);
   },teamId);
   for(let index=0;index<playerNames.length;index++){
    await page.locator("#guess").fill(playerNames[index]);
    await page.locator("#guess").press("Enter");
    await page.waitForFunction(value=>document.querySelector("#score").textContent===value,String(index+1));
   }
   await page.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
   assert.match(await page.locator("#result-message").textContent(),/Perfect run! Every player found/,"a flawless Daily round must be identified as a Perfect Run");
   assert.equal(await page.locator("#result").evaluate(el=>el.classList.contains("perfect-run-celebration")),true,"a Daily Perfect Run must trigger the full gold celebration");
   assert.equal(await page.locator("#result .perfect-celebration-title").textContent(),"PERFECT RUN");
   assert.equal(await page.locator("#result .perfect-confetti i").count(),64,"the Perfect Run celebration must render its full confetti burst");
   assert.equal(await page.locator("#result .perfect-celebration").getAttribute("aria-hidden"),"true");
  }else await giveUp();
  assert.equal((await page.locator("#game-team > span:last-child").textContent()).trim(),teamName,"Daily Common must keep the team name visible after the run");
  assert.ok((await page.locator("#result-message").textContent()).toUpperCase().includes(teamName.toUpperCase()),"Daily Common result must identify the revealed team");
  assert.equal(await page.locator(".player-card .player-name").filter({hasText:"???"}).count(),0,"all Daily Common players must be revealed after the run");
  if(round<2)await page.locator("#result-home").click();
 }
 const dailySavedBeforeSummary=await page.evaluate(()=>JSON.parse(localStorage.getItem("football-arcade-local-stats-v1")));
 assert.equal(dailySavedBeforeSummary.played,3,"finishing the third Daily team must persist the result before opening the final summary");
 await page.locator("#result-home").click();
 assert.match(await page.locator("#result-message").textContent(),/All three squads and their players are revealed/);
 assert.equal(await page.locator("#result-stats .daily-final-team").count(),3,"final Daily results must list all three team names");
 await page.locator("#result-home").click();
 await page.locator('[data-open-screen="stats"]').click();
 assert.equal((await page.locator("#local-played").textContent()).trim(),"3");
 await page.locator("#stats [data-back]").click();
 await page.reload({waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await page.locator('[data-open-screen="stats"]').click();
 assert.equal((await page.locator("#local-played").textContent()).trim(),"3","local stats must survive a reload");
 await page.locator("#stats [data-back]").click();
 await dailyStart("common");
 assert.equal((await page.locator("#game-team > span:last-child").textContent()).trim(),dailyFirstTeam);
 await page.locator("#game [data-back]").click();
 await dailyStart("niche");
 for(let round=0;round<3;round++){
  const teamName=(await page.locator("#game-team > span:last-child").textContent()).trim();
  await giveUp();
  assert.equal((await page.locator("#game-team > span:last-child").textContent()).trim(),teamName,"Daily Niche must keep the team name visible after the run");
  assert.ok((await page.locator("#result-message").textContent()).toUpperCase().includes(teamName.toUpperCase()),"Daily Niche result must identify the team");
  if(round<2)await page.locator("#result-home").click();
 }
 await page.locator("#result-home").click();
 await page.locator("#result-home").click();
 await dailyStart("legendary");
 assert.equal((await page.locator("#game-team > span:last-child").textContent()).trim(),"MYSTERY SQUAD","Daily Legendary must hide the team name during the run");
 assert.equal((await page.locator(".player-hint").first().textContent()).trim(),"HIDDEN PLAYER");
 for(let round=0;round<3;round++){
  await giveUp();
  const revealedTeam=(await page.locator("#game-team > span:last-child").textContent()).trim();
  assert.notEqual(revealedTeam,"MYSTERY SQUAD","Daily Legendary must reveal the team name after the run");
  assert.ok((await page.locator("#result-message").textContent()).toUpperCase().includes(revealedTeam.toUpperCase()),"Daily Legendary result must identify the revealed team");
  assert.equal(await page.locator(".player-card .player-name").filter({hasText:"???"}).count(),0,"all Daily Legendary players must be revealed after the run");
  assert.equal(await page.locator(".player-card .player-hint").filter({hasText:"FOUND"}).count(),0,"Legendary post-run hints must reveal available player details");
  assert.equal(await page.locator(".player-card .player-hint").filter({hasText:"NOT FOUND"}).count(),0,"Legendary post-run cards must not keep hidden status labels");
  if(round<2)await page.locator("#result-home").click();
 }
 await page.locator("#result-home").click();
 await page.locator("#result-home").click();
 assert.equal(await page.locator("#result-stats .daily-final-team").count(),3,"Daily Legendary final results must list all three revealed teams");
 await openTeam("easy",2026,"England");
 assert.equal(await page.locator(".player-card").count(),26);
 assert.match(await page.locator(".player-hint").first().textContent(),/GK · Everton FC/);
 await giveUp();await page.locator("#result-home").click();
 await page.locator('[data-open-screen="settings"]').click();
 await page.locator("#setting-compact").check();
 await page.locator("#setting-motion").check();
 await page.locator("#save-settings").click();
 assert.equal(await page.locator("body").evaluate(el=>el.classList.contains("compact-ui")),true);
 assert.equal(await page.locator("body").evaluate(el=>el.classList.contains("reduce-motion")),true);
 await page.locator("#settings [data-back]").click();
 await page.locator('[data-open-screen="stats"]').click();
 await page.locator("#clear-local-stats").click();
 assert.equal((await page.locator("#local-played").textContent()).trim(),"0");
 assert.equal((await page.locator("#local-found").textContent()).trim(),"0");
 assert.deepEqual(errors,[],"mobile gameplay must not throw runtime errors");
 await context.close();

 setStage("timer thresholds and background-time accounting");
 const timerContext=await browser.newContext({viewport:{width:390,height:844}});
 timerContext.setDefaultTimeout(15000);timerContext.setDefaultNavigationTimeout(15000);
 const timerPage=await timerContext.newPage();
 const timerErrors=[];
 timerPage.on("pageerror",error=>timerErrors.push(error.message));
 await timerPage.clock.install();
 await timerPage.goto(origin,{waitUntil:"domcontentloaded"});
 await timerPage.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await chooseMode(timerPage,"easy");
 await timerPage.locator("#year").selectOption("2018");
 await timerPage.locator("#team-grid .team-button").getByText("Argentina",{exact:true}).click();
 await timerPage.clock.fastForward(90_000);
 assert.equal((await timerPage.locator("#timer").textContent()).trim(),"00:30");
 assert.ok(await timerPage.locator("#timer").evaluate(el=>el.classList.contains("timer-warning")));
 await timerPage.clock.fastForward(20_000);
 assert.equal((await timerPage.locator("#timer").textContent()).trim(),"00:10");
 assert.ok(await timerPage.locator("#timer").evaluate(el=>el.classList.contains("timer-critical")));
 await timerPage.clock.fastForward(10_000);
 await timerPage.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
 assert.match(await timerPage.locator("#result-message").textContent(),/Time is up/);
 assert.equal(await timerPage.locator(".player-card.missed").count(),23);
 assert.deepEqual(timerErrors,[]);

 // Practice is intentionally no longer exposed in the home menu.

 // Return to the home menu before starting the background-time scenario.
 await timerPage.locator("#result-home").click();
 // Background time is charged when the page becomes visible again.
 await chooseMode(timerPage,"easy");
 await timerPage.locator("#year").selectOption("2018");
 await timerPage.locator("#team-grid .team-button").getByText("Argentina",{exact:true}).click();
  await timerPage.evaluate(()=>Object.defineProperty(document,"hidden",{configurable:true,get:()=>window.__simulatedHidden}));
 await timerPage.evaluate(()=>{window.__simulatedHidden=true;});
 await timerPage.clock.fastForward(45_000);
 await timerPage.evaluate(()=>{window.__simulatedHidden=false;document.dispatchEvent(new Event("visibilitychange"));});
 assert.equal((await timerPage.locator("#timer").textContent()).trim(),"01:15","returning from background must charge elapsed wall-clock time");
 await timerPage.clock.fastForward(75_000);
 await timerPage.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
 assert.match(await timerPage.locator("#result-message").textContent(),/Time is up/);
 await timerContext.close();

 setStage("WebKit gameplay");
 webkitBrowser=await webkit.launch({headless:true});
 const webkitContext=await webkitBrowser.newContext({viewport:{width:390,height:844},hasTouch:true});
 webkitContext.setDefaultTimeout(15000);webkitContext.setDefaultNavigationTimeout(15000);
 const webkitPage=await webkitContext.newPage();
 const webkitErrors=[];
 webkitPage.on("pageerror",error=>webkitErrors.push(error.message));
 await webkitPage.goto(origin,{waitUntil:"domcontentloaded"});
 await webkitPage.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await chooseMode(webkitPage,"easy");
 await webkitPage.locator("#year").selectOption("2018");
 await webkitPage.locator("#team-grid .team-button").getByText("Argentina",{exact:true}).click();
 await webkitPage.locator("#guess").fill("Messi");await webkitPage.locator("#guess").press("Enter");
 await webkitPage.waitForFunction(()=>document.querySelector("#score").textContent==="1");
 await webkitPage.locator("#guess").fill("Di Maria");await webkitPage.locator("#guess").press("Enter");
 await webkitPage.waitForFunction(()=>document.querySelector("#score").textContent==="2");
 await webkitPage.locator("#give-up").click();
 await webkitPage.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
 assert.equal((await webkitPage.locator("#result-score").textContent()).trim(),"2 / 23");
 assert.deepEqual(webkitErrors,[],"WebKit gameplay must not throw runtime errors");
 await webkitContext.close();
 await webkitBrowser.close();
 webkitBrowser=null;
 setStage("Daily Legendary timeout reveal");
 const dailyTimerContext=await browser.newContext({viewport:{width:390,height:844}});
 dailyTimerContext.setDefaultTimeout(15000);dailyTimerContext.setDefaultNavigationTimeout(15000);
 const dailyTimerPage=await dailyTimerContext.newPage();
 const dailyTimerErrors=[];
 dailyTimerPage.on("pageerror",error=>dailyTimerErrors.push(error.message));
 await dailyTimerPage.clock.install();
 await dailyTimerPage.goto(origin,{waitUntil:"domcontentloaded"});
 await dailyTimerPage.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await chooseMode(dailyTimerPage,"daily-legendary");
 await dailyTimerPage.waitForFunction(()=>document.querySelector("#game").classList.contains("active"));
 assert.equal((await dailyTimerPage.locator("#game-team > span:last-child").textContent()).trim(),"MYSTERY SQUAD");
 await dailyTimerPage.clock.runFor(120_000);
 await dailyTimerPage.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
 const timeoutTeam=(await dailyTimerPage.locator("#game-team > span:last-child").textContent()).trim();
 assert.notEqual(timeoutTeam,"MYSTERY SQUAD","Daily Legendary timeout must reveal the team name");
 assert.match(await dailyTimerPage.locator("#result-message").textContent(),/Time is up/);
 assert.equal(await dailyTimerPage.locator(".player-card .player-name").filter({hasText:"???"}).count(),0,"Daily timeout must reveal every player");
 assert.equal(await dailyTimerPage.locator(".player-card .player-hint").filter({hasText:"NOT FOUND"}).count(),0,"Daily timeout must reveal available player details");
 assert.deepEqual(dailyTimerErrors,[]);
 await dailyTimerContext.close();
 setStage("Perfect Run and reduced-motion behavior");
 const perfectContext=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
 perfectContext.setDefaultTimeout(15000);perfectContext.setDefaultNavigationTimeout(15000);
 const perfectPage=await perfectContext.newPage();
 const perfectErrors=[];
 perfectPage.on("pageerror",error=>perfectErrors.push(error.message));
 await perfectPage.goto(origin,{waitUntil:"domcontentloaded"});
 await perfectPage.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await chooseMode(perfectPage,"easy");
 await perfectPage.locator("#year").selectOption("2018");
 await perfectPage.locator("#team-grid .team-button").getByText("France",{exact:true}).click();
 const perfectNames=await perfectPage.evaluate(async()=>{
  const data=await fetch("./data/practice-rosters.json").then(response=>response.json());
  return data.teams.find(item=>item.id==="france-2018").players.map(player=>player.name);
 });
 for(let index=0;index<perfectNames.length;index++){
  await perfectPage.locator("#guess").fill(perfectNames[index]);
  await perfectPage.locator("#guess").press("Enter");
  await perfectPage.waitForFunction(value=>document.querySelector("#score").textContent===value,String(index+1));
  if(index===0)assert.equal(await perfectPage.locator("#rarity-alert .rarity-burst").evaluate(el=>getComputedStyle(el).display),"none","reduced-motion must suppress the rarity explosion");
 }
 await perfectPage.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
 assert.equal(await perfectPage.locator("#result").evaluate(el=>el.classList.contains("perfect-run-celebration")),true,"a normal Perfect Run must trigger the gold celebration");
 assert.equal(await perfectPage.locator("#result .perfect-confetti i").count(),64);
 assert.equal(await perfectPage.locator("#result .perfect-celebration").evaluate(el=>getComputedStyle(el).animationName),"none","reduced-motion preference must disable the celebration animation");
 assert.deepEqual(perfectErrors,[],"normal Perfect Run celebration must not throw runtime errors");
 await perfectContext.close();
const openTeamOnPage=async(page,mode,year,name)=>{
 await chooseMode(page,mode);
 await page.locator("#year").selectOption(String(year));
 await page.locator("#team-grid .team-button").getByText(name,{exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll(".player-card").length>0);
};

 // Regression: abandoning a round must stop its timer and a fresh round must reset all state.
 setStage("desktop round lifecycle reset");
 const lifecycleContext=await browser.newContext({viewport:{width:1440,height:900}});
 lifecycleContext.setDefaultTimeout(15000);lifecycleContext.setDefaultNavigationTimeout(15000);
 const lifecyclePage=await lifecycleContext.newPage();
 const lifecycleErrors=[];
 lifecyclePage.on("pageerror",error=>lifecycleErrors.push(error.message));
 await lifecyclePage.goto(origin,{waitUntil:"domcontentloaded"});
 await lifecyclePage.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await openTeamOnPage(lifecyclePage,"easy",2018,"France");
 await lifecyclePage.locator("#guess").fill("Mbappe");
 await lifecyclePage.locator("#guess").press("Enter");
 await lifecyclePage.waitForFunction(()=>document.querySelector("#score").textContent==="1");
 await lifecyclePage.locator("#game [data-back]").click();
 await chooseMode(lifecyclePage,"easy");
 await lifecyclePage.locator("#year").selectOption("2018");
 await lifecyclePage.locator("#team-grid .team-button").getByText("France",{exact:true}).click();
 await lifecyclePage.waitForFunction(()=>document.querySelectorAll(".player-card").length===23);
 assert.equal((await lifecyclePage.locator("#score").textContent()).trim(),"0","a restarted round must reset its score");
 assert.equal((await lifecyclePage.locator("#timer").textContent()).trim(),"02:00","a restarted round must reset its timer");
 assert.equal(await lifecyclePage.locator(".player-card.found").count(),0,"a restarted round must clear found players");
 await lifecyclePage.locator("#give-up").click();
 await lifecyclePage.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
 await lifecyclePage.locator("#result-home").click();
 await lifecyclePage.locator('[data-open-screen="stats"]').click();
 assert.equal((await lifecyclePage.locator("#local-played").textContent()).trim(),"1","an abandoned round must not be recorded; the completed retry must be recorded once");
 assert.deepEqual(lifecycleErrors,[],"desktop lifecycle flow must not throw runtime errors");
 await lifecycleContext.close();

 // Regression: a rapid duplicate submit on the final answer must finish and record exactly once.
 setStage("duplicate final-answer submission");
 const rapidContext=await browser.newContext({viewport:{width:1280,height:800}});
 rapidContext.setDefaultTimeout(15000);rapidContext.setDefaultNavigationTimeout(15000);
 const rapidPage=await rapidContext.newPage();
 const rapidErrors=[];
 rapidPage.on("pageerror",error=>rapidErrors.push(error.message));
 await rapidPage.goto(origin,{waitUntil:"domcontentloaded"});
 await rapidPage.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await chooseMode(rapidPage,"easy");
 await rapidPage.locator("#year").selectOption("2018");
 await rapidPage.locator("#team-grid .team-button").getByText("France",{exact:true}).click();
 const rapidNames=await rapidPage.evaluate(async()=>{
  const data=await fetch("./data/practice-rosters.json").then(response=>response.json());
  return data.teams.find(item=>item.id==="france-2018").players.map(player=>player.name);
 });
 for(let index=0;index<rapidNames.length-1;index++){
  await rapidPage.locator("#guess").fill(rapidNames[index]);
  await rapidPage.locator("#guess-form").evaluate(form=>form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
  await rapidPage.waitForFunction(value=>document.querySelector("#score").textContent===value,String(index+1));
 }
 await rapidPage.locator("#guess").fill(rapidNames.at(-1));
 await rapidPage.locator("#guess-form").evaluate(form=>{
  form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
  form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
 });
 await rapidPage.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
 assert.equal((await rapidPage.locator("#result-score").textContent()).trim(),"23 / 23","rapid duplicate submission must not alter the final score");
 await rapidPage.locator("#result-home").click();
 await rapidPage.locator('[data-open-screen="stats"]').click();
 assert.equal((await rapidPage.locator("#local-played").textContent()).trim(),"1","a rapid final submission must record only one game");
 assert.equal((await rapidPage.locator("#local-found").textContent()).trim(),"23","a rapid final submission must record each player only once");
 assert.deepEqual(rapidErrors,[],"rapid submission must not throw runtime errors");
 await rapidContext.close();

 // Regression: Daily Common and Niche must both handle timeout across all three rounds.
 setStage("Daily Common and Niche timeout across all rounds");
 for(const tier of ["common","niche"]){
  const dailyTimeoutContext=await browser.newContext({viewport:{width:1280,height:800}});
  dailyTimeoutContext.setDefaultTimeout(15000);dailyTimeoutContext.setDefaultNavigationTimeout(15000);
  const dailyTimeoutPage=await dailyTimeoutContext.newPage();
  const dailyTimeoutErrors=[];
  dailyTimeoutPage.on("pageerror",error=>dailyTimeoutErrors.push(error.message));
  await dailyTimeoutPage.clock.install();
  await dailyTimeoutPage.goto(origin,{waitUntil:"domcontentloaded"});
  await dailyTimeoutPage.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
  await chooseMode(dailyTimeoutPage,"daily-"+tier);
  await dailyTimeoutPage.waitForFunction(()=>document.querySelector("#game").classList.contains("active"));
  for(let round=0;round<3;round++){
   await dailyTimeoutPage.clock.runFor(120_000);
   await dailyTimeoutPage.waitForFunction(()=>!document.querySelector("#result").classList.contains("hidden"));
   assert.match(await dailyTimeoutPage.locator("#result-message").textContent(),/Time is up/,"Daily "+tier+" round "+(round+1)+" must end on timeout");
   assert.equal(await dailyTimeoutPage.locator(".player-card .player-name").filter({hasText:"???"}).count(),0,"Daily "+tier+" timeout must reveal every player");
   assert.notEqual((await dailyTimeoutPage.locator("#game-team > span:last-child").textContent()).trim(),"MYSTERY SQUAD","Daily "+tier+" must reveal its team after timeout");
   if(round<2)await dailyTimeoutPage.locator("#result-home").click();
  }
  await dailyTimeoutPage.locator("#result-home").click();
  assert.equal(await dailyTimeoutPage.locator("#result-stats .daily-final-team").count(),3,"Daily "+tier+" final summary must contain all three timed-out teams");
  assert.deepEqual(dailyTimeoutErrors,[],"Daily "+tier+" timeout flow must not throw runtime errors");
  await dailyTimeoutContext.close();
 }

 // Desktop layout sanity: the main game must not create horizontal page overflow.
 setStage("desktop overflow checks");
 const desktopContext=await browser.newContext({viewport:{width:1440,height:900}});
 desktopContext.setDefaultTimeout(15000);desktopContext.setDefaultNavigationTimeout(15000);
 const desktopPage=await desktopContext.newPage();
 await desktopPage.goto(origin,{waitUntil:"domcontentloaded"});
 await desktopPage.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await desktopPage.evaluate(()=>document.fonts.ready);
 await desktopPage.screenshot({path:"artifacts/home-desktop.png",fullPage:true});
 const homeOverflow=await desktopPage.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);
 assert.equal(homeOverflow,false,"desktop home must not overflow horizontally");
 await chooseMode(desktopPage,"hard");
 await desktopPage.locator("#year").selectOption("2018");
 await desktopPage.locator("#team-grid .team-button").getByText("Argentina",{exact:true}).click();
 const gameOverflow=await desktopPage.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);
 assert.equal(gameOverflow,false,"desktop gameplay must not overflow horizontally");
 await desktopContext.close();
 const landscapeContext=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
 landscapeContext.setDefaultTimeout(15000);landscapeContext.setDefaultNavigationTimeout(15000);
 const landscapePage=await landscapeContext.newPage();
 await landscapePage.goto(origin,{waitUntil:"domcontentloaded"});
 await landscapePage.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 await landscapePage.evaluate(()=>document.fonts.ready);
 await landscapePage.screenshot({path:"artifacts/home-landscape.png",fullPage:true});
 const landscapeGeometry=await landscapePage.evaluate(()=>{
  const style=getComputedStyle(document.querySelector(".stadium"),"::after");
  const cupBottom=parseFloat(style.top)+parseFloat(style.height);
  const menuTop=document.querySelector(".mode-groups").getBoundingClientRect().top;
  return {cupBottom,menuTop,scrollHeight:document.documentElement.scrollHeight,viewportHeight:innerHeight};
 });
 assert.ok(landscapeGeometry.cupBottom<=landscapeGeometry.menuTop,"the trophy must not overlap the fixed menu in landscape");
 assert.ok(landscapeGeometry.scrollHeight<=landscapeGeometry.viewportHeight+1,"the landscape home menu must fit without vertical scrolling");
 await landscapeContext.close();
 console.log("Browser smoke suite passed: Chromium mobile/offline plus WebKit gameplay, all modes, Daily Perfect/Give Up/timeout reveals, normal Perfect Run gold celebration, reduced-motion handling, results, timer, stats and settings.");
}catch(error){
 console.error("[browser-smoke] FAILED during: "+currentStage);
 throw error;
}finally{
 if(webkitBrowser)await webkitBrowser.close();
 await browser.close();
 await new Promise(done=>server.close(done));
}
