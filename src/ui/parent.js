import { KANA, KANA_BY_ID } from "../data/kana.js";
import { ROUTES } from "../data/routes.js";
import { getMasteryMetrics, getMasteryState, getRecentGrowth, getWeakestMastery, summarizeMastery } from "../core/mastery.js";
import { recommendRoute } from "../core/scheduler.js";
import { MODE_INFO, MASTERY_VIEW, escapeHtml, formatDuration, topbar } from "./components.js";

export function parentGateView(challenge) {
  return `${topbar({ back:true,title:"おうちのかたへ",online:navigator.onLine })}<main class="gate-screen"><section class="gate-card"><span class="gate-icon">🧑</span><h1>おうちのかたへ</h1><p>設定や学習記録を開きます。<br>お子さまの誤操作を防ぐため、計算してください。</p><div class="math-challenge"><b>${challenge.a} ＋ ${challenge.b} ＝ ?</b><div>${challenge.choices.map((n)=>`<button data-action="gate-answer" data-answer="${n}">${n}</button>`).join("")}</div></div><small>答えをタップしてください</small></section></main>`;
}

export function parentView({ profile, mastery, daily, totalDuration=0, storageKind, warning, tab="dashboard", selectedKana=null }) {
  const summary=summarizeMastery(mastery), weak=getWeakestMastery(mastery,5), growth=getRecentGrowth(mastery), recommendation=recommendRoute({mastery});
  return `${topbar({back:true,title:"保護者メニュー",online:navigator.onLine})}<main class="parent-screen"><header class="parent-hero"><div><span>おうちのかたへ</span><h1>学びのレポート</h1></div><span class="privacy-badge">🔒 端末内だけに保存</span></header>
  ${storageKind==="memory"||warning?`<div class="storage-warning"><b>⚠️ 記録を永続保存できません</b><p>${escapeHtml(warning??"このタブを閉じると記録が消える可能性があります。JSONを書き出してください。")}</p></div>`:""}
  <nav class="parent-tabs">${[["dashboard","記録"],["letters","文字別"],["settings","設定"],["data","データ"]].map(([id,label])=>`<button data-action="parent-tab" data-tab="${id}" class="${tab===id?"is-active":""}">${label}</button>`).join("")}</nav>
  <section class="parent-content">${tabContent(tab,{profile,mastery,daily,totalDuration,summary,weak,growth,recommendation,selectedKana})}</section></main>`;
}

function tabContent(tab,s) {
  if(tab==="dashboard") return dashboard(s);
  if(tab==="letters") return letters(s);
  if(tab==="settings") return settings(s.profile);
  return dataPanel();
}

function dashboard({profile,daily,totalDuration,summary,weak,growth,recommendation}) {
  const weekly=daily.reduce((n,d)=>n+d.durationMs,0),max=Math.max(1,...daily.map(d=>d.durationMs));
  return `<div class="report-stats"><article><span>⏱</span><b>${formatDuration(totalDuration)}</b><small>総学習時間</small></article><article><span>🚉</span><b>${profile.journeys}回</b><small>とうちゃく</small></article><article><span>⭐</span><b>${profile.stars}こ</b><small>おほしさま</small></article></div>
  <article class="report-card"><div class="report-heading"><h2>7日間のあそんだ時間</h2><b>${formatDuration(weekly)}</b></div><div class="usage-chart">${daily.map((d,i)=>`<div><i style="height:${Math.max(5,(d.durationMs/max)*100)}%"></i><small>${i===6?"今日":new Date(`${d.date}T00:00`).toLocaleDateString("ja-JP",{weekday:"short"})}</small></div>`).join("")}</div></article>
  <article class="report-card"><h2>ひらがなの育ち</h2><div class="mastery-summary">${Object.entries(MASTERY_VIEW).map(([id,v])=>`<div class="${v[2]}"><span>${v[1]}</span><b>${summary[id].length}</b><small>${v[0]}</small></div>`).join("")}</div></article>
  <div class="report-split"><article class="report-card"><h2>もう一度会いたい文字</h2>${weak.length?`<div class="weak-list">${weak.map(({record,reasons})=>`<button data-action="kana-detail" data-kana="${record.id}"><b>${KANA_BY_ID.get(record.id).kana}</b><span>${escapeHtml(reasons.join("・"))}</span></button>`).join("")}</div>`:`<p class="muted">まだデータがありません。</p>`}</article><article class="report-card recommendation"><span>次のおすすめ</span><h2>${escapeHtml(ROUTES.find(r=>r.id===recommendation?.routeId)?.name??"あいうえお線")}</h2><p>新しい文字・復習時期・苦手傾向から選んでいます。</p></article></div>
  ${growth.length?`<article class="report-card"><h2>最近のびた文字</h2><div class="growth-list">${growth.map(({id})=>`<span>${KANA_BY_ID.get(id).kana}</span>`).join("")}</div></article>`:""}`;
}

function letters({mastery,selectedKana}) {
  if(selectedKana){const kana=KANA_BY_ID.get(selectedKana),record=mastery.get(selectedKana),metrics=getMasteryMetrics(record),state=getMasteryState(record),view=MASTERY_VIEW[state];return `<button class="inline-back" data-action="kana-detail" data-kana="">‹ 一覧へ</button><article class="kana-detail"><div class="kana-detail__hero ${view[2]}"><b>${kana.kana}</b><span>${view[1]} ${view[0]}</span><small>${kana.word} ${kana.emoji}</small></div><div class="detail-stats"><div><b>${record.seen}</b><small>出会った回数</small></div><div><b>${Math.round(metrics.accuracy*100)}%</b><small>正解率</small></div><div><b>${record.streak}</b><small>連続正解</small></div><div><b>${record.hintCount}</b><small>ヒント</small></div></div><h3>あそびごとの成績</h3><div class="mode-results">${Object.entries(MODE_INFO).map(([id,v])=>{const st=record.modeStats[id]??{seen:0,correct:0};return `<div><span>${v[1]} ${v[0]}</span><b>${st.correct}/${st.seen}</b></div>`}).join("")}</div><h3>最近のれきし</h3><div class="attempt-history">${record.history.length?[...record.history].reverse().map(h=>`<span class="${h.correct?"ok":"retry"}">${h.correct?"✓":"↻"} ${MODE_INFO[h.mode][0]} <small>${new Date(h.at).toLocaleDateString("ja-JP")}</small></span>`).join(""):"まだ記録がありません"}</div></article>`}
  return `<div class="letter-legend">${Object.entries(MASTERY_VIEW).map(([id,v])=>`<span class="${v[2]}">${v[1]} ${v[0]}</span>`).join("")}</div><div class="letter-report-grid">${KANA.map(k=>{const state=getMasteryState(mastery.get(k.id)),v=MASTERY_VIEW[state];return `<button class="${v[2]}" data-action="kana-detail" data-kana="${k.id}"><b>${k.kana}</b><small>${v[1]}</small></button>`}).join("")}</div>`;
}

function settings(profile) {const p=profile.settings;return `<div class="settings-stack"><article class="report-card"><h2>まいにちの おたのしみ</h2>${toggle("今日の秘密電車","4問で完成する1日1回のおやすみ冒険", "dailyAdventure",p.dailyAdventure)}</article><article class="report-card"><h2>1回の問題数</h2><div class="segmented">${[4,6,8].map(n=>`<button data-action="setting" data-setting="sessionLength" data-value="${n}" class="${p.sessionLength===n?"is-active":""}">${n}もん</button>`).join("")}</div></article><article class="report-card"><h2>問題の種類</h2>${Object.entries(MODE_INFO).map(([id,v])=>toggle(v[1]+" "+v[0],v[2],`enabledModes.${id}`,p.enabledModes[id])).join("")}</article><article class="report-card"><h2>音・動き</h2>${toggle("読み上げ音声","固定音声を優先し、ない文だけ端末音声", "voice",p.voice)}${toggle("効果音","発車・走行・正解・到着の音", "soundEffects",p.soundEffects)}${toggle("振動","正解と発車を短い振動でお知らせ", "vibration",p.vibration)}${toggle("アニメーション","電車とごほうびの動き", "motion",p.motion)}${toggle("ごほうびを短く","到着演出をコンパクトに表示", "shortRewards",p.shortRewards)}</article><article class="report-card"><h2>選択肢</h2><div class="segmented">${[[2,"2こ"],["auto","自動"],[3,"3こ"]].map(([n,l])=>`<button data-action="setting" data-setting="choiceCount" data-value="${n}" class="${p.choiceCount===n?"is-active":""}">${l}</button>`).join("")}</div></article><article class="report-card"><h2>路線</h2>${ROUTES.map(r=>toggle(r.name,r.kanaIds.map(id=>KANA_BY_ID.get(id).kana).join(""),`enabledRoutes.${r.id}`,p.enabledRoutes[r.id])).join("")}${toggle("すべての路線を開く","解放条件を使わず自由に選べます", "unlockAllRoutes",p.unlockAllRoutes)}</article></div>`}

function toggle(title,sub,key,on){return `<label class="setting-row"><span><b>${escapeHtml(title)}</b><small>${escapeHtml(sub)}</small></span><input type="checkbox" data-setting="${key}" ${on?"checked":""}><i></i></label>`}
function dataPanel(){return `<div class="settings-stack"><article class="report-card data-card"><span>💾</span><div><h2>バックアップを書き出す</h2><p>学習記録と設定をJSONファイルに保存します。</p></div><button data-action="export-data">書き出す</button></article><article class="report-card data-card"><span>📥</span><div><h2>バックアップを読み込む</h2><p>内容を確認してから、現在の記録と置き換えます。</p></div><button data-action="choose-import">ファイルを選ぶ</button><input id="importFile" type="file" accept="application/json,.json" hidden></article><article class="report-card install-card"><span>📱</span><div><h2>ホーム画面に追加</h2><p>オフラインでも、アプリのようにすぐ遊べます。</p></div><button data-action="install-app">追加する</button></article><article class="danger-zone"><h2>すべての記録を消す</h2><p>元に戻せません。大人向け確認をもう一度行います。</p><button data-action="begin-reset">記録を初期化</button></article></div>`}
