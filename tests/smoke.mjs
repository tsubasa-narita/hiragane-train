import { existsSync, readFileSync, statSync } from "node:fs";
import { KANA, QUESTION_MODES } from "../src/data/kana.js";
import { ROUTES } from "../src/data/routes.js";
import { SCENE_ASSETS, TRAIN_VISUAL_ASSETS, getSceneAsset, getTrainVisual } from "../src/data/visual-assets.js";
import { DAILY_SURPRISES } from "../src/data/daily-surprises.js";
import { createDailyJourney } from "../src/core/daily.js";
import { dailyHomeCard, dailyRewardView } from "../src/ui/daily.js";
import { listAudioAssets } from "../src/data/audio-manifest.js";
import { createDefaultProfile } from "../src/core/storage.js";
import { createDefaultCollections } from "../src/core/rewards.js";
import { createMastery } from "../src/core/mastery.js";
import { generateQuestion } from "../src/core/questions.js";
import { homeView } from "../src/ui/home.js";
import { gameView } from "../src/ui/game.js";
import { traceView } from "../src/ui/trace-view.js";
import { collectionView } from "../src/ui/collection.js";
import { parentGateView, parentView } from "../src/ui/parent.js";
import { rewardsView } from "../src/ui/rewards-view.js";
import { canAdvanceCurrent, isOwnedCollectionItem, runExclusive, unlockAudioNonBlocking } from "../src/app.js";

Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });

const requiredFiles=["index.html","styles.css","app.js","src/app.js","sw.js","manifest.webmanifest","assets/icon.svg","assets/icon-192.png","assets/icon-512.png",...TRAIN_VISUAL_ASSETS.map(a=>a.src),...SCENE_ASSETS.map(a=>a.src),...DAILY_SURPRISES.map(a=>a.src)];
for(const file of requiredFiles)if(!existsSync(file))throw new Error(`Missing required file: ${file}`);
const html=readFileSync("index.html","utf8"),worker=readFileSync("sw.js","utf8"),appSource=readFileSync("src/app.js","utf8"),manifest=JSON.parse(readFileSync("manifest.webmanifest","utf8")),packageJson=JSON.parse(readFileSync("package.json","utf8"));
if(!html.includes('lang="ja"')||!html.includes('type="module"'))throw new Error("Japanese ES-module shell is invalid");
if(manifest.display!=="standalone"||manifest.orientation!=="portrait"||!manifest.start_url.startsWith("./"))throw new Error("PWA display settings are invalid");
const expectedIcons=new Map([["./assets/icon-192.png","192x192"],["./assets/icon-512.png","512x512"]]);
for(const icon of manifest.icons){if(expectedIcons.get(icon.src)!==icon.sizes||icon.type!=="image/png"||icon.purpose!=="any")throw new Error(`Invalid install icon declaration: ${icon.src}`);expectedIcons.delete(icon.src)}
if(expectedIcons.size)throw new Error(`Missing install icons: ${[...expectedIcons.keys()].join(", ")}`);
if(!html.includes('<link rel="apple-touch-icon" sizes="192x192" href="./assets/icon-192.png">'))throw new Error("Apple touch icon is missing");
for(const [path,size] of [["assets/icon-192.png",192],["assets/icon-512.png",512]]){const png=readFileSync(path);const signature="89504e470d0a1a0a";if(png.subarray(0,8).toString("hex")!==signature||png.readUInt32BE(16)!==size||png.readUInt32BE(20)!==size||png[25]!==6)throw new Error(`Install icon is not a ${size}x${size} RGBA PNG: ${path}`);if(!worker.includes(`./${path}`))throw new Error(`Install icon is unavailable on first offline launch: ${path}`)}
for(const asset of [...TRAIN_VISUAL_ASSETS,...SCENE_ASSETS])if(!worker.includes(`./${asset.src}`))throw new Error(`Initial media cache is missing: ${asset.src}`);
for(const asset of DAILY_SURPRISES)if(!worker.includes(`./${asset.src}`))throw new Error(`Daily mystery art is unavailable offline: ${asset.src}`);
const audioAssets=listAudioAssets();
if(audioAssets.length!==83)throw new Error(`Expected 83 fixed audio files, got ${audioAssets.length}`);
for(const asset of audioAssets)if(!worker.includes(`./${asset.src}`))throw new Error(`Fixed audio is unavailable on first offline launch: ${asset.src}`);
const cachedPaths=[...new Set([...worker.matchAll(/"(\.\/[^\"]+)"/g)].map(match=>match[1]))];
let initialCacheBytes=0;
for(const path of cachedPaths){if(path==="./")continue;if(!existsSync(path))throw new Error(`Precache path does not exist: ${path}`);initialCacheBytes+=statSync(path).size}
if(initialCacheBytes>8*1024*1024)throw new Error(`Initial cache exceeds 8 MB: ${initialCacheBytes}`);
if(!packageJson.scripts.check.includes("npm test"))throw new Error("check does not include the complete unit and integration gate");
if(!appSource.includes('addEventListener("controllerchange"')||!appSource.includes('{once:true}')||/postMessage\(\{type:"SKIP_WAITING"\}\);location\.reload/.test(appSource))throw new Error("Service Worker update reload is not controllerchange-safe");
const installWorkerSource=worker.slice(worker.indexOf('self.addEventListener("install"'),worker.indexOf('self.addEventListener("activate"'));
const activateWorkerSource=worker.slice(worker.indexOf('self.addEventListener("activate"'),worker.indexOf('self.addEventListener("message"'));
if(!worker.includes('const LEGACY_CACHE = "hiragana-train-v1"')||!installWorkerSource.includes('if(keys.includes(LEGACY_CACHE))await self.skipWaiting()'))throw new Error("Legacy v1 cache does not conditionally activate the migration worker");
if((installWorkerSource.match(/skipWaiting\(/g)||[]).length!==1)throw new Error("Service Worker install can skip waiting outside the exact legacy-cache condition");
if(!activateWorkerSource.includes('const hadLegacy=keys.includes(LEGACY_CACHE)')||!activateWorkerSource.includes('if(!hadLegacy)return')||!activateWorkerSource.includes('matchAll({type:"window",includeUncontrolled:true})')||!activateWorkerSource.includes('client.navigate(client.url).catch'))throw new Error("Legacy activation does not limit its one-time window reload safely");
if(!activateWorkerSource.includes('caches.delete(key).catch')||!activateWorkerSource.includes('self.clients.claim().catch')||!activateWorkerSource.includes('matchAll({type:"window",includeUncontrolled:true}).catch'))throw new Error("Legacy activation failures can break the migration");
const startRouteSource=appSource.slice(appSource.indexOf("async function startRoute"),appSource.indexOf("async function answer"));if(startRouteSource.indexOf("unlockAudioNonBlocking(audio)")<0||startRouteSource.indexOf("unlockAudioNonBlocking(audio)")>startRouteSource.indexOf("await persistSession")||startRouteSource.includes("await audio.unlock"))throw new Error("Journey start still depends on AudioContext unlock completion");
if(!appSource.includes('action==="replay-audio"){unlockAudioNonBlocking(audio)'))throw new Error("Replay does not unlock audio in its user gesture");

const profile=createDefaultProfile(),mastery=new Map(KANA.map(k=>[k.id,createMastery(k.id)])),collections=createDefaultCollections();
const home=homeView({profile,mastery,collections,recommendation:{routeId:"a"},activeSession:null});
if((home.match(/class="route-card theme-/g)||[]).length!==12||!home.includes("12ろせん・71もじ"))throw new Error("Home does not render all routes and curriculum count");
const dailyJourney=createDailyJourney({dateKey:"2026-07-14"});const dailyHome=dailyHomeCard({journey:dailyJourney,history:[dailyJourney],profile});if(!dailyHome.includes('data-action="start-daily"')||(dailyHome.match(/daily-puzzle__tile/g)||[]).length!==4)throw new Error("Daily mystery home card is incomplete");
const completedDaily={...dailyJourney,status:"completed",revealed:4,sessionId:"session-test",startedAt:"2026-07-14T10:00:00.000Z",completedAt:"2026-07-14T10:04:00.000Z"};const dailyReward=dailyRewardView({profile,reward:{earnedStars:5},dailyJourney:completedDaily,dailyHistory:[completedDaily]});if(!dailyReward.includes("おやすみきっぷ")||!dailyReward.includes(DAILY_SURPRISES.find(({id})=>id===completedDaily.surpriseId).src))throw new Error("Daily reward and generated art are incomplete");
const baseSession={routeId:"a",currentIndex:0,questions:[{}],status:"in-progress"};
for(const mode of QUESTION_MODES){const question=generateQuestion("a",mode,{choiceCount:3});const session={...baseSession,questions:[question]};const view=mode==="trace"?traceView({session,profile,question,attempt:0}):gameView({session,profile,question});if(!view.includes(`data-mode="${mode}"`)&&mode!=="trace")throw new Error(`Missing real UI for ${mode}`);if(mode==="trace"&&!view.includes("traceCanvas"))throw new Error("Trace canvas UI is missing");if(view.includes('data-action="skip-animation"'))throw new Error(`Unsolved ${mode} renders an unsafe skip action`);const solvedView=mode==="trace"?traceView({session,profile,question,feedback:{type:"correct",message:"ok"},attempt:0}):gameView({session,profile,question,feedback:{type:"correct",message:"ok"}});if(!solvedView.includes('data-action="skip-animation"'))throw new Error(`Solved ${mode} cannot skip its animation`)}
const guardedSession={status:"in-progress",currentIndex:0,questions:[{id:"guard-question"}],results:{}};
if(canAdvanceCurrent(guardedSession,{type:"correct"})||canAdvanceCurrent({...guardedSession,results:{"guard-question":{solved:true}}},{type:"retry"})||!canAdvanceCurrent({...guardedSession,results:{"guard-question":{solved:true}}},{type:"correct"}))throw new Error("Advance guard accepts an unsolved or non-correct state");
if(!isOwnedCollectionItem(collections,"trains","hayabusa",getTrainVisual)||isOwnedCollectionItem(collections,"trains","komachi",getTrainVisual)||!isOwnedCollectionItem(collections,"backgrounds","seaside",getSceneAsset)||isOwnedCollectionItem(collections,"backgrounds","not-real",getSceneAsset))throw new Error("Collection ownership guard is invalid");
let unlockCalls=0;const never=new Promise(()=>{});const unlockResult=unlockAudioNonBlocking({unlock(){unlockCalls+=1;return never}});if(unlockCalls!==1||unlockResult!==undefined)throw new Error("Audio unlock can block interaction");
let releaseTransition;let transitionCalls=0;const transitionState={busy:false};const transitionOne=runExclusive(transitionState,"busy",async()=>{transitionCalls+=1;await new Promise(resolve=>{releaseTransition=resolve});return true});const transitionTwo=runExclusive(transitionState,"busy",async()=>{transitionCalls+=1;return true});if(await transitionTwo!==false||transitionCalls!==1)throw new Error("Concurrent answer transition was not rejected");releaseTransition();if(await transitionOne!==true||transitionState.busy)throw new Error("Transition lock did not release safely");
const hostileFeedback='<img src=x onerror=alert(1)>';const safeGame=gameView({session:{...baseSession,questions:[generateQuestion("a","sound-choice")]},profile,question:generateQuestion("a","sound-choice"),feedback:{type:"retry",message:hostileFeedback}});if(safeGame.includes(hostileFeedback))throw new Error("Game feedback is not escaped");
const hostileTrace={...generateQuestion("a","trace"),prompt:hostileFeedback,glyph:'\"><script>alert(1)</script>'};const safeTrace=traceView({session:{...baseSession,questions:[hostileTrace]},profile,question:hostileTrace,feedback:{type:"retry",message:hostileFeedback},attempt:1});if(safeTrace.includes(hostileFeedback)||safeTrace.includes("<script>"))throw new Error("Trace dynamic content is not escaped");
for(const tab of ["trains","stamps","tickets","backgrounds"]){const view=collectionView({profile,collections,tab});if(!view.includes("collection-content"))throw new Error(`Collection tab failed: ${tab}`)}
const daily=Array.from({length:7},(_,i)=>({date:`2026-07-${String(i+1).padStart(2,"0")}`,durationMs:i*1000,sessions:i?1:0}));
for(const tab of ["dashboard","letters","settings","data"]){const view=parentView({profile,mastery,daily,storageKind:"indexeddb",tab});if(!view.includes("parent-content"))throw new Error(`Parent tab failed: ${tab}`)}
if(!parentGateView({a:6,b:7,answer:13,choices:[12,13,14]}).includes("gate-answer"))throw new Error("Adult challenge gate is missing");
const reward=rewardsView({profile,session:{routeId:"a"},reward:{earnedStars:7,unlocked:[]}});if(!reward.includes("skip-reward-animation")||!reward.includes("とうちゃくきっぷ"))throw new Error("Reward and skip UI are incomplete");
if(KANA.length!==71||ROUTES.length!==12||QUESTION_MODES.length!==7)throw new Error("Curriculum totals changed unexpectedly");
console.log(`Integration smoke passed: v2 shell, guards, 83 offline audio files, ${(initialCacheBytes/1024/1024).toFixed(2)} MB cache, 12 routes, 71 kana, 7 game UIs, collections, parent tabs and PWA.`);
