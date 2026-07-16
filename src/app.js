import { createStorage } from "./core/storage.js";
import { createSession, getCurrentQuestion, submitAnswer, advanceSession, abandonSession, persistSession, resumeSession, summarizeSession } from "./core/session.js";
import { applySessionRewards, evaluateCollectionUnlocks, isRouteUnlocked } from "./core/rewards.js";
import { recommendRoute } from "./core/scheduler.js";
import { createAudioController } from "./core/audio.js";
import { createHaptics } from "./core/haptics.js";
import { beginDailyJourney, completeDailyJourney, createDailyJourney, localDateKey, resetDailyJourney, revealDailyPiece } from "./core/daily.js";
import { KANA_BY_ID, QUESTION_MODES } from "./data/kana.js";
import { ROUTES, getRoute } from "./data/routes.js";
import { getSceneAsset, getTrainVisual } from "./data/visual-assets.js";
import { createRouter } from "./ui/router.js";
import { homeView } from "./ui/home.js";
import { gameView, applyCarriageState } from "./ui/game.js";
import { traceView, TraceCanvasController } from "./ui/trace-view.js";
import { collectionView } from "./ui/collection.js";
import { parentGateView, parentView } from "./ui/parent.js";
import { rewardsView } from "./ui/rewards-view.js";
import { dailyRewardView } from "./ui/daily.js";
import { downloadText, toast } from "./ui/components.js";

export function canAdvanceCurrent(session, feedback) {
  const question = getCurrentQuestion(session);
  return feedback?.type === "correct" && Boolean(question && session?.results?.[question.id]?.solved);
}

export function isOwnedCollectionItem(collections, bucket, id, lookup) {
  return typeof id === "string" && Boolean(lookup(id)) && Boolean(collections?.[bucket]?.[id]);
}

export function unlockAudioNonBlocking(audioController) {
  try {
    const pending = audioController?.unlock?.();
    pending?.catch?.(() => {});
  } catch { /* Audio capability must never block navigation or interaction. */ }
}

export async function runExclusive(target, key, operation) {
  if (target[key]) return false;
  target[key] = true;
  try { return await operation(); }
  finally { target[key] = false; }
}

export async function startApp() {
  const app = document.querySelector("#app"), announcer = document.querySelector("#announcer");
  const state = { profile:null,mastery:new Map(),collections:null,session:null,reward:null,feedback:null,hints:0,collectionTab:"trains",parentTab:"dashboard",selectedKana:null,challenge:null,trace:null,carriages:[],daily:[],dailyJourney:null,dailyHistory:[],dailyMode:false,totalDuration:0,warning:null,deferredInstall:null,answerBusy:false,advanceBusy:false };
  const storage = await createStorage({ onWarning:(warning)=>{ state.warning=warning.message; } });
  const loaded=await Promise.all([storage.getProfile(),storage.getAllMastery({includeNew:true}),storage.getCollections(),storage.getDailyUsage(7),storage.getDailyUsage(90),storage.getDailyJourneys({limit:90})]);[state.profile,state.mastery,state.collections,state.daily]=loaded.slice(0,4);state.totalDuration=loaded[4].reduce((sum,item)=>sum+item.durationMs,0);state.dailyHistory=loaded[5];
  const todayKey=localDateKey();state.dailyJourney=state.dailyHistory.find((item)=>item.dateKey===todayKey)??createDailyJourney({dateKey:todayKey,history:state.dailyHistory});if(!state.dailyHistory.some((item)=>item.id===state.dailyJourney.id)){state.dailyJourney=await storage.saveDailyJourney(state.dailyJourney);state.dailyHistory.unshift(state.dailyJourney)}
  const unlocked=evaluateCollectionUnlocks(state.profile,state.collections); state.collections=unlocked.collections; await storage.saveCollections(state.collections);
  const resumed=await resumeSession(storage); if(resumed.resumable){state.session=resumed.session;state.dailyMode=state.dailyJourney.sessionId===state.session.id&&state.dailyJourney.status==="in-progress"}else if(state.dailyJourney.status==="in-progress"){state.dailyJourney=await storage.saveDailyJourney(resetDailyJourney(state.dailyJourney));updateDailyHistory()}
  const audio=createAudioController({initialSettings:{speechEnabled:state.profile.settings.voice,effectsEnabled:state.profile.settings.soundEffects}});
  const haptics=createHaptics({enabled:state.profile.settings.vibration}); audio.preload();
  let idleTimer=null, feedbackTimer=null, lastRenderedRoute=null;
  const router=createRouter(render);

  function render(route=router.current()) {
    const routeChanged=route!==lastRenderedRoute;
    clearTimeout(idleTimer); state.trace?.destroy(); state.trace=null;
    document.documentElement.classList.toggle("reduce-motion",!state.profile.settings.motion);
    if(route==="game"&&state.session?.status==="in-progress") {
      const q=getCurrentQuestion(state.session),dailyJourney=state.dailyMode?state.dailyJourney:null; app.innerHTML=q.mode==="trace"?traceView({session:state.session,profile:state.profile,question:q,feedback:state.feedback,attempt:questionAttemptCount(),dailyJourney}):gameView({session:state.session,profile:state.profile,question:q,feedback:state.feedback,hintCount:state.hints,dailyJourney});
      if(q.mode==="trace") state.trace=new TraceCanvasController(app.querySelector("#traceCanvas"),q.glyph); else if(q.mode==="carriage-order") applyCarriageState(app,q,state.carriages);
      scheduleIdleHint();
    } else if(route==="collection") app.innerHTML=collectionView({...state,tab:state.collectionTab});
    else if(route==="parent-gate") app.innerHTML=parentGateView(state.challenge??makeChallenge());
    else if(route==="parent") app.innerHTML=parentView({...state,storageKind:storage.kind,tab:state.parentTab});
    else if(route==="reward"&&state.dailyMode&&state.dailyJourney?.status==="completed") app.innerHTML=dailyRewardView({...state,reward:state.reward??{earnedStars:0}});
    else if(route==="reward"&&state.reward&&state.session) app.innerHTML=rewardsView(state);
    else app.innerHTML=homeView({...state,recommendation:recommendRoute({mastery:state.mastery,routeIds:enabledRouteIds().filter(id=>isRouteUnlocked(id,state.mastery,state.profile.settings))}),activeSession:state.session?.status==="in-progress"&&!state.dailyMode?state.session:null});
    app.removeAttribute("aria-busy");
    if(routeChanged){window.scrollTo(0,0);lastRenderedRoute=route}
    app.querySelector("main")?.focus?.({preventScroll:true});
  }

  function enabledRouteIds(){return ROUTES.filter(r=>state.profile.settings.enabledRoutes[r.id]!==false).map(r=>r.id)}
  function enabledModes(){const modes=QUESTION_MODES.filter(m=>state.profile.settings.enabledModes[m]!==false);return modes.length?modes:["sound-choice"]}
  function makeChallenge(){const a=5+Math.floor(Math.random()*5),b=5+Math.floor(Math.random()*5),answer=a+b, choices=[answer,answer+1,answer-1].sort(()=>Math.random()-.5);return state.challenge={a,b,answer,choices}}
  function announce(text){announcer.textContent="";requestAnimationFrame(()=>announcer.textContent=text)}
  function currentKana(){return KANA_BY_ID.get(getCurrentQuestion(state.session)?.kanaId)}
  function questionAttemptCount(){const id=getCurrentQuestion(state.session)?.id;return state.session?.attempts.filter(a=>a.questionId===id).length??0}
  function updateDailyHistory(){state.dailyHistory=[state.dailyJourney,...state.dailyHistory.filter((item)=>item.id!==state.dailyJourney.id)].sort((a,b)=>b.dateKey.localeCompare(a.dateKey))}
  async function abandonCurrentSession(){if(state.session?.status!=="in-progress")return;state.session=abandonSession(state.session);await storage.saveSession(state.session)}

  async function startDaily() {
    unlockAudioNonBlocking(audio);
    if(state.dailyJourney.status==="completed"){state.dailyMode=true;router.navigate("reward");return}
    if(state.dailyJourney.status==="in-progress"&&state.dailyJourney.sessionId){const saved=await storage.getSession(state.dailyJourney.sessionId);if(saved?.status==="in-progress"){state.session=saved;state.dailyMode=true;state.feedback=null;router.navigate("game");playQuestionAudio();return}}
    await abandonCurrentSession();
    const routeIds=enabledRouteIds().filter(id=>isRouteUnlocked(id,state.mastery,state.profile.settings));
    const routeId=recommendRoute({mastery:state.mastery,routeIds})?.routeId??routeIds[0];
    if(!routeId){toast(app,"あそべる ろせんを おうちのかたに えらんでもらってね");return}
    clearTimeout(feedbackTimer);state.answerBusy=false;state.advanceBusy=false;
    state.session=createSession({routeId,count:4,modes:enabledModes(),mastery:state.mastery,choiceCount:state.profile.settings.choiceCount});
    state.dailyJourney=beginDailyJourney(resetDailyJourney(state.dailyJourney),state.session.id);state.dailyMode=true;state.feedback=null;state.hints=0;state.carriages=[];updateDailyHistory();
    await Promise.all([persistSession(storage,state.session),storage.saveDailyJourney(state.dailyJourney)]);router.navigate("game");audio.playEffect("door");setTimeout(()=>audio.playEffect("departure"),220);haptics.trigger("departure");setTimeout(playQuestionAudio,650);
  }

  async function startRoute(routeId) {
    const route=getRoute(routeId); if(!route||state.profile.settings.enabledRoutes[routeId]===false){toast(app,"この路線は設定でお休み中です");return}if(!isRouteUnlocked(routeId,state.mastery,state.profile.settings)){toast(app,"まえの ろせんで『もうすこし』の もじを ふやすと ひらくよ","info",3200);return}
    unlockAudioNonBlocking(audio);await abandonCurrentSession();
    if(state.dailyMode&&state.dailyJourney.status!=="completed"){state.dailyJourney=await storage.saveDailyJourney(resetDailyJourney(state.dailyJourney));updateDailyHistory()}state.dailyMode=false;
    clearTimeout(feedbackTimer);state.answerBusy=false;state.advanceBusy=false;
    state.session=createSession({routeId,count:state.profile.settings.sessionLength,modes:enabledModes(),mastery:state.mastery,choiceCount:state.profile.settings.choiceCount});
    state.feedback=null;state.hints=0;state.carriages=[];await persistSession(storage,state.session);router.navigate("game");audio.playEffect("door");setTimeout(()=>audio.playEffect("departure"),220);haptics.trigger("departure");setTimeout(playQuestionAudio,650);
  }

  async function answer(response,evaluation={}) {
    if(state.advanceBusy||state.feedback?.type==="correct")return false;
    return runExclusive(state,"answerBusy",async()=>{
      if(state.advanceBusy||state.feedback?.type==="correct")return false;
      const question=getCurrentQuestion(state.session);if(!question)return;const record=state.mastery.get(question.kanaId);
      const usedHints=Math.max(state.hints,Number(evaluation.hintCount)||0,evaluation.hinted?1:0);const result=submitAnswer(state.session,response,record,{...evaluation,hinted:usedHints>0,hintCount:usedHints});
      state.session=result.session;state.mastery.set(question.kanaId,result.mastery);await Promise.all([storage.saveMastery(result.mastery),storage.saveSession(state.session)]);
      if(!result.correct){state.feedback={type:"retry",message:"だいじょうぶ。もういちど やってみよう！"};state.hints+=1;audio.playPrompt("choose-again",{ttsText:`おしい！ ${currentKana().kana}を さがしてね`});announce(state.feedback.message);render("game");return}
      state.feedback={type:"correct",message:state.dailyMode?"できたね！ ひみつが ひとつ みえたよ！":"できたね！ つぎの えきへ しゅっぱつ！"};audio.playEffect("correct");haptics.trigger("correct");announce(`${currentKana().kana}、せいかい！`);
      render("game");clearTimeout(feedbackTimer);feedbackTimer=setTimeout(completeAnswer,state.profile.settings.motion?900:120);
      return true;
    });
  }

  async function completeAnswer(){
    if(!canAdvanceCurrent(state.session,state.feedback))return false;
    return runExclusive(state,"advanceBusy",async()=>{
      if(!canAdvanceCurrent(state.session,state.feedback))return false;clearTimeout(feedbackTimer);
      state.session=advanceSession(state.session);state.feedback=null;state.hints=0;state.carriages=[];await storage.saveSession(state.session);
      if(state.dailyMode){state.dailyJourney=state.session.status==="completed"?completeDailyJourney(state.dailyJourney):revealDailyPiece(state.dailyJourney,state.session.currentIndex);state.dailyJourney=await storage.saveDailyJourney(state.dailyJourney);updateDailyHistory()}
      if(state.session.status==="completed"){
        const reward=applySessionRewards(state.profile,state.collections,summarizeSession(state.session));state.profile=reward.profile;state.collections=reward.collections;state.reward=reward;await Promise.all([storage.saveProfile(state.profile),storage.saveCollections(state.collections)]);audio.playEffect("arrival");haptics.trigger("arrival");router.navigate("reward");
      }else{audio.playEffect("running");render("game");playQuestionAudio()}
      return true;
    });
  }

  function playQuestionAudio(){setTimeout(async()=>{if(router.current()!=="game")return;const q=getCurrentQuestion(state.session);if(!q)return;if(q.audio?.type==="kana")audio.playKana(q.audio.key);else if(q.mode==="word-initial"){await audio.playPrompt("word-initial");if(router.current()==="game"&&getCurrentQuestion(state.session)?.id===q.id)audio.speak(q.prompt,{interrupt:false})}else if(q.mode==="ticket-match")audio.playPrompt("ticket",{ttsText:q.prompt});else if(q.mode==="carriage-order")audio.playPrompt("carriage",{ttsText:q.prompt});else if(q.mode==="platform-arrival")audio.playPrompt("platform",{ttsText:q.prompt});else if(q.mode==="trace")audio.playPrompt("trace",{ttsText:q.prompt});else audio.speak(q.audio?.fallbackText??q.prompt)},180)}
  function scheduleIdleHint(){idleTimer=setTimeout(()=>{if(router.current()!=="game"||state.feedback?.type==="correct")return;state.hints+=1;const q=getCurrentQuestion(state.session),target=[...app.querySelectorAll("[data-answer]")].find(node=>node.dataset.answer===String(q.answer))??app.querySelector(".idle-target");target?.classList.add("idle-hint");app.querySelector(".hint-bubble")?.classList.add("is-visible");audio.speak(q.mode==="trace"?"あおい てんから はじめよう":`${currentKana().kana}を さがしてみよう`);},6000)}

  async function saveProfile(){state.profile=await storage.saveProfile(state.profile);audio.setSettings({speechEnabled:state.profile.settings.voice,effectsEnabled:state.profile.settings.soundEffects});haptics.setEnabled(state.profile.settings.vibration)}
  async function handleSetting(target){const key=target.dataset.setting,raw=target.type==="checkbox"?target.checked:target.dataset.value;let value=raw;if(raw==="2"||raw==="3"||raw==="4"||raw==="6"||raw==="8")value=Number(raw);const parts=key.split(".");if(parts.length===2&&value===false){const map=state.profile.settings[parts[0]],remaining=Object.entries(map).filter(([id,on])=>on&&id!==parts[1]).map(([id])=>id);const none=parts[0]==="enabledRoutes"?!remaining.some(id=>isRouteUnlocked(id,state.mastery,state.profile.settings)):remaining.length===0;if(none){target.checked=true;toast(app,parts[0]==="enabledModes"?"問題の種類を1つ以上選んでください":"遊べる路線を1つ以上選んでください","info",3200);return}}if(parts.length===2)state.profile.settings[parts[0]][parts[1]]=value;else state.profile.settings[key]=value;await saveProfile();render("parent")}

  async function click(event){
    const button=event.target.closest("[data-action]"); if(!button)return;const action=button.dataset.action;
    if(["answer","add-carriage","check-trace","assisted-trace"].includes(action)){unlockAudioNonBlocking(audio);haptics.trigger("tap")}
    if(action==="setting"){await handleSetting(button);return} if(action==="home"){router.navigate("home");return} if(action==="back"){clearTimeout(feedbackTimer);if(canAdvanceCurrent(state.session,state.feedback))await completeAnswer();router.navigate("home");return}
    if(action==="start-daily"){await startDaily();return} if(action==="show-daily-reward"){state.dailyMode=true;const saved=state.dailyJourney.sessionId?await storage.getSession(state.dailyJourney.sessionId):null;if(saved?.status==="completed"){state.session=saved;const summary=summarizeSession(saved);state.reward={earnedStars:summary.correct+(summary.total>0&&summary.correct===summary.total?2:1),unlocked:[]}}router.navigate("reward");return}
    if(action==="start-route"){await startRoute(button.dataset.route);return} if(action==="resume"){state.dailyMode=state.dailyJourney.sessionId===state.session?.id;router.navigate("game");playQuestionAudio();return}
    if(action==="locked-route"){toast(app,"まえの ろせんで『もうすこし』の もじを ふやすと ひらくよ","info",3200);return}
    if(action==="replay-audio"){unlockAudioNonBlocking(audio);playQuestionAudio();return} if(action==="answer"){await answer(button.dataset.answer);return}
    if(action==="add-carriage"){const q=getCurrentQuestion(state.session);if(!state.carriages.includes(button.dataset.token))state.carriages.push(button.dataset.token);applyCarriageState(app,q,state.carriages);if(state.carriages.length===q.answer.length)await answer([...state.carriages]);return}
    if(action==="remove-carriage"){state.carriages.splice(Number(button.dataset.index),1);applyCarriageState(app,getCurrentQuestion(state.session),state.carriages);return}
    if(action==="clear-trace"){state.trace.clear();return} if(action==="check-trace"){const q=getCurrentQuestion(state.session),result=state.trace.evaluate(q.thresholds);if(result.passed)await answer("trace",{correct:true});else{const messages={start:"あおい てんから はじめよう","stay-on-guide":"せんろの うえを ゆっくり はしろう","follow-order":"ひかる じゅんばんに すすもう","trace-missing-part":"ひかっている ところを もうすこし","trace-a-little-more":"あと すこし なぞってみよう"};await answer("trace",{correct:false,hinted:true});state.feedback={type:"retry",message:messages[result.hint]??"もういちど やってみよう"};render("game")}return}
    if(action==="assisted-trace"){await answer("trace",{correct:true,hinted:true,hintCount:state.hints+1});return}
    if(action==="skip-animation"){if(!canAdvanceCurrent(state.session,state.feedback)||state.advanceBusy)return;clearTimeout(feedbackTimer);await completeAnswer();return}
    if(action==="play-again"){await startRoute(state.session.routeId);return}
    if(action==="collection"){state.collectionTab=button.dataset.tab??"trains";router.navigate("collection");return} if(action==="collection-tab"){state.collectionTab=button.dataset.tab;render("collection");return}
    if(action==="select-train"){const id=button.dataset.id;if(!isOwnedCollectionItem(state.collections,"trains",id,getTrainVisual))return;state.profile.selectedTrain=id;await saveProfile();render(router.current());toast(app,"この でんしゃで しゅっぱつ！","success");return}
    if(action==="select-background"){const id=button.dataset.id;if(!isOwnedCollectionItem(state.collections,"backgrounds",id,getSceneAsset))return;state.profile.selectedBackground=id;await saveProfile();render("collection");toast(app,"けしきを かえました","success");return}if(action==="play-whistle"){unlockAudioNonBlocking(audio);audio.playEffect("whistle");return}
    if(action==="parent-gate"){makeChallenge();router.navigate("parent-gate");return} if(action==="gate-answer"){if(Number(button.dataset.answer)===state.challenge.answer){const usage=await Promise.all([storage.getDailyUsage(7),storage.getDailyUsage(90)]);state.daily=usage[0];state.totalDuration=usage[1].reduce((sum,item)=>sum+item.durationMs,0);state.challenge=null;router.navigate("parent")}else{makeChallenge();render("parent-gate");toast(app,"もう一度お願いします")}return}
    if(action==="parent-tab"){state.parentTab=button.dataset.tab;state.selectedKana=null;render("parent");return} if(action==="kana-detail"){state.selectedKana=button.dataset.kana||null;render("parent");return}
    if(action==="export-data"){downloadText(`hiragana-train-${new Date().toISOString().slice(0,10)}.json`,await storage.exportBackup());toast(app,"バックアップを書き出しました","success");return}
    if(action==="choose-import"){app.querySelector("#importFile")?.click();return} if(action==="install-app"){if(state.deferredInstall){state.deferredInstall.prompt();await state.deferredInstall.userChoice;state.deferredInstall=null}else toast(app,"ブラウザのメニューから『ホーム画面に追加』を選べます","info",4000);return}
    if(action==="skip-reward-animation"){app.querySelector(".reward-screen,.daily-reward-screen")?.classList.add("animations-skipped");button.remove();return}if(action==="begin-reset"){if(confirm("すべての学習記録と設定を消します。続けますか？")&&prompt("確認のため「けす」と入力してください")==="けす"){await storage.reset();location.reload()}return}
  }

  app.addEventListener("click",click);app.addEventListener("change",async(event)=>{if(event.target.dataset.setting)await handleSetting(event.target);if(event.target.id==="importFile"&&event.target.files[0]){try{const text=await event.target.files[0].text(),info=await storage.inspectBackup(text);if(!info.valid)throw new Error(info.errors.join("、"));const s=info.summary;if(confirm(`バックアップ内容：\n文字 ${s.incomingMastery}件（新規 ${s.newMastery}・変更 ${s.changedMastery}）\nセッション ${s.incomingSessions}件（新規 ${s.newSessions}）\n星 ${s.currentStars} → ${s.incomingStars}個\n現在の記録と置き換えますか？`)){const result=await storage.importBackup(text,{mode:"replace"});if(!result.imported)throw new Error(result.errors?.join("、")||"保存できませんでした");location.reload()}}catch(error){toast(app,`読み込めませんでした：${error.message}`,"error",5000)}}});
  app.addEventListener("dragstart",event=>{const token=event.target.closest(".carriage-token");if(token)event.dataTransfer?.setData("text/plain",token.dataset.token)});app.addEventListener("dragover",event=>{if(event.target.closest(".carriage-slot"))event.preventDefault()});app.addEventListener("drop",event=>{const slot=event.target.closest(".carriage-slot");if(!slot)return;event.preventDefault();const token=event.dataTransfer?.getData("text/plain");if(token&&!state.carriages.includes(token)){const index=Number(slot.dataset.index);state.carriages.splice(index,0,token);state.carriages=state.carriages.slice(0,getCurrentQuestion(state.session).answer.length);applyCarriageState(app,getCurrentQuestion(state.session),state.carriages);if(state.carriages.length===getCurrentQuestion(state.session).answer.length)answer([...state.carriages])}});
  app.addEventListener("pointerdown",()=>{clearTimeout(idleTimer);if(router.current()==="game")scheduleIdleHint()},{passive:true});
  addEventListener("beforeinstallprompt",(event)=>{event.preventDefault();state.deferredInstall=event});addEventListener("online",()=>render());addEventListener("offline",()=>render());
  registerServiceWorker(app);router.start();
  return {storage,state,router};
}

async function registerServiceWorker(app){if(!("serviceWorker" in navigator)||location.protocol==="file:")return;try{const registration=await navigator.serviceWorker.register("./sw.js");registration.addEventListener("updatefound",()=>{const worker=registration.installing;worker?.addEventListener("statechange",()=>{if(worker.state==="installed"&&navigator.serviceWorker.controller){const banner=document.createElement("div");banner.className="update-banner";banner.innerHTML='<b>あたらしい バージョンが あります</b><button>こうしん</button>';banner.querySelector("button").onclick=()=>{let reloaded=false;const reloadOnce=()=>{if(reloaded)return;reloaded=true;location.reload()};navigator.serviceWorker.addEventListener("controllerchange",reloadOnce,{once:true});worker.postMessage({type:"SKIP_WAITING"});banner.querySelector("button").disabled=true};app.append(banner)}})})}catch{ /* Offline first visit: app remains usable. */ }}
