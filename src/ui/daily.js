import { DAILY_PIECES, getDailyWeek } from "../core/daily.js";
import { getDailySurprise } from "../data/daily-surprises.js";
import { confetti, escapeHtml, topbar } from "./components.js";

export function dailyHomeCard({ journey, history = [], profile }) {
  const surprise = getDailySurprise(journey.surpriseId);
  const complete = journey.status === "completed";
  const active = journey.status === "in-progress";
  const action = complete ? "show-daily-reward" : "start-daily";
  const button = complete ? "きょうの でんしゃを みる" : active ? `つづきから　あと ${DAILY_PIECES - journey.revealed}もん` : "4もんで ひみつを あけよう";
  return `<section class="daily-card ${complete ? "is-complete" : ""}" style="--daily-color:${surprise.color}">
    <div class="daily-card__heading"><div><span>まいにち 1かい</span><h1>${complete ? escapeHtml(surprise.name) : "きょうの ひみつでんしゃ"}</h1><p>${complete ? escapeHtml(surprise.description) : "もんだいを とくと、すこしずつ みえてくるよ"}</p></div><div class="daily-stars"><small>おほしさま</small><b>${profile.stars}</b></div></div>
    ${dailyPuzzle(journey, { label: complete ? surprise.name : "まだ ひみつの電車" })}
    <button class="daily-start" type="button" data-action="${action}"><span aria-hidden="true" class="daily-start__mark"></span><b>${button}</b><i>${complete ? "もう いちど みられるよ" : `${journey.revealed}/${DAILY_PIECES} ピース`}</i></button>
    ${dailyWeekRail(history)}
  </section>`;
}

export function dailyGameProgress(journey, previewRevealed = journey?.revealed ?? 0) {
  if (!journey) return "";
  const preview = { ...journey, revealed: Math.min(DAILY_PIECES, previewRevealed) };
  return `<aside class="daily-game-progress" aria-label="ひみつでんしゃ ${preview.revealed}/${DAILY_PIECES} ピース"><div>${dailyPuzzle(preview, { compact: true, label: "ひみつでんしゃの途中経過" })}</div><span><small>ひみつでんしゃ</small><b>${preview.revealed === DAILY_PIECES ? "ぜんぶ みえた！" : `あと ${DAILY_PIECES - preview.revealed}もん`}</b></span><div class="daily-piece-dots">${Array.from({ length: DAILY_PIECES }, (_, index) => `<i class="${index < preview.revealed ? "is-open" : ""}"></i>`).join("")}</div></aside>`;
}

export function dailyRewardView({ profile, reward, dailyJourney, dailyHistory = [] }) {
  const surprise = getDailySurprise(dailyJourney.surpriseId);
  const monthLabel = new Intl.DateTimeFormat("ja-JP", { month: "long" }).format(new Date(dailyJourney.completedAt));
  return `${topbar({ title: "ひみつ はっけん！", online: navigator.onLine })}<main class="daily-reward-screen ${profile.settings.shortRewards ? "is-short" : ""}" style="--daily-color:${surprise.color}">${confetti(profile.settings.shortRewards ? 8 : 40)}
    <section class="daily-reward-visual"><img src="${surprise.src}" alt="${escapeHtml(surprise.name)}"><div><span>きょうの でんしゃは…</span><h1>${escapeHtml(surprise.name)}</h1><p>${escapeHtml(surprise.description)}</p></div></section>
    <section class="night-ticket-card"><div class="night-ticket-art"><img src="${surprise.src}" alt=""><i></i></div><div><small>${monthLabel}の おやすみきっぷ</small><h2>きょうも さいごまで できた！</h2><p>${new Date(dailyJourney.completedAt).toLocaleDateString("ja-JP", { month: "long", day: "numeric" })}</p></div><b class="night-ticket-punch" aria-label="獲得済み">済</b></section>
    <section class="daily-earned"><div><small>もらった おほしさま</small><b>${reward.earnedStars}こ</b></div><p>まちがえても、さいごまで がんばったから きっぷが もらえたよ。</p></section>
    <section class="daily-week-card"><div class="daily-week-heading"><small>こんしゅうの きろく</small><b>${dailyHistory.filter((item) => item.status === "completed" && getDailyWeek(dailyHistory).some((day) => day.dateKey === item.dateKey)).length}/7 にち</b></div>${dailyWeekRail(dailyHistory)}</section>
    <div class="reward-actions"><button class="skip-reward" data-action="skip-reward-animation">えんしゅつを スキップ</button><button class="primary-button" data-action="play-again">もう 1ろせん はしる</button><button class="secondary-button" data-action="home">また あした</button></div>
  </main>`;
}

export function dailyPuzzle(journey, options = {}) {
  const surprise = getDailySurprise(journey.surpriseId);
  const revealed = journey.status === "completed" ? DAILY_PIECES : Math.max(0, Number(journey.revealed) || 0);
  if (revealed >= DAILY_PIECES) return `<figure class="daily-puzzle ${options.compact ? "is-compact" : ""} is-revealed"><img src="${surprise.src}" alt="${escapeHtml(options.label ?? surprise.name)}"></figure>`;
  return `<figure class="daily-puzzle ${options.compact ? "is-compact" : ""}" role="img" aria-label="${escapeHtml(options.label ?? "ひみつの電車")}">${Array.from({ length: DAILY_PIECES }, (_, index) => `<span class="daily-puzzle__tile tile-${index + 1} ${index < revealed ? "is-open" : ""}" style="--daily-image:url('${surprise.src}')"><i>${index + 1}</i></span>`).join("")}</figure>`;
}

export function dailyWeekRail(history) {
  return `<div class="daily-week" aria-label="7日間のおやすみきっぷ">${getDailyWeek(history).map((day) => {
    const complete = day.journey?.status === "completed";
    const surprise = complete ? getDailySurprise(day.journey.surpriseId) : null;
    return `<div class="daily-day ${complete ? "is-complete" : ""} ${day.isToday ? "is-today" : ""}"><small>${day.label}</small><span>${surprise ? `<img src="${surprise.src}" alt="">` : ""}</span></div>`;
  }).join("")}</div>`;
}
