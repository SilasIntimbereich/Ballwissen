import {createRound,submitGuess,revealRound} from "./gameplay.js";
import {tournaments,matches,dailyExclusions} from "./data.js";
const $=selector=>document.querySelector(selector);
let mode="easy",team=null,found=new Set(),roundState=null,submitting=false,seconds=120,tick=null,deadlineAt=0,ended=false,dailyState=null,practiceOnly=false;
function show(id){["home","select","game","online","stats","settings"].forEach(screen=>$("#"+screen)?.classList.toggle("active",screen===id));window.scrollTo(0,0);}
const FLAG_CODES={"algeria":"dz","argentina":"ar","australia":"au","austria":"at","belgium":"be","bosnia-and-herzegovina":"ba","brazil":"br","cameroon":"cm","canada":"ca","chile":"cl","china":"cn","colombia":"co","costa-rica":"cr","croatia":"hr","czech-republic":"cz","denmark":"dk","ecuador":"ec","egypt":"eg","england":"gb-eng","france":"fr","germany":"de","ghana":"gh","greece":"gr","honduras":"hn","iceland":"is","iran":"ir","iraq":"iq","italy":"it","ivory-coast":"ci","japan":"jp","mexico":"mx","morocco":"ma","panama":"pa","haiti":"ht","curacao":"cw","cape-verde":"cv","jordan":"jo","dr-congo":"cd","uzbekistan":"uz","netherlands":"nl","new-zealand":"nz","nigeria":"ng","north-korea":"kp","norway":"no","paraguay":"py","peru":"pe","poland":"pl","portugal":"pt","qatar":"qa","romania":"ro","russia":"ru","saudi-arabia":"sa","scotland":"gb-sct","senegal":"sn","serbia":"rs","slovakia":"sk","slovenia":"si","south-africa":"za","south-korea":"kr","spain":"es","sweden":"se","switzerland":"ch","tunisia":"tn","turkey":"tr","ukraine":"ua","united-states":"us","uruguay":"uy","wales":"gb-wls"};
function flagEmoji(teamId,name){
 const slug=String(teamId||"").replace(/-\d{4}$/,"")||String(name||"").toLowerCase().replace(/[^a-z]+/g,"-").replace(/^-|-$/g,"");
 const code=FLAG_CODES[slug];
 if(!code)return "";
 if(code==="gb-eng")return String.fromCodePoint(0x1F3F4,0xE0067,0xE0062,0xE0065,0xE006E,0xE0067,0xE007F);
 if(code==="gb-sct")return String.fromCodePoint(0x1F3F4,0xE0067,0xE0062,0xE0073,0xE0063,0xE0074,0xE007F);
 if(code==="gb-wls")return String.fromCodePoint(0x1F3F4,0xE0067,0xE0062,0xE0077,0xE006C,0xE0073,0xE007F);
 return String.fromCodePoint(...[...code.toUpperCase()].map(char=>0x1F1E6+char.charCodeAt(0)-65));
}
function setTeamLabel(element,teamId,name){
 if(!element)return;
 element.replaceChildren();
 const flag=flagEmoji(teamId,name);
 const label=document.createElement("span");label.textContent=String(name||"");
 if(flag){const badge=document.createElement("span");badge.className="pixel-flag";badge.setAttribute("aria-hidden","true");badge.textContent=flag;element.append(badge);}
 element.append(label);
}
function renderTeams(){
 const year=Number($("#year").value),allTeams=tournaments[year]||[],teams=allTeams.filter(item=>item.players.length);
 $("#team-grid").innerHTML="";
 $("#select-note").textContent=teams.length
  ?"All squads are playable locally and unranked. Historical club details are unavailable in the source data; some squads are still awaiting independent review."
   :"No local squads are available for this tournament yet.";
 teams.forEach(selected=>{
  const button=document.createElement("button");button.className="team-button";
  const name=document.createElement("span");name.className="team-button-name";setTeamLabel(name,selected.id,selected.name);
  const meta=document.createElement("small");
  meta.textContent=selected.total+" players · "+selected.teamDifficulty+" · "+(selected.verified?"source checked":"practice data")+" · unranked";
  button.append(name,meta);
  button.onclick=()=>startGame(selected);
  $("#team-grid").append(button);
 });
}
function formatHint(position,club){return [position,club].filter(value=>typeof value==="string"&&value.trim()&&value.trim().toLowerCase()!=="null").join(" · ")||"HIDDEN PLAYER";}
function formatRevealedDetails(position,club){return [position,club].filter(value=>typeof value==="string"&&value.trim()&&value.trim().toLowerCase()!=="null").join(" · ")||"DETAILS UNAVAILABLE";}
function updateTimer(){
 const timer=$("#timer");
 const display=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
 timer.textContent=display;
 timer.classList.toggle("timer-warning",seconds<=30&&seconds>10);
 timer.classList.toggle("timer-critical",seconds<=10);
 timer.setAttribute("aria-label","Time remaining "+Math.floor(seconds/60)+" minutes "+(seconds%60)+" seconds");
 }
function enableGuessControls(){const input=$("#guess"),button=$("#guess-btn");input.disabled=false;input.readOnly=false;input.removeAttribute("disabled");button.disabled=false;button.removeAttribute("disabled");}
function resetGameView(){found=new Set();roundState=null;submitting=false;seconds=120;deadlineAt=0;ended=false;$("#result").classList.remove("perfect-run-celebration");$("#result .perfect-celebration")?.remove();$("#result").classList.add("hidden");$("#result-stats").innerHTML="";$("#score").textContent="0";$("#guess").value="";enableGuessControls();$("#give-up").disabled=false;$("#give-up").textContent="GIVE UP";$("#roster").innerHTML="";$("#rarity-alert")?.classList.add("hidden");document.body.classList.remove("ball-knowledge-hit");$("#feedback").textContent="Type a player name. Add the shirt number if names overlap.";}
function cardForPlayer(id){return [...document.querySelectorAll(".player-card[data-player-id]")].find(card=>card.dataset.playerId===id)||null;}
function setPlayerRarity(card,rarity,revealIndex=0){
 if(!card||!rarity)return;
 const className="rarity-"+rarity.toLowerCase().replaceAll(" ","-");
 card.classList.remove("rarity-common","rarity-rare","rarity-niche","rarity-legendary","rarity-ball-knowledge","rarity-reveal","rarity-reveal-common","rarity-reveal-rare","rarity-reveal-niche","rarity-reveal-legendary","rarity-reveal-ball-knowledge");
 card.classList.add(className,"rarity-reveal","rarity-reveal-"+rarity.toLowerCase().replaceAll(" ","-"));
 card.style.setProperty("--reveal-delay",Math.min(900,Math.max(0,revealIndex)*48)+"ms");
 let label=card.querySelector(".player-rarity");
 if(!label){label=document.createElement("span");label.className="player-rarity";card.querySelector(".player-info").append(label);}
 label.textContent=rarity.toUpperCase();
 label.className="player-rarity "+className;
}
function announcePlayer(player,rarity){
 const alert=$("#rarity-alert");
 if(!alert||!player||!rarity)return;
 const className="rarity-"+rarity.toLowerCase().replaceAll(" ","-");
 alert.className="rarity-alert "+className;
 alert.replaceChildren();
 const icon=document.createElement("span");icon.className="rarity-alert-icon";
 const revealCopy={
  "Common":{icon:"•",heading:"PLAYER FOUND"},
  "Rare":{icon:"✦",heading:"RARE FIND"},
  "Niche":{icon:"✦ ✦",heading:"NICHE DISCOVERY"},
  "Legendary":{icon:"★ ★",heading:"LEGENDARY FIND"},
  "Ball Knowledge":{icon:"✦ ✦ ✦",heading:"EXCEPTIONAL PULL"}
 }[rarity]||{icon:"•",heading:"PLAYER FOUND"};
 icon.textContent=revealCopy.icon;
 const copy=document.createElement("span");copy.className="rarity-alert-copy";
 const heading=document.createElement("strong");heading.textContent=revealCopy.heading;
 const name=document.createElement("b");name.textContent=player.name;
 const tier=document.createElement("small");tier.textContent=rarity.toUpperCase();
 copy.append(heading,name);alert.append(icon,copy,tier);
 const burstSettings={
  "Common":{particles:6,radius:18,size:2,duration:360},
  "Rare":{particles:12,radius:25,size:2.5,duration:430},
  "Niche":{particles:24,radius:35,size:3,duration:520},
  "Legendary":{particles:48,radius:49,size:3.5,duration:660},
  "Ball Knowledge":{particles:80,radius:68,size:4,duration:820}
 };
 const burstConfig=burstSettings[rarity]||burstSettings.Common;
 const burst=document.createElement("span");burst.className="rarity-burst";burst.dataset.rarity=rarity;
 for(let index=0;index<burstConfig.particles;index++){
  const particle=document.createElement("i");
  particle.style.setProperty("--burst-angle",(index*137.508%360)+"deg");
  particle.style.setProperty("--burst-distance",(burstConfig.radius*(.72+(index%5)*.07))+"px");
  particle.style.setProperty("--burst-size",burstConfig.size+"px");
  particle.style.setProperty("--burst-duration",burstConfig.duration+"ms");
  particle.style.setProperty("--burst-delay",(index%4*12)+"ms");
  burst.append(particle);
 }
 alert.append(burst);
 void alert.offsetWidth;alert.classList.add("is-active");
 document.body.classList.remove("ball-knowledge-hit");
 if(rarity==="Ball Knowledge"){
  document.body.classList.add("ball-knowledge-hit");
  window.setTimeout(()=>document.body.classList.remove("ball-knowledge-hit"),1600);
 }
}
function addPlayerCard(index,hint,id,shirtNumber){const card=document.createElement("div");card.className="player-card";card.dataset.index=index;if(id)card.dataset.playerId=id;const number=document.createElement("span");number.className="player-number";number.textContent=String(Number.isInteger(Number(shirtNumber))&&Number(shirtNumber)>0?Number(shirtNumber):index+1).padStart(2,"0");const info=document.createElement("div");info.className="player-info";const name=document.createElement("div");name.className="player-name";name.textContent="???";const detail=document.createElement("div");detail.className="player-hint";detail.textContent=hint||"HIDDEN PLAYER";info.append(name,detail);card.append(number,info);$("#roster").append(card);return card;}
function renderNormalRoster(){team.players.forEach((player,index)=>addPlayerCard(index,mode==="easy"?formatHint(player.position,player.club):"HIDDEN PLAYER",null,player.number));$("#total").textContent=String(team.players.length);}
function renderDailyRoster(dailyTeam){dailyTeam.hints.forEach((hint,index)=>addPlayerCard(index,mode==="daily-legendary"?"HIDDEN PLAYER":formatHint(hint.position,hint.club),hint.id,hint.number));$("#total").textContent=String(dailyTeam.total);}
async function startGame(selected){
 dailyState=null;mode=mode==="hard"?"hard":"easy";team=selected;
 resetGameView();
 setTeamLabel($("#game-team"),team.id,team.name);$("#game-tournament").textContent="WORLD CUP "+team.year;
 $("#game-mode").textContent=practiceOnly?(mode==="easy"?"PRACTICE EASY · NO TIMER":"PRACTICE HARD · NO TIMER"):mode==="easy"?"NORMAL EASY":"NORMAL HARD";
 $("#game-heading").textContent="NAME THE SQUAD";show("game");clearInterval(tick);updateTimer();
 if(!Array.isArray(team.players)||!team.players.length){
  $("#online-message").textContent="This squad's local roster could not be loaded. Return to the menu and refresh the app.";
  show("online");return;
 }
 roundState=createRound(team.players);found=roundState.found;renderNormalRoster();
 $("#feedback").textContent="Local practice round · unranked.";
 enableGuessControls();$("#guess").focus();startClock();
}
function syncClock(){if(!deadlineAt||ended)return;seconds=Math.max(0,Math.ceil((deadlineAt-Date.now())/1000));updateTimer();if(seconds<=0){clearInterval(tick);tick=null;deadlineAt=0;finish(false);}}
function startClock(){clearInterval(tick);tick=null;if(practiceOnly){deadlineAt=0;const timer=$("#timer");timer.textContent="∞";timer.classList.remove("timer-warning","timer-critical");timer.setAttribute("aria-label","Practice mode, no time limit");return;}deadlineAt=Date.now()+seconds*1000;tick=setInterval(syncClock,1000);}
function dailyRandom(tier){
 const now=new Date();
 const key=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0"),tier].join("-");
 let seed=2166136261;
 for(const character of key)seed=Math.imul(seed^character.charCodeAt(0),16777619);
 return ()=>{
  seed+=0x6D2B79F5;
  let value=seed;
  value=Math.imul(value^value>>>15,value|1);
  value^=value+Math.imul(value^value>>>7,value|61);
  return ((value^value>>>14)>>>0)/4294967296;
 };
}
function startDaily(modeName){
 practiceOnly=false;
 const tier=modeName.replace("daily-","");
 const pool=Object.values(tournaments).flat().filter(item=>
  item.teamDifficulty===tier&&!dailyExclusions.has(item.id)&&Array.isArray(item.players)&&item.players.length
 );
 if(pool.length<3){
  $("#online-message").textContent="This Daily tier needs three eligible local squads. Check the roster data and refresh the app.";
  show("online");return;
 }
 const random=dailyRandom(tier);
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
 const teams=pool.slice(0,3).map((selected,index)=>({
  sequence:index+1,teamId:selected.id,teamName:selected.name,year:selected.year,total:selected.players.length,
  players:selected.players,
  hints:selected.players.map((player,playerIndex)=>({id:selected.id+":"+playerIndex,position:player.position,club:player.club,number:player.number}))
 }));
 dailyState={mode:modeName,teams,current:1,score:0,total:0,finalShown:false,recorded:false,results:[]};
 mode=modeName;startDailyTeam(1);
}
function startDailyTeam(sequence){
 const dailyTeam=dailyState.teams.find(item=>item.sequence===sequence);
 if(!dailyTeam){finishDailyOverall();return;}
 dailyState.current=sequence;
 team={id:dailyTeam.teamId,name:dailyTeam.teamName,year:dailyTeam.year,total:dailyTeam.total,players:dailyTeam.players,hints:dailyTeam.hints};
 resetGameView();roundState=createRound(team.players);found=roundState.found;
 setTeamLabel($("#game-team"),dailyState.mode==="daily-legendary"?null:dailyTeam.teamId,dailyState.mode==="daily-legendary"?"MYSTERY SQUAD":dailyTeam.teamName);
 const dailyLabel=dailyState.mode.replace("daily-","").toUpperCase();
 $("#game-tournament").textContent="WORLD CUP "+dailyTeam.year+" · DAILY "+dailyLabel+" · "+sequence+"/3";
 $("#game-mode").textContent="DAILY · "+dailyState.mode.replace("daily-","").toUpperCase();
 $("#game-heading").textContent="NAME THE SQUAD";renderDailyRoster(dailyTeam);
 $("#feedback").textContent="Local daily challenge · unranked.";
 show("game");enableGuessControls();updateTimer();startClock();$("#guess").focus();
}
async function acceptDailyGuess(value){
 const outcome=submitGuess(roundState,value,matches);
 if(outcome.status!=="correct"){
  $("#feedback").textContent=outcome.status==="duplicate"?"Already found.":"Not in this squad. Try another name.";
  $("#guess").value="";return;
 }
 const index=outcome.index,player=outcome.player,card=cardForPlayer(team.id+":"+index);
 if(card){
  card.classList.add("found");setPlayerRarity(card,player.rarity,0);announcePlayer(player,player.rarity);
  card.querySelector(".player-name").textContent=player.name;
  card.querySelector(".player-hint").textContent=dailyState.mode==="daily-legendary"?"FOUND":formatHint(player.position,player.club);
 }
 $("#score").textContent=String(found.size);$("#feedback").textContent="Correct! "+player.name+" found.";
 if(outcome.complete)await finishDailyTeam(true);
}
async function finishDailyTeam(giveUp){
 if(ended)return;
 ended=true;clearInterval(tick);tick=null;deadlineAt=0;$("#guess").disabled=true;$("#guess-btn").disabled=true;$("#give-up").disabled=true;
 const revealed=revealRound(roundState);
 const missedIndices=new Set(revealed.missed.map(item=>item.index));
 team.players.forEach((player,index)=>{
  const card=cardForPlayer(team.id+":"+index);if(!card)return;
  if(missedIndices.has(index)){card.classList.add("missed");setPlayerRarity(card,player.rarity,index);}
  card.querySelector(".player-name").textContent=player.name;
  card.querySelector(".player-hint").textContent=formatRevealedDetails(player.position,player.club);
 });
 const perfect=revealed.score===revealed.total;
 dailyState.score+=revealed.score;dailyState.total+=revealed.total;
 dailyState.results.push({sequence:dailyState.current,teamName:team.name,year:team.year,score:revealed.score,total:revealed.total});
 if(dailyState.current>=dailyState.teams.length)recordDailyResultOnce();
 setTeamLabel($("#game-team"),team.id,team.name);
 $("#feedback").textContent="Daily team score: "+revealed.score+" / "+revealed.total+" · unranked";
 $("#result-score").textContent=revealed.score+" / "+revealed.total;
 if(perfect)showPerfectRunCelebration();
 const finishMessage=perfect?"Perfect run! Every player found.":giveUp?"You gave up. Every squad member is now revealed.":"Time is up. The full squad has been revealed.";
 $("#result-message").textContent=team.name+" · World Cup "+team.year+". "+finishMessage+" This round is unranked.";
 $("#result-stats").innerHTML="<div class=\"stat-percentile\">TEAM ACCURACY · "+Math.round(revealed.score/revealed.total*100)+"%</div>";
 $("#result-home").textContent=dailyState.current>=3?"VIEW FINAL RESULTS":"NEXT TEAM";
 $("#result").classList.remove("hidden");$("#result").scrollIntoView({behavior:"smooth",block:"center"});
}
function showPerfectRunCelebration(){
 const result=$("#result");if(!result)return;
 result.classList.remove("perfect-run-celebration");
 result.querySelector(".perfect-celebration")?.remove();
 const celebration=document.createElement("div");celebration.className="perfect-celebration";celebration.setAttribute("aria-hidden","true");
 const burst=document.createElement("div");burst.className="perfect-burst";
 const halo=document.createElement("div");halo.className="perfect-halo";
 const title=document.createElement("div");title.className="perfect-celebration-title";title.textContent="PERFECT RUN";
 const subtitle=document.createElement("div");subtitle.className="perfect-celebration-subtitle";subtitle.textContent="FLAWLESS · EVERY PLAYER FOUND";
 const confetti=document.createElement("div");confetti.className="perfect-confetti";
 for(let index=0;index<64;index++){
  const piece=document.createElement("i");piece.style.setProperty("--piece",String(index));
  piece.style.setProperty("--angle",(index*137.5%360)+"deg");
  piece.style.setProperty("--distance",(34+(index%8)*8)+"vw");
  piece.style.setProperty("--delay",((index%13)*-0.075)+"s");
  piece.style.setProperty("--spin",(index%2===0?"720deg":"-540deg"));
  confetti.append(piece);
 }
 celebration.append(burst,halo,title,subtitle,confetti);result.prepend(celebration);
 result.classList.add("perfect-run-celebration");
}
function recordLocalResult(score,total){
 if(!Number.isFinite(score)||!Number.isFinite(total)||total<=0)return;
 window.dispatchEvent(new CustomEvent("football-arcade:result",{detail:{score,total}}));
}
function recordDailyResultOnce(){
 if(!dailyState||dailyState.recorded||!dailyState.total)return;
 dailyState.recorded=true;
 recordLocalResult(dailyState.score,dailyState.total);
}
function finishDailyOverall(){
 if(!dailyState||dailyState.finalShown)return;
 dailyState.finalShown=true;
 $("#result-home").textContent="BACK TO MENU";
 $("#result-score").textContent=dailyState.score+" / "+dailyState.total;
 $("#result-message").textContent="Daily challenge complete. All three squads and their players are revealed. Unranked.";
 const stats=$("#result-stats");stats.replaceChildren();
 if(dailyState.total){
  const accuracy=document.createElement("div");accuracy.className="stat-percentile";accuracy.textContent="OVERALL ACCURACY · "+Math.round(dailyState.score/dailyState.total*100)+"%";stats.append(accuracy);
 }
 dailyState.results.forEach(result=>{
  const row=document.createElement("div");row.className="stat-row daily-final-team";
  row.textContent=result.sequence+". "+result.teamName+" · "+result.year+" · "+result.score+" / "+result.total;
  stats.append(row);
 });
 $("#result").classList.remove("hidden");
 $("#result").scrollIntoView({behavior:"smooth",block:"center"});
 $("#guess").disabled=true;$("#guess-btn").disabled=true;$("#give-up").disabled=true;
 recordDailyResultOnce();
}
async function finish(giveUp,completed=false){
 if(dailyState){await finishDailyTeam(giveUp);return;}
 if(ended)return;
 ended=true;clearInterval(tick);tick=null;deadlineAt=0;$("#guess").disabled=true;$("#guess-btn").disabled=true;$("#give-up").disabled=true;
 const revealed=revealRound(roundState);
 revealed.missed.forEach(({player,index})=>{
  const card=document.querySelector('.player-card[data-index="'+index+'"]');if(!card)return;
  card.classList.add("missed");setPlayerRarity(card,player.rarity,index);
  card.querySelector(".player-name").textContent=player.name;
  card.querySelector(".player-hint").textContent=mode==="easy"?formatHint(player.position,player.club):"NOT FOUND";
 });
 $("#result-score").textContent=revealed.score+" / "+revealed.total;
 $("#result-stats").innerHTML="<div class=\"stat-percentile\">ACCURACY · "+Math.round(revealed.score/revealed.total*100)+"%</div>";
 if(completed)showPerfectRunCelebration();
 $("#result-message").textContent=completed?"Perfect run! You found every player.":giveUp?"You gave up. Every squad member is now revealed.":"Time is up. The full squad has been revealed.";
 $("#result").classList.remove("hidden");$("#result").scrollIntoView({behavior:"smooth",block:"center"});
 recordLocalResult(revealed.score,revealed.total);
}
$("#guess-form").addEventListener("submit",async event=>{
 event.preventDefault();if(ended||submitting)return;
 const value=$("#guess").value.trim();if(!value)return;
 submitting=true;$("#guess-btn").disabled=true;
 try{
  if(dailyState)await acceptDailyGuess(value);
  else{
   const outcome=submitGuess(roundState,value,matches);
   if(outcome.status!=="correct"){
    $("#feedback").textContent=outcome.status==="duplicate"?"Already found.":"Not in this squad. Try another name.";
    $("#guess").value="";return;
   }
   const index=outcome.index,player=outcome.player;
   const card=document.querySelector('.player-card[data-index="'+index+'"]');
   if(card){
    card.classList.add("found");setPlayerRarity(card,player.rarity,0);announcePlayer(player,player.rarity);
    card.querySelector(".player-name").textContent=player.name;
    card.querySelector(".player-hint").textContent=mode==="easy"?formatHint(player.position,player.club):"FOUND";
   }
   $("#score").textContent=outcome.score;$("#feedback").textContent="Correct! "+player.name+" found.";
   if(outcome.complete)await finish(false,true);
  }
  $("#guess").value="";
 }catch(error){$("#feedback").textContent=error.message||"Could not check this guess.";}
 finally{submitting=false;if(!ended){$("#guess-btn").disabled=false;$("#guess").focus();}}
});
$("#give-up").onclick=()=>finish(true).catch(error=>{$("#feedback").textContent=error.message||"Could not finish this round.";$("#give-up").disabled=false;});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)syncClock();});
$("#result-home").onclick=()=>{if(dailyState){if(dailyState.current<3){startDailyTeam(dailyState.current+1);return;}if(!dailyState.finalShown){finishDailyOverall();return;}}dailyState=null;clearInterval(tick);document.querySelectorAll(".mode-choice-panel").forEach(panel=>{panel.hidden=true;});document.querySelectorAll("[data-menu-toggle]").forEach(toggle=>toggle.setAttribute("aria-expanded","false"));show("home");};
document.querySelectorAll("[data-back]").forEach(button=>button.onclick=()=>{clearInterval(tick);tick=null;deadlineAt=0;dailyState=null;show("home");});
$("#year").onchange=renderTeams;
document.querySelectorAll("[data-mode]").forEach(button=>button.onclick=()=>{const selected=button.dataset.mode;if(selected.startsWith("daily")){startDaily(selected);return;}practiceOnly=true;mode=selected==="hard"?"hard":"easy";show("select");renderTeams();});
const allTeams=Object.values(tournaments).flat();
const dailyCounts={common:0,niche:0,legendary:0};
allTeams.filter(item=>!dailyExclusions.has(item.id)&&item.players.length).forEach(item=>{
 if(Object.hasOwn(dailyCounts,item.teamDifficulty))dailyCounts[item.teamDifficulty]++;
});
for(const tier of ["common","niche","legendary"]){
 const button=document.querySelector('[data-mode="daily-'+tier+'"]');
 const ready=dailyCounts[tier]>=3;
 button.disabled=!ready;
 button.title=ready?"Local unranked challenge with three squads from this tier.":"Daily mode needs at least three eligible local squads.";
 const statusLabel=button.querySelector("small");
 if(statusLabel)statusLabel.textContent=ready?"3 teams · unranked":"Not enough eligible teams";
}
$("#data-status").textContent="LOCAL SQUADS: "+allTeams.filter(item=>item.players.length).length+" · LOCAL UNRANKED PLAY";
renderTeams();
