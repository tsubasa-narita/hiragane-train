export const MODE_INFO = Object.freeze({
  "sound-choice": ["おとで えらぶ", "🔊", "おとを きいて もじを えらびます"],
  "word-initial": ["ことばの もじ", "🖼️", "えを みて ことばの もじを えらびます"],
  "ticket-match": ["きっぷ あわせ", "🎫", "おなじ もじの きっぷを さがします"],
  "carriage-order": ["かしゃ ならべ", "🚃", "ことばの じゅんに かしゃを つなぎます"],
  "platform-arrival": ["ホーム とうちゃく", "🚉", "もじの でんしゃを ホームへ いれます"],
  "glyph-discrimination": ["にたもじ みつけ", "👀", "よく にた もじを みわけます"],
  trace: ["せんろ なぞり", "✏️", "ゆびで もじの せんろを なぞります"],
});

export const MASTERY_VIEW = Object.freeze({
  new: ["はじめまして", "○", "state-new"],
  practicing: ["れんしゅうちゅう", "◔", "state-practicing"],
  almost: ["もうすこし", "◕", "state-almost"],
  mastered: ["おぼえたよ", "●", "state-mastered"],
});

export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char]));
}

export function iconButton(icon, label, action, extra = "") {
  return `<button class="icon-button ${extra}" type="button" data-action="${action}" aria-label="${escapeHtml(label)}"><span aria-hidden="true">${icon}</span></button>`;
}

export function topbar({ title = "ひらがなでんしゃ", back = false, progress = null, online = true } = {}) {
  const progressHtml = progress ? `<div class="journey-progress" aria-label="${progress.current + 1}/${progress.total}もんめ"><i style="--progress:${Math.round((progress.current / progress.total) * 100)}%"></i><b>${progress.current + 1}</b><span>/ ${progress.total}</span></div>` : "";
  return `<header class="topbar">
    ${back ? iconButton("‹", "もどる", "back", "back-button") : `<button class="mini-brand" data-action="home" aria-label="ホームへ"><span>あ</span><b>ひらがな<br>でんしゃ</b></button>`}
    ${progressHtml || `<h1 class="topbar__title">${escapeHtml(title)}</h1>`}
    <div class="topbar__actions"><span class="net-dot ${online ? "is-online" : ""}" title="${online ? "オンライン" : "オフライン"}"></span>${iconButton("⚙", "おうちのかたへ", "parent-gate")}</div>
  </header>`;
}

export function toast(host, message, kind = "info", duration = 2400) {
  const node = document.createElement("div");
  node.className = `toast toast--${kind}`;
  node.setAttribute("role", "status");
  node.textContent = message;
  host.append(node);
  requestAnimationFrame(() => node.classList.add("is-visible"));
  setTimeout(() => { node.classList.remove("is-visible"); setTimeout(() => node.remove(), 250); }, duration);
}

export function formatDuration(ms = 0) {
  const minutes = Math.round(ms / 60000);
  return minutes < 1 ? "1分みまん" : `${minutes}分`;
}

export function downloadText(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const anchor = Object.assign(document.createElement("a"), { href: url, download: filename });
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function confetti(count = 30) {
  return `<div class="confetti" aria-hidden="true">${Array.from({ length: count }, (_, index) => `<i style="--x:${(index * 37) % 100}%;--delay:${(index % 8) * .09}s;--color:${["#ffcf35", "#ff7965", "#49bedc", "#63c689", "#a77be0"][index % 5]}"></i>`).join("")}</div>`;
}

export function emptyState(icon, title, text) {
  return `<div class="empty-state"><span>${icon}</span><b>${escapeHtml(title)}</b><p>${escapeHtml(text)}</p></div>`;
}
