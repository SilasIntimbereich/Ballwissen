const CACHE_NAME="football-arcade-v58-mobile-menu-preview";
const APP_SHELL=[
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/css/styles.css",
  "./assets/css/home-menu.css",
  "./assets/css/mobile-menu-white-preview.css",
  "./images/world-cup-trophy.png",
  "./images/stadium-flags-pixel.svg",
  "./images/stadium-crowd-wave.svg",
  "./images/stadium-side-crowd-wave.svg",
  "./images/stadium-crowd-wave-mobile.svg",
  "./images/stadium-side-crowd-wave-mobile.svg",
  "./images/stadium-scene-phone.svg",
  "./images/stadium-scene-desktop.svg",
  "./assets/js/main.js",
  "./assets/js/gameplay.js",
  "./assets/js/matching.js",
  "./assets/js/data.js",
  "./assets/js/rarity.js",
  "./assets/js/menu.js",
  "./data/public-teams.json",
  "./data/practice-rosters.json",
  "./data/daily-exclusions.json",
  "./data/ATTRIBUTION.txt",
  "./assets/icons/football-arcade.svg"
];
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET"||new URL(request.url).origin!==self.location.origin)return;
  event.respondWith(fetch(request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}
    return response;
  }).catch(()=>caches.match(request).then(cached=>cached||(request.mode==="navigate"?caches.match("./index.html"):Response.error()))));
});
