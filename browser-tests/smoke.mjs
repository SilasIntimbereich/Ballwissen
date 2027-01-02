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
 await page.waitForFunction(()=>{const status=document.querySelector("#data-status")?.textContent||"";return /LOCAL SQUADS:\s*[1-9]\d*/.test(status);});
 await page.evaluate(()=>document.fonts.ready);
 await page.waitForTimeout(800); // Let the trophy entrance animation finish before capturing the visual review.
 await page.screenshot({path:"artifacts/home-mobile.png",fullPage:true});
 // The phone SVG is the single source of truth for stands, flags and fans.
 assert.equal(await page.locator(".corner-flag").count(),2,"the pitch must retain two corner flags");
 const fieldSvg=await page.evaluate(async()=>await (await fetch("./images/stadium-scene-phone.svg")).text());
 const fieldStructure=await page.evaluate(svg=>{
  const doc=new DOMParser().parseFromString(svg,"image/svg+xml");
  const markings=[...doc.querySelectorAll("#field-markings path")].map(path=>({id:path.id,d:path.getAttribute("d")}));
  const mainRows=[...doc.querySelectorAll("#main-stand-crowd .main-crowd-row")].map(row=>({scale:Number(row.getAttribute("data-scale")),xScale:Number(row.getAttribute("data-perspective-scale-x")),transform:row.getAttribute("transform")}));
  const sideRows=[...doc.querySelectorAll("#side-stand-crowd .side-crowd-row")].map(row=>Number(row.getAttribute("data-scale")));
  const flags=[...doc.querySelectorAll("#winner-flags .winner-flag")].map(flag=>({name:flag.getAttribute("data-country"),x:Number((flag.getAttribute("transform").match(/translate\(([0-9.]+)/)||[])[1]),scale:Number((flag.getAttribute("transform").match(/scale\(([0-9.]+)/)||[])[1])}));
  const viewBox=doc.documentElement.getAttribute("viewBox").split(/\s+/).map(Number);
  const intrinsicSize=[Number(doc.documentElement.getAttribute("width")),Number(doc.documentElement.getAttribute("height"))];
  const compositionScale=Number((doc.querySelector("#phone-composition").getAttribute("transform").match(/scale\(([0-9.]+)/)||[])[1]);
  const shells=["main-stand-shell","left-stand-shell","right-stand-shell"].map(id=>{const el=doc.querySelector("#"+id);return {id,fill:el?.getAttribute("fill"),stroke:el?.getAttribute("stroke"),d:el?.getAttribute("d")};});
  const mainClip=doc.querySelector("#mainStandClip path")?.getAttribute("d");
  const leftClip=doc.querySelector("#leftStandClip path")?.getAttribute("d");
  const rightClip=doc.querySelector("#rightStandClip path")?.getAttribute("d");
  const pitch=doc.querySelector("#pitch-surface")?.getAttribute("d");
  const mainCrowdRows=[...doc.querySelectorAll("#main-stand-crowd .main-crowd-row")].map(row=>({guide:row.querySelector("path")?.getAttribute("d"),xScale:Number(row.getAttribute("data-perspective-scale-x")),transform:row.getAttribute("transform")}));
  const mainRails=[...doc.querySelectorAll("#main-stand-rails path")].map(path=>Number(path.getAttribute("stroke-width")));
  const seatContrast=[...doc.querySelectorAll("#mainSeats rect,#mainSeats path,#sideSeats rect,#sideSeats path")].map(el=>el.getAttribute("fill")).filter(Boolean);
  const fanDetails=[...doc.querySelectorAll(".stand-fan")].map(fan=>({transform:fan.getAttribute("transform"),color:fan.getAttribute("color")}));
  const goalFrame=doc.querySelector("#goal-frame-inner");
  const goalNet=doc.querySelector("#goal-net-mesh");
  const sideRails=["left-side-stand-outer-rail","right-side-stand-outer-rail"].map(id=>{const el=doc.querySelector("#"+id);return {d:el?.getAttribute("d"),stroke:el?.getAttribute("stroke")||el?.parentElement?.getAttribute("stroke"),width:Number(el?.getAttribute("stroke-width")||el?.parentElement?.getAttribute("stroke-width"))};});
  return {parseErrors:doc.querySelectorAll("parsererror").length,viewBox,intrinsicSize,compositionScale,markings,mainClip,leftClip,rightClip,pitch,mainCrowdRows,fanCount:doc.querySelectorAll(".stand-fan").length,flagCount:flags.length,flags,mainRows,sideRows,shells,sideRails,goalFrame:{path:goalFrame?.getAttribute("d"),stroke:goalFrame?.getAttribute("stroke"),netLines:goalNet?.getAttribute("d").split("M").length-1},clips:["mainStandClip","leftStandClip","rightStandClip"].every(id=>doc.querySelector("#"+id)),rightCrowd:!!doc.querySelector("#right-side-stand-crowd[clip-path=\"url(#rightStandClip)\"]"),mainRails,seatContrast,fanDetails};
 },fieldSvg);
 const fieldMarkings=fieldStructure.markings;
 assert.equal(fieldStructure.parseErrors,0,"the phone stadium SVG must be valid XML");
 assert.deepEqual(fieldStructure.viewBox,[0,0,738,1600],"the phone artwork must use a portrait-safe composition that does not crop the outer stands or flags");
 assert.deepEqual(fieldStructure.intrinsicSize,[738,1600],"the SVG intrinsic dimensions must match its portrait viewBox to prevent object-fit cropping");
 assert.equal(fieldStructure.rightCrowd,true,"the right-side spectators must be clipped to the right stand");
 assert.equal(fieldStructure.sideRails.length,2,"both side stands must have explicit outer structural rails");
 assert.ok(fieldStructure.mainRails.length===2&&fieldStructure.mainRails.every(width=>width<=3.5),"main stand rails must remain subtle enough not to overpower the crowd");
 assert.ok(fieldStructure.seatContrast.includes("#304b62")&&fieldStructure.seatContrast.includes("#2b465d"),"seat pattern contrast must stay subdued behind the spectators");
 assert.equal(fieldMarkings.length,5,"the phone stadium artwork must contain exactly five deliberate pitch-marking paths");
 assert.deepEqual(fieldMarkings.map(path=>path.id),["far-goal-line","penalty-area","six-yard-box","near-halfway-circle","pitch-touchlines"],"field markings must be explicit and consistently named");
 assert.equal(fieldMarkings.find(path=>path.id==="penalty-area").d.endsWith("Z"),true,"the penalty area must be a closed shape");
 assert.equal(fieldMarkings.find(path=>path.id==="six-yard-box").d.endsWith("Z"),true,"the six-yard box must be a closed shape");
 assert.equal(fieldMarkings.find(path=>path.id==="pitch-touchlines").d.includes("V1600"),false,"touchlines must be two straight perspective edges, not a centre line");
 assert.ok(fieldStructure.fanCount>=400,"the far and side stands must contain a dense, individually drawn crowd");
 assert.ok(fieldStructure.fanDetails&&new Set(fieldStructure.fanDetails.map(fan=>fan.color)).size>=9,"spectator clothing must use a broad, balanced palette");
 assert.ok(fieldStructure.fanDetails&&fieldStructure.fanDetails.filter(fan=>/rotate\((?!0\))/.test(fan.transform)).length>fieldStructure.fanCount*.9,"spectators must have subtle individual pose variation rather than perfectly repeated rows");
 assert.equal(fieldStructure.flagCount,8,"the roofline must show one flag for each World Cup-winning country");
 assert.deepEqual(fieldStructure.flags.map(flag=>flag.name),["Uruguay","Italy","Germany","Brazil","England","Argentina","France","Spain"],"all eight World Cup-winning countries must be represented exactly once");
 assert.ok(fieldStructure.flags.every((flag,index)=>index===0||flag.x>fieldStructure.flags[index-1].x),"champion flags must be evenly ordered across the full roofline");
 assert.ok(fieldStructure.flags[0].x===70&&fieldStructure.flags[7].x===791,"all eight champion flags must stay inside the horizontal phone crop");
 assert.ok(fieldStructure.flags.every(flag=>flag.scale>=1.29),"champion flags must be large enough to read at phone scale");
 assert.ok(Math.abs(fieldStructure.compositionScale-fieldStructure.viewBox[2]/900)<0.002,"the phone composition must be scaled to the portrait viewBox width");
 assert.ok(fieldStructure.flags.every(flag=>flag.x*fieldStructure.compositionScale>=0&&(flag.x+34*flag.scale)*fieldStructure.compositionScale<=fieldStructure.viewBox[2]),"all eight champion flags must remain fully inside the phone viewport");
 assert.equal(fieldStructure.mainRows.length,11,"the main stand must have eleven perspective-scaled spectator rows");
 assert.ok(fieldStructure.mainRows.every((row,index)=>index===0||row.scale>fieldStructure.mainRows[index-1].scale),"main-stand spectators must grow toward the pitch");
 assert.deepEqual(fieldStructure.mainClip,fieldStructure.shells.find(shell=>shell.id==="main-stand-shell").d,"the main-stand crowd clip must match the visible stand shell exactly");
 assert.match(fieldStructure.mainClip,/^M250 270Q450 235 650 270L740 825H160Z$/,"the main stand must narrow at the far roofline and widen toward the pitch");
 assert.equal(fieldStructure.leftClip,fieldStructure.shells.find(shell=>shell.id==="left-stand-shell").d,"the left side-stand crowd clip must match its visible shell exactly");
 assert.equal(fieldStructure.rightClip,fieldStructure.shells.find(shell=>shell.id==="right-stand-shell").d,"the right side-stand crowd clip must match its visible shell exactly");
 assert.equal(fieldStructure.pitch,"M300 825H600L865 1600H35Z","the pitch must widen symmetrically toward the camera");
 assert.ok(fieldStructure.pitch.includes("H600L865 1600H35Z")&&fieldStructure.leftClip.includes("L300 825L35 1600")&&fieldStructure.rightClip.includes("L600 825L865 1600"),"both side stands must meet the pitch along the same perspective boundaries without crossing onto the grass");
 assert.equal(fieldStructure.mainCrowdRows.length,11,"every main-stand spectator row must be independently perspective-adjusted");
 assert.ok(fieldStructure.mainCrowdRows.every((row,index)=>row.xScale>0&&(index===0||row.xScale>fieldStructure.mainCrowdRows[index-1].xScale)),"main-stand crowd rows must widen progressively toward the camera");
 assert.ok(fieldStructure.mainCrowdRows.every(row=>row.transform?.includes("translate(450 0) scale(")),"crowd width corrections must be centred on the stadium axis");
 assert.equal(fieldStructure.sideRows.length,11,"the side stands must have eleven perspective-scaled spectator rows");
 assert.ok(fieldStructure.sideRows.every((scale,index)=>index===0||scale>fieldStructure.sideRows[index-1]),"side-stand spectators must grow toward the camera");
 assert.equal(fieldStructure.clips,true,"all three stand sections must have independent perspective boundaries");
 assert.equal(fieldStructure.goalFrame.path,"M300 825V775H600V825","the mobile stadium goal frame must align with the full far goal line");
 assert.equal(fieldStructure.goalFrame.stroke,"#f8f1db","the goal frame must remain visible against the crowd and pitch");
 assert.ok(fieldStructure.goalFrame.netLines>=14,"the far goal must include a visible net mesh, not just a bare line");
 assert.ok(fieldStructure.shells.every(shell=>shell.fill==="#193653"&&shell.stroke===null),"the three stand sections must share one continuous shell without dark diagonal boundary strokes");
 assert.ok(fieldStructure.sideRails.every((rail,index)=>rail.d===(index===0?"M190 300L160 825L0 1600":"M710 300L740 825L900 1600")&&rail.stroke==="#70869a"&&rail.width<=3),"side-stand outer rails must follow the revised stand edges symmetrically without crossing the pitch");
 const desktopSvg=await page.evaluate(async()=>await (await fetch("./images/stadium-scene-desktop.svg")).text());
 const desktopStructure=await page.evaluate(svg=>{
  const doc=new DOMParser().parseFromString(svg,"image/svg+xml");
  const mainRows=[...doc.querySelectorAll("g[clip-path='url(#mainClip)'] path")].map(path=>path.getAttribute("d"));
  const sideRows=[...doc.querySelectorAll("#side-stand-tier-rails path")].map(path=>path.getAttribute("d")||"");
  const mainPattern=doc.querySelector("#seats")?.outerHTML||"";
  const mainClip=doc.querySelector("#mainClip path")?.getAttribute("d")||"";
  const mainShell=doc.querySelector("#main-stand-shell")?.getAttribute("d")||"";
  const leftClip=doc.querySelector("#leftClip path")?.getAttribute("d")||"";
  const rightClip=doc.querySelector("#rightClip path")?.getAttribute("d")||"";
  const leftShell=doc.querySelector("#left-stand-shell")?.getAttribute("d")||"";
  const rightShell=doc.querySelector("#right-stand-shell")?.getAttribute("d")||"";
  const sidePattern=doc.querySelector("#sideSeats")?.outerHTML||"";
  const rightPattern=doc.querySelector("#sideSeatsRight")?.outerHTML||"";
  const rightUsesMirroredPattern=doc.querySelector("rect[clip-path='url(#rightClip)']")?.getAttribute("fill")==="url(#sideSeatsRight)";
  return {parseErrors:doc.querySelectorAll("parsererror").length,mainRows,sideRows,mainPattern,sidePattern,rightPattern,rightUsesMirroredPattern,mainClip,mainShell,leftClip,rightClip,leftShell,rightShell};
 },desktopSvg);
 assert.equal(desktopStructure.parseErrors,0,"the desktop stadium SVG must be valid XML");
 assert.equal(desktopStructure.mainClip,desktopStructure.mainShell,"the main-stand crowd clip must match the actual shell geometry exactly");
 assert.equal(desktopStructure.leftClip,desktopStructure.leftShell,"the left side-stand crowd clip must match its shell exactly");
 assert.equal(desktopStructure.rightClip,desktopStructure.rightShell,"the right side-stand crowd clip must match its shell exactly");
 assert.ok(desktopStructure.mainShell.includes("L1450 520Q800 490 150 520Z")&&desktopStructure.leftShell.includes("L150 520L0 570Z")&&desktopStructure.rightShell.includes("L1450 520L1600 570Z"),"the three stand shells must meet on shared perspective seams without crossing or covering one another");
 assert.ok(desktopStructure.mainPattern.includes("e7b78d")&&desktopStructure.mainPattern.includes("d94c4c")&&desktopStructure.mainPattern.includes("4a9bca"),"desktop seating must read as individual spectators rather than flat colored seat tiles");
 assert.ok(desktopStructure.mainRows.length>=2&&desktopStructure.mainRows.every(path=>path.includes("Q800")),"desktop main-stand tiers must follow a coherent curved perspective instead of flat horizontal stripes");
 assert.ok(desktopStructure.sideRows.length>=1&&desktopStructure.sideRows.every(path=>path.includes("L"))&&desktopStructure.sideRows.reduce((count,path)=>count+(path.match(/M/g)||[]).length,0)>=6,"desktop side-stand tiers must angle toward the field and reinforce the shared vanishing geometry");
 assert.ok(desktopStructure.sidePattern.includes("skewX(-8)")&&desktopStructure.rightPattern.includes("skewX(8)")&&desktopStructure.rightUsesMirroredPattern,"both side stands must use mirrored seating angles rather than sharing one perspective");
 const greenMenuPreview=await page.evaluate(()=>getComputedStyle(document.body).backgroundColor==="rgb(8, 120, 62)"&&getComputedStyle(document.querySelector(".stadium")).display==="none");
 if(greenMenuPreview){
  const previewGeometry=await page.evaluate(()=>{
   const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
   return {title:rect("#home .hero h1"),daily:rect(".daily-main"),practice:rect(".practice-main"),stats:rect(".stats-link"),settings:rect(".settings-link"),titleText:document.querySelector("#home .hero h1").innerText.replace(/\s+/g," ").trim(),titleColor:getComputedStyle(document.querySelector("#home .hero h1")).color,bodyColor:getComputedStyle(document.body).backgroundColor,scrollHeight:document.documentElement.scrollHeight};
  });
  assert.equal(previewGeometry.bodyColor,"rgb(8, 120, 62)","the phone preview must use the requested solid green background");
  assert.equal(previewGeometry.titleText,"WORLD CUP BALL KNOWLEDGE","the phone preview must show the exact product title");
  assert.ok(previewGeometry.titleColor!=="rgba(0, 0, 0, 0)","the title must remain visibly filled");
  assert.ok(previewGeometry.title.left>=0&&previewGeometry.title.right<=390&&previewGeometry.title.top>=0&&previewGeometry.title.bottom<previewGeometry.daily.top,"the title must fit above the primary controls");
  assert.ok(previewGeometry.daily.right<=390&&previewGeometry.practice.right<=390&&previewGeometry.daily.bottom<=previewGeometry.stats.top,"primary controls must fit inside the viewport and stay above utility icons");
  assert.ok(previewGeometry.stats.bottom<=844&&previewGeometry.settings.bottom<=844,"utility icons must remain inside the phone viewport");
  assert.ok(previewGeometry.scrollHeight<=845,"the green preview must fit one 390x844 viewport without vertical scrolling");
 }else{
  const legacyLayers=await page.locator(".stadium>.side-stand,.stadium>.stands,.stadium>.stadium-flags,.stadium>.pitch,.stadium>.lights").evaluateAll(els=>els.map(el=>getComputedStyle(el).display));
  assert.ok(legacyLayers.length>=5&&legacyLayers.every(value=>value==="none"),"the phone must not layer obsolete crowd and pitch artwork over the integrated stadium SVG");
  const trophyStyle=await page.locator(".stadium").evaluate(el=>{const style=getComputedStyle(el,":after");return {image:style.backgroundImage,display:style.display,z:style.zIndex,podiumZ:getComputedStyle(document.querySelector(".trophy-podium")).zIndex,borderRadius:style.borderRadius,opacity:style.opacity};});
  assert.ok(trophyStyle.image.includes("world-cup-trophy.png"),"the World Cup trophy artwork must be loaded in the phone menu");
  assert.equal(trophyStyle.display,"block","the trophy pseudo-element must be visible");
  assert.equal(trophyStyle.borderRadius,"0px","the trophy must not inherit the old decorative circular mask");
  assert.equal(trophyStyle.opacity,"1","the trophy must render at full opacity");
  assert.equal(await page.evaluate(async()=>{const response=await fetch("./images/world-cup-trophy.png");return response.status;}),200,"the transparent PNG trophy artwork must load successfully");
  assert.ok(Number(trophyStyle.podiumZ)<Number(trophyStyle.z),"the podium must sit behind, not cover, the trophy base");
 }
 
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
 const primaryBorder=await page.locator(".daily-main").evaluate(el=>({width:getComputedStyle(el).borderTopWidth,shape:getComputedStyle(el).clipPath,before:getComputedStyle(el,"::before").backgroundColor,icon:getComputedStyle(el.querySelector("svg")||el,"svg").display}));
 if(greenMenuPreview){
  assert.equal(primaryBorder.width,"0px","preview arcade frame must be drawn as one continuous stepped outer shape, not four separate CSS border strokes");
  assert.ok(primaryBorder.shape.includes("polygon"),"preview primary buttons must retain stepped pixel corners");
  assert.equal(primaryBorder.before,"rgb(232, 184, 60)","Daily button must have a white outer frame with a separate solid yellow inset");
  assert.equal(await page.locator(".daily-main svg,.practice-main svg").evaluateAll(els=>els.filter(el=>getComputedStyle(el).display!=="none").length),0,"Daily and Practice must contain no decorative icons");
 }else{
  assert.ok(["4px","5px"].includes(primaryBorder.width),"legacy primary menu buttons must retain a thick frame");
  assert.ok(primaryBorder.shape.includes("polygon"),"primary menu buttons must retain stepped pixel corners");
 }
 const subChoiceShape=await page.locator("#daily-choices .mode-card").first().evaluate(el=>getComputedStyle(el).clipPath);
 const utilityShape=await page.locator("#home .utility-card").first().evaluate(el=>getComputedStyle(el).clipPath);
 assert.ok(subChoiceShape.includes("polygon"),"Daily difficulty buttons must use stepped pixel corners");
 const difficultyLabelSize=await page.locator("#daily-choices .mode-card strong").first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
 assert.ok(difficultyLabelSize>=12,"Daily and Practice difficulty labels must remain readable on mobile");
 await page.locator('[data-menu-toggle="daily"]').click();
 assert.equal(await page.locator("#daily-choices").isVisible(),true,"Daily labels must be measured in their visible state");
 const difficultyLabelMetrics=await page.locator("#daily-choices .mode-card strong").evaluateAll(els=>els.map(el=>{const text=el.getBoundingClientRect(),card=el.closest(".mode-card").getBoundingClientRect(),style=getComputedStyle(el);return {label:el.textContent,textWidth:text.width,cardWidth:card.width,fontSize:style.fontSize,transform:style.transform};}));
 const difficultyLabelsFit=difficultyLabelMetrics.every(item=>item.textWidth<=item.cardWidth-14);
 await page.screenshot({path:"artifacts/home-mobile-daily-open.png",fullPage:true});
 assert.equal(difficultyLabelsFit,true,"Daily tier labels must stay on one line without clipping on phone screens: "+JSON.stringify(difficultyLabelMetrics));
 await page.locator('[data-menu-toggle="daily"]').click();
 assert.equal(await page.locator("#daily-choices").isVisible(),false,"Daily submenu must be closed again before navigation checks");

 // Portrait composition regression: preserve the future trophy/podium zone and keep expanded choices below the controls.
 for(const viewport of [{width:320,height:568},{width:375,height:667},{width:430,height:932}]){
  await page.setViewportSize(viewport);
  const closed=await page.evaluate(()=>{
   const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
   return {title:rect("#home .hero h1"),daily:rect(".daily-main"),practice:rect(".practice-main"),grid:rect(".main-menu-grid"),utility:rect(".utility-grid"),scrollWidth:document.documentElement.scrollWidth};
  });
  assert.ok(closed.title.bottom<closed.grid.top,"title must stay above the controls at "+viewport.width+"x"+viewport.height);
  assert.ok(closed.daily.left>=0&&closed.practice.right<=viewport.width,"primary controls must fit horizontally at "+viewport.width+"x"+viewport.height);
  assert.ok(closed.daily.bottom<closed.utility.top,"primary controls must stay clear of bottom utility icons at "+viewport.width+"x"+viewport.height);
  assert.ok(closed.utility.bottom<=viewport.height+1,"utility hit areas must stay inside the safe viewport at "+viewport.width+"x"+viewport.height);
  assert.ok(closed.scrollWidth<=viewport.width,"portrait menu must not create horizontal overflow at "+viewport.width+"x"+viewport.height);
  const utilityStyle=await page.locator(".stats-link").evaluate(el=>({background:getComputedStyle(el).backgroundColor,border:getComputedStyle(el).borderTopWidth,before:getComputedStyle(el,"::before").display,after:getComputedStyle(el,"::after").display}));
  assert.equal(utilityStyle.background,"rgba(0, 0, 0, 0)","statistics must not acquire a tile background at "+viewport.width+"x"+viewport.height);
  assert.equal(utilityStyle.border,"0px","statistics must remain frameless at "+viewport.width+"x"+viewport.height);
  assert.equal(utilityStyle.before,"none","statistics must not render a decorative pseudo-element");
  assert.equal(utilityStyle.after,"none","statistics must not render a decorative pseudo-element");
  await page.locator('[data-menu-toggle="daily"]').click();
  const expanded=await page.evaluate(()=>{
   const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom};};
   return {panel:rect("#daily-choices"),daily:rect(".daily-main"),practice:rect(".practice-main"),icons:[...document.querySelectorAll(".future-main")].map(el=>rectFrom(el)),utility:rect(".utility-grid")};
   function rectFrom(el){const r=el.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom};}
  });
  assert.ok(expanded.panel.top>expanded.daily.bottom,"Daily choices must start directly below the Daily button, not below the secondary icons");
  assert.ok(Math.abs(expanded.panel.left-expanded.daily.left)<2&&Math.abs(expanded.panel.right-expanded.daily.right)<2,"Daily choices must align with the Daily button column");
  assert.ok(expanded.panel.bottom<expanded.utility.top,"expanded Daily choices must not cover the bottom utility icons at "+viewport.width+"x"+viewport.height);
  if(greenMenuPreview)assert.ok(expanded.icons.every(icon=>icon.top>=expanded.panel.bottom),"secondary leaderboard and album icons must sit below the open Daily choices");
  const labels=await page.locator("#daily-choices .mode-card strong").evaluateAll(els=>els.map(el=>({text:el.textContent,scroll:el.scrollWidth,client:el.clientWidth})));
  assert.ok(labels.every(item=>item.scroll<=item.client+1),"Daily labels must fit at "+viewport.width+"x"+viewport.height+": "+JSON.stringify(labels));
  await page.locator('[data-menu-toggle="daily"]').click();
 }
 await page.setViewportSize({width:390,height:844});
 if(!greenMenuPreview)assert.ok(utilityShape.includes("polygon"),"statistics and settings buttons must use stepped pixel corners");
 assert.equal(await page.locator(".data-sources").evaluate(el=>el.open),false,"source credits must start collapsed to keep the menu compact");
 assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=window.innerHeight+1),"the home menu must fit on one 390x844 mobile viewport without vertical scrolling");
 if(greenMenuPreview){
  assert.equal(await page.locator(".data-sources").evaluate(el=>getComputedStyle(el).display),"none","source credits must stay outside the focused green title-and-controls preview");
 }else{
  await page.locator(".data-sources summary").click();
  assert.equal(await page.locator(".data-sources").evaluate(el=>el.open),true,"source credits must expand on demand");
  await page.locator(".data-sources summary").click();
 }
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
 await page.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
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
 await timerPage.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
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
 await webkitPage.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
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
 await dailyTimerPage.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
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
 await perfectPage.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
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
 await lifecyclePage.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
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
 await rapidPage.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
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
  await dailyTimeoutPage.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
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
 await desktopPage.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
 await desktopPage.evaluate(()=>document.fonts.ready);
 await desktopPage.waitForTimeout(800); // Let the title entrance animation finish before visual assertions and capture.
 const desktopCanvas=await desktopPage.evaluate(()=>{
  const shell=document.querySelector(".shell").getBoundingClientRect();
  const title=document.querySelector("#home .hero h1").getBoundingClientRect();
  const daily=document.querySelector(".daily-main").getBoundingClientRect();
  const practice=document.querySelector(".practice-main").getBoundingClientRect();
  const stats=document.querySelector(".stats-link").getBoundingClientRect();
  const settings=document.querySelector(".settings-link").getBoundingClientRect();
  return {shell:{left:shell.left,right:shell.right,top:shell.top,bottom:shell.bottom,width:shell.width,height:shell.height},body:getComputedStyle(document.body).backgroundColor,stadium:getComputedStyle(document.querySelector(".stadium")).display,title,daily,practice,stats,settings};
 });
 console.log("[menu-geometry] desktop",JSON.stringify(desktopCanvas));
 await desktopPage.screenshot({path:"artifacts/home-desktop.png",fullPage:true});
 assert.equal(desktopCanvas.body,"rgb(0, 0, 0)","desktop must use black side bars around the portrait canvas");
 assert.equal(desktopCanvas.stadium,"none","desktop home must use the same focused menu scene as mobile, not the legacy landscape stadium");
 assert.ok(Math.abs(desktopCanvas.shell.width/desktopCanvas.shell.height-390/844)<0.002,"desktop menu canvas must retain the exact mobile portrait aspect ratio");
 assert.ok(Math.abs((desktopCanvas.shell.left+desktopCanvas.shell.right)/2-720)<1,"portrait canvas must be horizontally centred on desktop");
 assert.ok(desktopCanvas.shell.left>0&&desktopCanvas.shell.right<1440,"desktop must show black side bars rather than stretch the menu");
 assert.ok(desktopCanvas.title.width>0&&desktopCanvas.title.height>0,"desktop title must be rendered after its entrance animation");
 assert.ok(desktopCanvas.title.bottom<desktopCanvas.daily.top&&desktopCanvas.daily.left>=desktopCanvas.shell.left&&desktopCanvas.daily.right<=desktopCanvas.shell.right&&desktopCanvas.practice.left>=desktopCanvas.shell.left&&desktopCanvas.practice.right<=desktopCanvas.shell.right,"desktop title and primary controls must fit inside the portrait canvas");
 assert.ok(desktopCanvas.stats.bottom<=desktopCanvas.shell.bottom&&desktopCanvas.settings.bottom<=desktopCanvas.shell.bottom,"desktop utility icons must remain inside the portrait canvas");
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
 await landscapePage.waitForFunction(()=>/LOCAL SQUADS:\s*[1-9]\d*/.test(document.querySelector("#data-status")?.textContent||""));
 await landscapePage.evaluate(()=>document.fonts.ready);
 await landscapePage.waitForTimeout(800);
 const landscapeGeometry=await landscapePage.evaluate(()=>{
  const shell=document.querySelector(".shell").getBoundingClientRect();
  const title=document.querySelector("#home .hero h1").getBoundingClientRect();
  const daily=document.querySelector(".daily-main").getBoundingClientRect();
  const practice=document.querySelector(".practice-main").getBoundingClientRect();
  const utility=[...document.querySelectorAll(".utility-card")].map(el=>el.getBoundingClientRect());
  return {shell,title,daily,practice,utility,body:getComputedStyle(document.body).backgroundColor};
 });
 await landscapePage.screenshot({path:"artifacts/home-landscape.png",fullPage:true});
 assert.equal(landscapeGeometry.body,"rgb(0, 0, 0)","landscape must retain black letterboxing around the portrait canvas");
 assert.ok(Math.abs(landscapeGeometry.shell.width/landscapeGeometry.shell.height-390/844)<0.002,"landscape must retain the exact portrait canvas ratio");
 assert.ok(landscapeGeometry.title.width>0&&landscapeGeometry.title.height>0,"the title must remain visible in landscape");
 assert.ok(landscapeGeometry.daily.width>70&&landscapeGeometry.practice.width>70,"scaled primary buttons must remain wide enough to show their labels in landscape");
 assert.ok(landscapeGeometry.daily.left>=landscapeGeometry.shell.left&&landscapeGeometry.practice.right<=landscapeGeometry.shell.right,"both primary buttons must remain inside the portrait canvas in landscape");
 assert.ok(landscapeGeometry.utility.every(rect=>rect.width>0&&rect.left>=landscapeGeometry.shell.left&&rect.right<=landscapeGeometry.shell.right),"utility icons must remain visible inside the scaled canvas in landscape");
 assert.ok(landscapeGeometry.shell.left>0&&landscapeGeometry.shell.right<844,"landscape must show black side bars instead of stretching the portrait composition");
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
