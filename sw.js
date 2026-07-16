const VERSION = "v2.1.0";
const LEGACY_CACHE = "hiragana-train-v1";
const CORE_CACHE = `hiragana-train-core-${VERSION}`;
const MEDIA_CACHE = `hiragana-train-media-${VERSION}`;
const CORE = [
  "./", "./index.html", "./styles.css", "./app.js", "./manifest.webmanifest", "./assets/icon.svg", "./assets/icon-192.png", "./assets/icon-512.png",
  "./src/app.js", "./src/data/kana.js", "./src/data/routes.js", "./src/data/visual-assets.js", "./src/data/daily-surprises.js", "./src/data/audio-manifest.js", "./src/data/trace-guides.js",
  "./src/core/mastery.js", "./src/core/scheduler.js", "./src/core/questions.js", "./src/core/storage.js", "./src/core/daily.js", "./src/core/rewards.js", "./src/core/session.js", "./src/core/tracing.js", "./src/core/audio.js", "./src/core/haptics.js",
  "./src/ui/components.js", "./src/ui/router.js", "./src/ui/home.js", "./src/ui/daily.js", "./src/ui/game.js", "./src/ui/trace-view.js", "./src/ui/collection.js", "./src/ui/rewards-view.js", "./src/ui/parent.js"
];
const MEDIA = [
  "./assets/trains/hayabusa.webp", "./assets/trains/komachi.webp", "./assets/trains/doctor-yellow-v2.webp", "./assets/trains/n700s.webp", "./assets/trains/kagayaki.webp",
  "./assets/scenes/seaside-bridge.webp", "./assets/scenes/mountain-tunnel.webp", "./assets/scenes/countryside-station.webp", "./assets/scenes/city-viaduct.webp", "./assets/scenes/snow-country.webp", "./assets/scenes/sunset-stars.webp",
  "./assets/daily/moonlight-coast.webp", "./assets/daily/firefly-forest.webp", "./assets/daily/aurora-snow.webp", "./assets/daily/starlight-station.webp",
  "./assets/stamps/seaside.svg", "./assets/stamps/mountain.svg", "./assets/stamps/country.svg", "./assets/stamps/city.svg", "./assets/stamps/snow.svg", "./assets/stamps/sunset.svg",
  "./assets/tickets/seaside.svg", "./assets/tickets/mountain.svg", "./assets/tickets/country.svg", "./assets/tickets/city.svg", "./assets/tickets/snow.svg", "./assets/tickets/sunset.svg",
  "./assets/audio/prompts/choose.wav", "./assets/audio/prompts/choose-again.wav", "./assets/audio/prompts/word-initial.wav", "./assets/audio/prompts/ticket.wav", "./assets/audio/prompts/carriage.wav", "./assets/audio/prompts/platform.wav", "./assets/audio/prompts/trace.wav", "./assets/audio/prompts/correct.wav", "./assets/audio/prompts/great.wav", "./assets/audio/prompts/almost.wav", "./assets/audio/prompts/departure.wav", "./assets/audio/prompts/arrival.wav",
  "./assets/audio/kana/a.wav", "./assets/audio/kana/i.wav", "./assets/audio/kana/u.wav", "./assets/audio/kana/e.wav", "./assets/audio/kana/o.wav",
  "./assets/audio/kana/ka.wav", "./assets/audio/kana/ki.wav", "./assets/audio/kana/ku.wav", "./assets/audio/kana/ke.wav", "./assets/audio/kana/ko.wav",
  "./assets/audio/kana/sa.wav", "./assets/audio/kana/shi.wav", "./assets/audio/kana/su.wav", "./assets/audio/kana/se.wav", "./assets/audio/kana/so.wav",
  "./assets/audio/kana/ta.wav", "./assets/audio/kana/chi.wav", "./assets/audio/kana/tsu.wav", "./assets/audio/kana/te.wav", "./assets/audio/kana/to.wav",
  "./assets/audio/kana/na.wav", "./assets/audio/kana/ni.wav", "./assets/audio/kana/nu.wav", "./assets/audio/kana/ne.wav", "./assets/audio/kana/no.wav",
  "./assets/audio/kana/ha.wav", "./assets/audio/kana/hi.wav", "./assets/audio/kana/fu.wav", "./assets/audio/kana/he.wav", "./assets/audio/kana/ho.wav",
  "./assets/audio/kana/ma.wav", "./assets/audio/kana/mi.wav", "./assets/audio/kana/mu.wav", "./assets/audio/kana/me.wav", "./assets/audio/kana/mo.wav",
  "./assets/audio/kana/ya.wav", "./assets/audio/kana/yu.wav", "./assets/audio/kana/yo.wav",
  "./assets/audio/kana/ra.wav", "./assets/audio/kana/ri.wav", "./assets/audio/kana/ru.wav", "./assets/audio/kana/re.wav", "./assets/audio/kana/ro.wav",
  "./assets/audio/kana/wa.wav", "./assets/audio/kana/wo.wav", "./assets/audio/kana/n.wav",
  "./assets/audio/kana/ga.wav", "./assets/audio/kana/gi.wav", "./assets/audio/kana/gu.wav", "./assets/audio/kana/ge.wav", "./assets/audio/kana/go.wav",
  "./assets/audio/kana/za.wav", "./assets/audio/kana/ji.wav", "./assets/audio/kana/zu.wav", "./assets/audio/kana/ze.wav", "./assets/audio/kana/zo.wav",
  "./assets/audio/kana/da.wav", "./assets/audio/kana/dji.wav", "./assets/audio/kana/dzu.wav", "./assets/audio/kana/de.wav", "./assets/audio/kana/do.wav",
  "./assets/audio/kana/ba.wav", "./assets/audio/kana/bi.wav", "./assets/audio/kana/bu.wav", "./assets/audio/kana/be.wav", "./assets/audio/kana/bo.wav",
  "./assets/audio/kana/pa.wav", "./assets/audio/kana/pi.wav", "./assets/audio/kana/pu.wav", "./assets/audio/kana/pe.wav", "./assets/audio/kana/po.wav"
];
self.addEventListener("install", event => event.waitUntil((async()=>{
  await Promise.all([caches.open(CORE_CACHE).then(c=>c.addAll(CORE)), caches.open(MEDIA_CACHE).then(c=>c.addAll(MEDIA))]);
  const keys=await caches.keys().catch(()=>[]);
  if(keys.includes(LEGACY_CACHE))await self.skipWaiting();
})()));
self.addEventListener("activate", event => event.waitUntil((async()=>{
  const keys=await caches.keys().catch(()=>[]);
  const hadLegacy=keys.includes(LEGACY_CACHE);
  await Promise.all(keys.filter(key=>!key.endsWith(VERSION)).map(key=>caches.delete(key).catch(()=>false)));
  await self.clients.claim().catch(()=>undefined);
  if(!hadLegacy)return;
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true}).catch(()=>[]);
  await Promise.all(windows.map(client=>client.navigate(client.url).catch(()=>undefined)));
})()));
self.addEventListener("message", event=>{if(event.data?.type==="SKIP_WAITING")self.skipWaiting()});
self.addEventListener("fetch", event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url); if(url.origin!==location.origin)return;
  const media=/\.(?:webp|png|svg|wav|mp3|ogg)$/i.test(url.pathname);
  event.respondWith(media?cacheFirst(event.request):networkFirst(event.request));
});
async function cacheFirst(request){const cached=await caches.match(request);if(cached)return cached;try{const response=await fetch(request);if(response.ok)(await caches.open(MEDIA_CACHE)).put(request,response.clone());return response}catch{return new Response("",{status:503,statusText:"Offline"})}}
async function networkFirst(request){try{const response=await fetch(request);if(response.ok)(await caches.open(CORE_CACHE)).put(request,response.clone());return response}catch{const cached=await caches.match(request);if(cached)return cached;if(request.mode==="navigate")return caches.match("./index.html");return new Response("",{status:503,statusText:"Offline"})}}
