import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";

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
let browser;
try{
 browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"allow"});
 context.setDefaultTimeout(10000);context.setDefaultNavigationTimeout(10000);
 const page=await context.newPage();
 const errors=[];
 let checkingOffline=false;
 page.on("pageerror",error=>{if(checkingOffline)errors.push("page error: "+error.message);});
 page.on("response",response=>{if(checkingOffline&&response.url().startsWith(origin)&&response.status()>=400)errors.push("HTTP "+response.status()+" "+response.url());});
 page.on("requestfailed",request=>{if(checkingOffline&&request.url().startsWith(origin))errors.push("local request failed: "+request.url()+" ("+request.failure()?.errorText+")");});
 await page.goto(origin,{waitUntil:"load"});
 await page.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"));
 // Await the exact registration promise exposed by index.html so a rejected install is diagnosed, not mistaken for a missing script.
 const registrationAttempt=await page.evaluate(async()=>{
  if(!("serviceWorker" in navigator))return {supported:false,registered:false};
  const reg=await window.__serviceWorkerRegistration;
  return {supported:true,registered:Boolean(reg),scope:reg?.scope||null,url:location.href};
 });
 assert.equal(registrationAttempt.supported,true,"this browser must support service workers");
 assert.equal(registrationAttempt.registered,true,"service-worker registration failed: "+JSON.stringify(registrationAttempt));
 const registration=await page.evaluate(async()=>{
  const reg=await navigator.serviceWorker.getRegistration();
  return {registered:Boolean(reg),state:reg?.installing?.state||reg?.waiting?.state||reg?.active?.state||null,controller:Boolean(navigator.serviceWorker.controller),url:location.href};
 });
 assert.equal(registration.registered,true,"the app must register sw.js on page load");
 try{
  await page.evaluate(()=>Promise.race([
   navigator.serviceWorker.ready.then(()=>true),
   new Promise((_,reject)=>setTimeout(()=>reject(new Error("Service worker did not become ready within 12 seconds")),12000))
  ]));
 }catch(error){
  const details=await page.evaluate(async()=>{
   const reg=await navigator.serviceWorker.getRegistration();
   return {scope:reg?.scope||null,installing:reg?.installing?.state||null,waiting:reg?.waiting?.state||null,active:reg?.active?.state||null};
  });
  throw new Error("Service worker activation failed: "+error.message+"; "+JSON.stringify(details));
 }
 await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),{timeout:10000});
 errors.length=0;
 checkingOffline=true;
 await context.setOffline(true);
 await page.reload({waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#data-status")?.textContent.includes("176"),{timeout:10000});
 await page.locator('[data-menu-toggle="practice"]').click();
 await page.locator('[data-mode="easy"]').click();
 await page.locator("#year").selectOption("2018");
 await page.locator("#team-grid .team-button").getByText("Argentina",{exact:true}).click();
 await page.locator(".crowd-wave-art").first().evaluate(image=>image.decode());
 assert.equal(await page.locator(".crowd-wave-art").evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth>0)),true,"all stadium crowd images must remain available offline");
 await page.locator("#guess").fill("Messi");
 await page.locator("#guess").press("Enter");
 await page.waitForFunction(()=>document.querySelector("#score").textContent==="1");
 assert.deepEqual(errors,[],"cached app must load every same-origin resource and run without JavaScript errors after offline reload");
 await context.close();
 console.log("[offline-smoke] PASS service-worker registration, activation, offline reload and gameplay");
}catch(error){
 console.error("[offline-smoke] FAILED:",error);
 process.exitCode=1;
}finally{
 if(browser)await browser.close();
 server.close();
}
