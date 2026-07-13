import { getRoute } from "../data/routes.js";
import { getSceneAsset, getTrainVisual, getStampAsset, TRAIN_VISUAL_BY_ID, SCENE_BY_ID } from "../data/visual-assets.js";
import { confetti, escapeHtml, topbar } from "./components.js";

export function rewardsView({ profile, session, reward }) {
  const route=getRoute(session.routeId), scene=getSceneAsset(route.theme), train=getTrainVisual(profile.selectedTrain), stamp=getStampAsset(route.theme);
  return `${topbar({ title:"とうちゃく！", online:navigator.onLine })}<main class="reward-screen ${profile.settings.shortRewards?"is-short":""}" style="--scene:url('${scene.src}')">${confetti(profile.settings.shortRewards?8:34)}<section class="arrival-world"><div class="arrival-copy"><span>ぜんぶ できた！</span><h1>しゅうてん<br><em>とうちゃく！</em></h1></div><img src="${train.src}" alt="${escapeHtml(train.name)}"><div class="arrival-rail"></div></section>
  <section class="reward-card"><div class="earned-stars"><span>⭐</span><div><small>もらったよ</small><b>おほしさま ${reward.earnedStars}こ</b></div></div><div class="reward-items"><div><img src="${stamp.src}" alt=""><b>${escapeHtml(route.shortName)}スタンプ</b></div><div><span>🎫</span><b>とうちゃくきっぷ</b></div></div>${unlockHtml(reward.unlocked)}</section>
  <div class="reward-actions"><button class="skip-reward" data-action="skip-reward-animation">えんしゅつを スキップ</button><button class="primary-button" data-action="play-again">🚅 もういっかい！</button><button class="secondary-button" data-action="home">ろせんずへ もどる</button></div></main>`;
}

function unlockHtml(unlocked) {
  if (!unlocked?.length) return "";
  return `<div class="unlock-panel"><span>✨ あたらしい たからもの！</span>${unlocked.map((item)=>{const asset=item.type==="train"?TRAIN_VISUAL_BY_ID.get(item.id):SCENE_BY_ID.get(item.id);return `<div>${item.type==="train"?`<img src="${asset.src}" alt="">`:`<img class="scene" src="${asset.src}" alt="">`}<b>${escapeHtml(asset.name)}</b></div>`}).join("")}</div>`;
}
