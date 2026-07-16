import { ROUTES } from "../data/routes.js";
import { KANA_BY_ID } from "../data/kana.js";
import { getRouteUnlockProgress, isRouteUnlocked } from "../core/rewards.js";
import { getMasteryState } from "../core/mastery.js";
import { getSceneAsset, getTrainVisual, TRAIN_VISUAL_ASSETS } from "../data/visual-assets.js";
import { escapeHtml, topbar } from "./components.js";
import { dailyHomeCard } from "./daily.js";

export function homeView(state) {
  const { profile, collections, mastery, recommendation, activeSession, dailyJourney, dailyHistory = [] } = state;
  const train = getTrainVisual(profile.selectedTrain) ?? TRAIN_VISUAL_ASSETS[0];
  const scene = getSceneAsset(profile.selectedBackground);
  const unlockedTrains = TRAIN_VISUAL_ASSETS.filter((item) => collections.trains[item.id]);
  const recommended = ROUTES.find(({ id }) => id === recommendation?.routeId) ?? ROUTES[0];
  const routeSettings = profile.settings;
  return `${topbar({ online: navigator.onLine })}
  <main class="home-screen">
    ${dailyJourney && profile.settings.dailyAdventure !== false ? dailyHomeCard({ journey: dailyJourney, history: dailyHistory, profile }) : `<section class="hero-card" style="--scene:url('${scene.src}')">
      <div class="hero-shade"></div><div class="hero-copy"><span class="kicker">でんしゃで しゅっぱつ！</span><h2>きょうは どの<br><em>ひらがな</em>に あえるかな？</h2>
      <div class="hero-stats"><span>⭐ <b>${profile.stars}</b></span><span>🚉 <b>${profile.journeys}</b></span></div></div>
      <img class="hero-train" src="${train.src}" alt="${escapeHtml(train.name)}">
      <div class="hero-rail" aria-hidden="true"></div>
    </section>`}
    ${activeSession ? `<button class="resume-card" data-action="resume"><span class="resume-card__icon">▶</span><span><small>とちゅうから</small><b>${escapeHtml(ROUTES.find(({id}) => id === activeSession.routeId)?.name ?? "れんしゅう")}の つづき</b></span><i>あと ${activeSession.questions.length - activeSession.currentIndex}もん</i></button>` : ""}
    <section class="recommend-card"><div><span class="section-label">きょうの おすすめ</span><h2>${escapeHtml(recommended.name)}</h2><p>${recommendation?.reason ?? "あたらしい もじに あいにいこう"}</p></div><button class="primary-button" data-action="start-route" data-route="${recommended.id}"><span>🚅</span><b>しゅっぱつ！</b></button></section>
    <section class="section-block"><div class="section-heading"><div><span class="section-label">えらべる せんろ</span><h2>ろせんず</h2></div><span class="counter">12ろせん・71もじ</span></div>
      <div class="route-map">${ROUTES.map((route, index) => routeCard(route, index, mastery, routeSettings)).join("")}</div>
    </section>
    <section class="section-block"><div class="section-heading"><div><span class="section-label">すきな でんしゃ</span><h2>きょうの しゃりょう</h2></div><button class="text-link" data-action="collection" data-tab="trains">ずかんを みる ›</button></div>
      <div class="train-strip">${unlockedTrains.map((item) => `<button class="mini-train ${item.id === train.id ? "is-selected" : ""}" data-action="select-train" data-id="${item.id}" aria-pressed="${item.id === train.id}"><img src="${item.src}" alt=""><b>${escapeHtml(item.name)}</b></button>`).join("")}</div>
    </section>
    <nav class="home-nav" aria-label="コレクション"><button data-action="collection" data-tab="stamps"><span>🚉</span><b>スタンプ</b></button><button data-action="collection" data-tab="tickets"><span>🎫</span><b>きっぷ</b></button><button data-action="collection" data-tab="backgrounds"><span>🖼️</span><b>アルバム</b></button><button data-action="collection" data-tab="trains"><span>🚅</span><b>ずかん</b></button></nav>
  </main>`;
}

function routeCard(route, index, mastery, settings) {
  const unlocked = isRouteUnlocked(route.id, mastery, settings);
  const progress = getRouteUnlockProgress(route.id, mastery, settings);
  const learned = route.kanaIds.filter((id) => getMasteryState(mastery.get(id)) === "mastered").length;
  const scene = getSceneAsset(route.theme);
  const glyphs = route.kanaIds.map((id) => KANA_BY_ID.get(id)?.kana).join("");
  return `<button class="route-card theme-${route.theme} ${unlocked ? "" : "is-locked"}" data-action="${unlocked ? "start-route" : "locked-route"}" data-route="${route.id}" style="--i:${index};--thumb:url('${scene.src}')">
    <span class="route-card__line">${index + 1}</span><span class="route-card__copy"><b>${escapeHtml(route.name)}</b><small>${escapeHtml(glyphs)}</small><i>${unlocked ? `${learned}/${route.kanaIds.length} おぼえたよ` : `🔒 あと ${Math.max(0, progress.required - progress.current)}もじ`}</i></span><span class="route-card__arrow">${unlocked ? "›" : ""}</span>
  </button>`;
}
