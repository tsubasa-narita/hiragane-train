import { AUDIO_MANIFEST, getKanaAudio, getPromptAudio, listAudioAssets } from '../data/audio-manifest.js';

const DEFAULT_SETTINGS = Object.freeze({ speechEnabled: true, effectsEnabled: true, volume: 0.92 });

function safeBaseUrl(path) {
  if (typeof document === 'undefined') return path;
  try { return new URL(path, document.baseURI).href; } catch { return path; }
}

export function pickJapaneseVoice(voices = []) {
  const japanese = voices.filter((voice) => /^ja(?:-|_)/i.test(voice.lang ?? ''));
  return japanese.sort((a, b) => {
    const score = (voice) => {
      const name = `${voice.name ?? ''} ${voice.voiceURI ?? ''}`;
      return (voice.localService ? 100 : 0)
        + (/haruka|ayumi|sayaka|nanami|kyoko|otoya/i.test(name) ? 25 : 0)
        + (voice.default ? 5 : 0);
    };
    return score(b) - score(a);
  })[0] ?? null;
}

function audioPlayback(AudioClass, entry, volume, onCreate) {
  if (!AudioClass || !entry?.src) return Promise.reject(new Error('fixed-audio-unavailable'));
  return new Promise((resolve, reject) => {
    let settled = false;
    const audio = new AudioClass(safeBaseUrl(entry.src));
    audio.preload = 'auto';
    audio.volume = volume;
    const timeout = setTimeout(() => finish(false, new Error(`Timed out playing ${entry.src}`)), 15_000);
    const finish = (ok, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      audio.onended = null;
      audio.onerror = null;
      audio.onabort = null;
      audio.onstalled = null;
      ok ? resolve({ audio, ...value }) : reject(value);
    };
    audio.__cancelHiraganaTrainPlayback = () => finish(false, new Error('playback-cancelled'));
    onCreate?.(audio);
    audio.onended = () => finish(true, { source: 'fixed' });
    audio.onerror = () => finish(false, new Error(`Unable to load ${entry.src}`));
    audio.onabort = () => finish(false, new Error(`Playback aborted for ${entry.src}`));
    audio.onstalled = () => finish(false, new Error(`Playback stalled for ${entry.src}`));
    try {
      const playResult = audio.play();
      if (playResult?.catch) playResult.catch((error) => finish(false, error));
    } catch (error) {
      finish(false, error);
    }
  });
}

function speechPlayback(synthesis, UtteranceClass, text, { locale, volume, rate = 0.82, pitch = 1.06 }) {
  if (!synthesis || !UtteranceClass || !text) return Promise.resolve({ source: 'silent', ok: false });
  return new Promise((resolve) => {
    let timeout;
    const finish = (result) => {
      clearTimeout(timeout);
      resolve(result);
    };
    try {
      const utterance = new UtteranceClass(text);
      utterance.lang = locale || 'ja-JP';
      utterance.volume = volume;
      utterance.rate = rate;
      utterance.pitch = pitch;
      const voice = pickJapaneseVoice(synthesis.getVoices?.() ?? []);
      if (voice) utterance.voice = voice;
      utterance.onend = () => finish({ source: 'tts', ok: true, voice: voice?.name ?? null });
      utterance.onerror = () => finish({ source: 'silent', ok: false });
      timeout = setTimeout(() => finish({ source: 'silent', ok: false }), 15_000);
      synthesis.speak(utterance);
    } catch {
      finish({ source: 'silent', ok: false });
    }
  });
}

const EFFECTS = Object.freeze({
  correct: [[659, 0, 0.10, 'sine'], [880, 0.09, 0.18, 'sine']],
  departure: [[392, 0, 0.14, 'triangle'], [523, 0.13, 0.18, 'triangle'], [659, 0.29, 0.24, 'triangle']],
  door: [[330, 0, 0.10, 'square'], [262, 0.13, 0.10, 'square']],
  running: [[110, 0, 0.38, 'triangle'], [147, 0.05, 0.35, 'sine']],
  whistle: [[784, 0, 0.34, 'sine'], [988, 0.03, 0.31, 'sine']],
  arrival: [[659, 0, 0.13, 'sine'], [523, 0.12, 0.16, 'sine'], [392, 0.27, 0.24, 'sine']],
});

export function createSfxSynth({ AudioContextClass } = {}) {
  const ContextClass = AudioContextClass
    ?? globalThis.AudioContext
    ?? globalThis.webkitAudioContext;
  let context = null;

  async function unlock() {
    if (!ContextClass) return false;
    try {
      context ??= new ContextClass();
      if (context.state === 'suspended') await context.resume();
      return context.state !== 'closed';
    } catch {
      return false;
    }
  }

  async function play(name, volume = 0.24) {
    const notes = EFFECTS[name];
    if (!notes || !(await unlock())) return false;
    const start = context.currentTime + 0.01;
    for (const [frequency, offset, duration, type] of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start + offset);
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), start + offset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + duration + 0.02);
    }
    return true;
  }

  function close() {
    const closing = context?.close?.();
    context = null;
    return closing;
  }

  return Object.freeze({ unlock, play, close, names: Object.freeze(Object.keys(EFFECTS)) });
}

export function createAudioController({
  manifest = AUDIO_MANIFEST,
  AudioClass = globalThis.Audio,
  speechSynthesis = globalThis.speechSynthesis,
  UtteranceClass = globalThis.SpeechSynthesisUtterance,
  AudioContextClass,
  initialSettings = {},
} = {}) {
  let settings = { ...DEFAULT_SETTINGS, ...initialSettings };
  let currentAudio = null;
  let playSequence = 0;
  const sfx = createSfxSynth({ AudioContextClass });

  function setSettings(patch) {
    settings = {
      ...settings,
      ...patch,
      volume: Math.max(0, Math.min(1, Number(patch?.volume ?? settings.volume))),
    };
    return getSettings();
  }

  function getSettings() {
    return { ...settings };
  }

  function stopSpeech(invalidate = true) {
    if (invalidate) playSequence += 1;
    try { speechSynthesis?.cancel?.(); } catch { /* no-op */ }
    if (currentAudio) {
      try {
        currentAudio.__cancelHiraganaTrainPlayback?.();
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch { /* no-op */ }
      currentAudio = null;
    }
  }

  async function playEntry(entry, { interrupt = true, ttsText, rate, pitch } = {}) {
    if (!settings.speechEnabled) return { source: 'disabled', ok: false };
    if (interrupt) stopSpeech(true);
    const sequence = playSequence;
    if (entry?.src) {
      try {
        const result = await audioPlayback(AudioClass, entry, settings.volume, (audio) => { currentAudio = audio; });
        if (currentAudio === result.audio) currentAudio = null;
        if (sequence !== playSequence) return { source: 'cancelled', ok: false };
        return { source: 'fixed', ok: true };
      } catch {
        if (sequence !== playSequence) return { source: 'cancelled', ok: false };
        // Missing/corrupt/cached-out fixed audio must never make the app mute.
      }
    }
    const result = await speechPlayback(speechSynthesis, UtteranceClass, ttsText ?? entry?.text, {
      locale: entry?.locale ?? manifest.locale ?? 'ja-JP',
      volume: settings.volume,
      rate,
      pitch,
    });
    return sequence === playSequence ? result : { source: 'cancelled', ok: false };
  }

  function playKana(kana, options) {
    const entry = manifest.kana?.[kana] ?? getKanaAudio(kana);
    return playEntry(entry, { ...options, ttsText: kana, rate: 0.72, pitch: 1.04 });
  }

  function playPrompt(key, options) {
    const entry = manifest.prompts?.[key] ?? getPromptAudio(key);
    return playEntry(entry, options);
  }

  function speak(text, options) {
    return playEntry(null, { ...options, ttsText: text });
  }

  async function playEffect(name, volume = 0.24) {
    if (!settings.effectsEnabled) return false;
    return sfx.play(name, Math.min(volume, settings.volume));
  }

  function preload(entries = listAudioAssets(), limit = 12) {
    if (!AudioClass || !settings.speechEnabled) return [];
    return entries.slice(0, Math.max(0, limit)).map((entry) => {
      try {
        const audio = new AudioClass(safeBaseUrl(entry.src));
        audio.preload = 'metadata';
        return audio;
      } catch {
        return null;
      }
    }).filter(Boolean);
  }

  async function unlock() {
    return sfx.unlock();
  }

  return Object.freeze({
    getSettings,
    setSettings,
    playKana,
    playPrompt,
    speak,
    playEffect,
    preload,
    unlock,
    stop: stopSpeech,
    close: sfx.close,
  });
}
