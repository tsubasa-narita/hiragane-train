import { KANA_BY_ID } from "../data/kana.js";
import { getRoute } from "../data/routes.js";
import { getSceneAsset, getTrainVisual } from "../data/visual-assets.js";
import { MODE_INFO, escapeHtml, topbar } from "./components.js";
import { dailyGameProgress } from "./daily.js";

export function gameView({ session, profile, question, feedback, hintCount = 0, dailyJourney = null }) {
  const route = getRoute(session.routeId);
  const scene = getSceneAsset(route.theme);
  const train = getTrainVisual(profile.selectedTrain);
  const mode = MODE_INFO[question.mode];
  return `${topbar({ back: true, progress: { current: session.currentIndex, total: session.questions.length }, online: navigator.onLine })}
  <main class="game-screen" style="--scene:url('${scene.src}')">
    <section class="game-stage"><div class="game-scene"></div><div class="game-rail"></div><img class="game-train" src="${train.src}" alt="">
      <span class="station-pill">${session.currentIndex + 1}ばんめの えき</span>
    </section>
    ${dailyGameProgress(dailyJourney, session.currentIndex + (feedback?.type === "correct" ? 1 : 0))}
    <section class="question-card ${feedback ? `has-feedback feedback-${feedback.type}` : ""}" data-mode="${question.mode}">
      <div class="mode-label"><span>${mode[1]}</span><b>${mode[0]}</b></div>
      <h1>${escapeHtml(question.prompt)}</h1>
      <button class="listen-button idle-target" data-action="replay-audio"><span>▶</span><b>もういちど きく</b></button>
      ${renderInteraction(question)}
      <p class="gentle-message" role="status">${escapeHtml(feedback?.message ?? "ゆっくり えらんでね")}</p>
      ${feedback?.type==="correct"?`<button class="skip-animation" data-action="skip-animation">えんしゅつを スキップ</button>`:""}
    </section>
    <div class="hint-bubble ${hintCount ? "is-visible" : ""}" aria-live="polite"><span>🚅</span><b>${escapeHtml(hintText(question))}</b></div>
  </main>`;
}

function renderInteraction(question) {
  if (question.mode === "word-initial") return `<div class="word-picture"><span>${escapeHtml(question.image.value)}</span><b>${escapeHtml(question.word)}</b></div>${choices(question, "glyph")}`;
  if (question.mode === "ticket-match") return `<div class="ticket-sample"><small>みほん</small><b>${escapeHtml(question.sample.kana)}</b></div><div class="ticket-grid">${question.choices.map((choice) => `<button class="ticket-choice idle-target ${choice.id===question.answer?"is-answer":""}" style="--rot:${safeNumber(choice.rotation,-8,8)}deg;--scale:${safeNumber(choice.scale,.7,1.3)}" data-action="answer" data-answer="${escapeHtml(choice.id)}"><i></i><b>${escapeHtml(choice.kana)}</b></button>`).join("")}</div>`;
  if (question.mode === "carriage-order") return carriageOrder(question);
  if (question.mode === "platform-arrival") return `<div class="platform-grid">${question.choices.map((choice) => `<button class="platform-choice idle-target style-${safeVehicleColor(choice.vehicleColor)} ${choice.id===question.answer?"is-answer":""}" data-action="answer" data-answer="${escapeHtml(choice.id)}"><span class="platform-number">${safeNumber(choice.platform,1,3)}</span><span class="choice-train">🚆</span><b>${escapeHtml(choice.kana)}</b><i></i></button>`).join("")}</div>`;
  if (question.mode === "glyph-discrimination") return `<div class="compare-focus"><span>よ〜く みよう</span><b>${KANA_BY_ID.get(question.kanaId).kana}</b></div>${choices(question, "discrimination")}`;
  return choices(question, "glyph");
}

function choices(question, variant) {
  return `<div class="answer-grid answer-grid--${variant}">${question.choices.map((choice) => `<button class="answer-choice idle-target ${choice.id===question.answer?"is-answer":""}" data-action="answer" data-answer="${escapeHtml(choice.id)}" aria-label="${escapeHtml(choice.ariaLabel)}"><span>${escapeHtml(choice.kana)}</span></button>`).join("")}</div>`;
}

function carriageOrder(question) {
  return `<div class="word-picture compact"><span>${escapeHtml(question.image.value)}</span><b>${escapeHtml(question.word)}</b></div>
    <div class="carriage-slots" aria-label="ならべた かしゃ"><span class="engine">🚂</span>${question.answer.map((_, index) => `<button class="carriage-slot" data-action="remove-carriage" data-index="${index}"><small>${index + 1}</small></button>`).join("")}</div>
    <div class="carriage-pool">${question.tokens.map((token) => `<button class="carriage-token idle-target" draggable="true" data-action="add-carriage" data-token="${escapeHtml(token.id)}"><b>${escapeHtml(token.glyph)}</b><i></i></button>`).join("")}</div>`;
}

function safeNumber(value,min,max){const number=Number(value);return Number.isFinite(number)?Math.max(min,Math.min(max,number)):min}
function safeVehicleColor(value){return ["sky","sun","leaf","berry"].includes(value)?value:"sky"}

function hintText(question) {
  const kana = KANA_BY_ID.get(question.kanaId)?.kana;
  if (question.mode === "carriage-order") return "えと おなじ じゅんに、ひだりから タッチしてね";
  if (question.mode === "ticket-match") return `みほんの「${kana}」と おなじ きっぷが ひかっているよ`;
  if (question.mode === "platform-arrival") return `「${kana}」の でんしゃを さがしてね`;
  return `「${kana}」を さがしてみよう。せいかいが ひかっているよ`;
}

export function applyCarriageState(root, question, tokens) {
  const byId = new Map(question.tokens.map((item) => [item.id, item]));
  root.querySelectorAll(".carriage-slot").forEach((slot, index) => {
    const token = byId.get(tokens[index]);
    slot.innerHTML = token ? `<small>${index + 1}</small><b>${escapeHtml(token.glyph)}</b>` : `<small>${index + 1}</small>`;
    slot.classList.toggle("is-filled", Boolean(token));
  });
  root.querySelectorAll(".carriage-token").forEach((button) => { button.disabled = tokens.includes(button.dataset.token); });
}
