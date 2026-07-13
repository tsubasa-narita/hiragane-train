"use strict";

const LETTERS = [
  { kana: "あ", word: "あり", emoji: "🐜" },
  { kana: "い", word: "いぬ", emoji: "🐕" },
  { kana: "う", word: "うみ", emoji: "🌊" },
  { kana: "え", word: "えき", emoji: "🚉" },
  { kana: "お", word: "おにぎり", emoji: "🍙" },
];

const TRAINS = [
  { id: "hayabusa", name: "はやぶさ", series: "E5けい", image: "./assets/trains/hayabusa.webp", color: "#42bbc4" },
  { id: "doctor-yellow", name: "ドクターイエロー", series: "923がた", image: "./assets/trains/doctor-yellow-v2.webp", color: "#f3c21d" },
  { id: "komachi", name: "こまち", series: "E6けい", image: "./assets/trains/komachi.webp", color: "#e33e40" },
];

const STORAGE_KEY = "hiragana-train-progress-v1";
const defaultProgress = { stars: 0, journeys: 0, learned: [], selectedTrain: "hayabusa", sound: true };
let progress = loadProgress();
let round = 0;
let locked = false;
let currentSpeech = "";
let audioContext;
let holdTimer;
let tracing = false;
let traceDistance = 0;
let lastTracePoint = null;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const screens = {
  home: $("#homeScreen"),
  play: $("#playScreen"),
  trace: $("#traceScreen"),
  complete: $("#completeScreen"),
};

function loadProgress() {
  try {
    return { ...defaultProgress, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
  } catch {
    return { ...defaultProgress };
  }
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

function selectedTrain() {
  return TRAINS.find((train) => train.id === progress.selectedTrain) || TRAINS[0];
}

function showScreen(name) {
  Object.entries(screens).forEach(([key, screen]) => screen.classList.toggle("screen--active", key === name));
  $("#journeyDots").classList.toggle("is-visible", name === "play" || name === "trace");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderTrainPicker() {
  const host = $("#trainOptions");
  host.innerHTML = TRAINS.map((train) => `
    <button class="train-option" type="button" data-train="${train.id}" aria-pressed="${train.id === progress.selectedTrain}">
      <img src="${train.image}" alt="" />
      <b>${train.name}</b>
      <small>${train.series}</small>
    </button>`).join("");

  $$(".train-option").forEach((button) => button.addEventListener("click", () => chooseTrain(button.dataset.train)));
  updateTrainImages();
}

function chooseTrain(id) {
  if (id === progress.selectedTrain) {
    speak(`${selectedTrain().name}だよ。かっこいいね！`);
    return;
  }
  progress.selectedTrain = id;
  saveProgress();
  $$(".train-option").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.train === id)));
  const image = $("#heroTrain");
  image.classList.add("is-changing");
  setTimeout(() => {
    updateTrainImages();
    image.classList.remove("is-changing");
    playChime(440, 660);
  }, 180);
}

function updateTrainImages() {
  const train = selectedTrain();
  [$("#heroTrain"), $("#completeTrain")].forEach((image) => {
    image.src = train.image;
    image.alt = `${train.series} ${train.name}`;
  });
}

function startJourney() {
  round = 0;
  locked = false;
  updateDots();
  showScreen("play");
  playDepartureSound();
  showQuestion();
}

function showQuestion() {
  if (round >= LETTERS.length - 1) {
    showTrace();
    return;
  }

  showScreen("play");
  locked = false;
  const item = LETTERS[round];
  const isWordRound = round === 2;
  $("#stationName").textContent = `${round + 1}ばんめの えき`;
  $("#wordPicture").textContent = isWordRound ? item.emoji : "";
  $("#wordPicture").classList.toggle("is-visible", isWordRound);
  $("#questionLabel").textContent = isWordRound ? `「${item.word}」の さいしょは？` : "おとを きいてね";
  $("#questionText").textContent = isWordRound ? `「${item.word}」の ${item.kana}` : `「${item.kana}」は どれかな？`;
  currentSpeech = isWordRound ? `${item.word}。${item.word}の、${item.kana}、は、どれかな？` : `${item.kana}。${item.kana}、は、どれかな？`;

  const choices = shuffled([item.kana, ...pickDistractors(item.kana, 2)]);
  $("#answerGrid").innerHTML = choices.map((kana) => `<button class="answer-button" type="button" data-kana="${kana}" aria-label="${kana}">${kana}</button>`).join("");
  $$(".answer-button").forEach((button) => button.addEventListener("click", () => answer(button, item.kana)));
  $("#gentleHint").textContent = "おおきな もじを タッチしてね";
  setTimeout(() => speak(currentSpeech), 280);
}

function pickDistractors(correct, count) {
  return shuffled(LETTERS.map((item) => item.kana).filter((kana) => kana !== correct)).slice(0, count);
}

function shuffled(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function answer(button, correct) {
  if (locked) return;
  if (button.dataset.kana !== correct) {
    button.classList.remove("is-try-again");
    void button.offsetWidth;
    button.classList.add("is-try-again");
    $("#gentleHint").textContent = "だいじょうぶ。もういちど きいてみよう！";
    speak(`おしい！ ${correct}、は、どれかな？`);
    setTimeout(() => button.classList.remove("is-try-again"), 500);
    return;
  }

  locked = true;
  button.classList.add("is-correct");
  round += 1;
  updateDots();
  playSuccess();
  speak(`${correct}！ せいかい！ しゅっぱつ！`);
  showSuccessPop();
  setTimeout(showQuestion, 1350);
}

function updateDots() {
  $$("#journeyDots span").forEach((dot, index) => dot.classList.toggle("done", index < round));
}

function showSuccessPop() {
  const pop = $("#successPop");
  pop.classList.add("is-visible");
  setTimeout(() => pop.classList.remove("is-visible"), 900);
}

function showTrace() {
  const item = LETTERS[LETTERS.length - 1];
  showScreen("trace");
  $("#traceKana").textContent = item.kana;
  $("#traceNext").disabled = true;
  $("#traceCheer").textContent = "せんろの うえを なぞってね";
  traceDistance = 0;
  lastTracePoint = null;
  requestAnimationFrame(() => resetCanvas(item.kana));
  currentSpeech = `${item.kana}、の、せんろを、ゆびで、なぞってみよう！`;
  setTimeout(() => speak(currentSpeech), 250);
}

function resetCanvas(kana = LETTERS[LETTERS.length - 1].kana) {
  const canvas = $("#traceCanvas");
  const ctx = canvas.getContext("2d");
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * ratio));
  canvas.height = Math.max(1, Math.floor(rect.height * ratio));
  ctx.scale(ratio, ratio);
  ctx.clearRect(0, 0, rect.width, rect.height);
  ctx.fillStyle = "#f4fbfc";
  ctx.fillRect(0, 0, rect.width, rect.height);
  const size = rect.width * 0.78;
  ctx.font = `900 ${size}px "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(10, rect.width * 0.055);
  ctx.strokeStyle = "#b7d8de";
  ctx.setLineDash([12, 11]);
  ctx.strokeText(kana, rect.width / 2, rect.height / 2 + size * 0.04);
  ctx.fillStyle = "rgba(255,255,255,.65)";
  ctx.fillText(kana, rect.width / 2, rect.height / 2 + size * 0.04);
  ctx.setLineDash([]);
  ctx.fillStyle = "#4da7c2";
  ctx.beginPath();
  ctx.arc(rect.width * .35, rect.height * .22, 8, 0, Math.PI * 2);
  ctx.fill();
  $("#traceTrain").style.transform = "translate(0, 0) rotate(0deg)";
}

function tracePoint(event) {
  const canvas = $("#traceCanvas");
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function startTrace(event) {
  tracing = true;
  lastTracePoint = tracePoint(event);
  $("#traceCanvas").setPointerCapture(event.pointerId);
}

function drawTrace(event) {
  if (!tracing || !lastTracePoint) return;
  const point = tracePoint(event);
  const distance = Math.hypot(point.x - lastTracePoint.x, point.y - lastTracePoint.y);
  if (distance > 45) {
    lastTracePoint = point;
    return;
  }
  traceDistance += distance;
  const canvas = $("#traceCanvas");
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.strokeStyle = "#ffbd2e";
  ctx.lineWidth = Math.max(18, canvas.getBoundingClientRect().width * .07);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(238,142,24,.25)";
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(lastTracePoint.x, lastTracePoint.y);
  ctx.lineTo(point.x, point.y);
  ctx.stroke();
  ctx.restore();

  const angle = Math.atan2(point.y - lastTracePoint.y, point.x - lastTracePoint.x) * 180 / Math.PI;
  $("#traceTrain").style.transform = `translate(${point.x - 27}px, ${point.y - 29}px) rotate(${angle}deg)`;
  lastTracePoint = point;

  if (traceDistance > 150 && $("#traceNext").disabled) {
    $("#traceNext").disabled = false;
    $("#traceCheer").textContent = "すごい！ せんろが できたよ！";
    playChime(520, 780);
    speak("すごい！ できたね！");
  }
}

function endTrace() {
  tracing = false;
  lastTracePoint = null;
}

function finishTrace() {
  if ($("#traceNext").disabled) return;
  round = LETTERS.length;
  updateDots();
  progress.stars += 5;
  progress.journeys += 1;
  progress.learned = [...new Set([...progress.learned, ...LETTERS.map((item) => item.kana)])];
  saveProgress();
  createConfetti();
  showScreen("complete");
  updateTrainImages();
  playFanfare();
  setTimeout(() => speak(`やったね！ ${selectedTrain().name}が、しゅうてんに、とうちゃくしました！`), 300);
}

function createConfetti() {
  const colors = ["#ffcc32", "#f06d51", "#3ab8dd", "#52bd79", "#a272d9"];
  $("#confetti").innerHTML = Array.from({ length: 30 }, (_, index) => `<i style="left:${Math.random() * 100}%;background:${colors[index % colors.length]};animation-delay:${Math.random() * 2}s;animation-duration:${2 + Math.random() * 1.8}s"></i>`).join("");
}

function speak(text) {
  if (!progress.sound || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ja-JP";
  utterance.rate = 0.78;
  utterance.pitch = 1.12;
  utterance.volume = 1;
  const voices = window.speechSynthesis.getVoices();
  const japaneseVoice = voices.find((voice) => voice.lang.toLowerCase().startsWith("ja"));
  if (japaneseVoice) utterance.voice = japaneseVoice;
  window.speechSynthesis.speak(utterance);
}

function getAudioContext() {
  if (!progress.sound) return null;
  audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

function tone(frequency, start, duration, type = "sine", volume = 0.08) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + start);
  gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + start + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration + 0.03);
}

function playChime(first = 460, second = 690) { tone(first, 0, .18); tone(second, .14, .28); }
function playSuccess() { tone(523, 0, .15); tone(659, .12, .15); tone(784, .24, .3); }
function playDepartureSound() { tone(392, 0, .13, "triangle"); tone(523, .16, .13, "triangle"); tone(659, .32, .3, "triangle"); }
function playFanfare() { [523, 659, 784, 1047].forEach((note, index) => tone(note, index * .14, index === 3 ? .5 : .2, "triangle", .09)); }

function toggleSound(enabled = !progress.sound) {
  progress.sound = enabled;
  saveProgress();
  $("#soundButton span").textContent = enabled ? "🔊" : "🔇";
  $("#soundToggle").checked = enabled;
  if (!enabled && "speechSynthesis" in window) window.speechSynthesis.cancel();
  if (enabled) playChime();
}

function openParentDialog() {
  clearTimeout(holdTimer);
  $("#parentButton").classList.remove("is-holding");
  $("#starsStat").textContent = progress.stars;
  $("#journeysStat").textContent = progress.journeys;
  $("#lettersStat").textContent = progress.learned.length;
  $("#learnedLetters").innerHTML = progress.learned.length
    ? progress.learned.map((letter) => `<span>${letter}</span>`).join("")
    : '<span class="empty">さいしょの しゅっぱつを まっています</span>';
  $("#soundToggle").checked = progress.sound;
  $("#parentDialog").showModal();
}

function goHome() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  round = 0;
  updateDots();
  showScreen("home");
}

function bindEvents() {
  $("#startButton").addEventListener("click", startJourney);
  $("#againButton").addEventListener("click", startJourney);
  $("#backHomeButton").addEventListener("click", goHome);
  $("#homeButton").addEventListener("click", goHome);
  $("#replayButton").addEventListener("click", () => { playChime(392, 523); speak(currentSpeech); });
  $("#welcomeSpeak").addEventListener("click", () => speak("でんしゃをえらんで、しゅっぱつ！ ひらがなを、みつけよう！"));
  $("#soundButton").addEventListener("click", () => toggleSound());
  $("#soundToggle").addEventListener("change", (event) => toggleSound(event.target.checked));
  $("#traceNext").addEventListener("click", finishTrace);
  $("#clearTrace").addEventListener("click", () => {
    traceDistance = 0;
    $("#traceNext").disabled = true;
    $("#traceCheer").textContent = "せんろの うえを なぞってね";
    resetCanvas();
  });

  const canvas = $("#traceCanvas");
  canvas.addEventListener("pointerdown", startTrace);
  canvas.addEventListener("pointermove", drawTrace);
  canvas.addEventListener("pointerup", endTrace);
  canvas.addEventListener("pointercancel", endTrace);

  const parentButton = $("#parentButton");
  parentButton.addEventListener("pointerdown", () => {
    parentButton.classList.add("is-holding");
    holdTimer = setTimeout(openParentDialog, 1200);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((eventName) => parentButton.addEventListener(eventName, () => {
    clearTimeout(holdTimer);
    parentButton.classList.remove("is-holding");
  }));
  parentButton.addEventListener("click", (event) => {
    if (event.detail === 0) openParentDialog();
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
}

renderTrainPicker();
bindEvents();
$("#soundButton span").textContent = progress.sound ? "🔊" : "🔇";
$("#soundToggle").checked = progress.sound;
registerServiceWorker();
