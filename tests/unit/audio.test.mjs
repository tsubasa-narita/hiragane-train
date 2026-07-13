import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AUDIO_MANIFEST, listAudioAssets } from '../../src/data/audio-manifest.js';
import { createAudioController, createSfxSynth, pickJapaneseVoice } from '../../src/core/audio.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('manifest contains all 71 kana and twelve shared prompts', () => {
  assert.equal(Object.keys(AUDIO_MANIFEST.kana).length, 71);
  assert.equal(Object.keys(AUDIO_MANIFEST.prompts).length, 12);
  assert.equal(listAudioAssets().length, 83);
});

test('every fixed clip is a non-empty RIFF/WAVE file', () => {
  for (const entry of listAudioAssets()) {
    const file = path.join(root, ...entry.src.split('/'));
    const data = fs.readFileSync(file);
    assert.ok(data.length >= 1024, entry.src);
    assert.equal(data.toString('ascii', 0, 4), 'RIFF', entry.src);
    assert.equal(data.toString('ascii', 8, 12), 'WAVE', entry.src);
  }
});

test('Japanese local voices are preferred over remote or foreign voices', () => {
  const selected = pickJapaneseVoice([
    { name: 'English', lang: 'en-US', localService: true },
    { name: 'Remote Japanese', lang: 'ja-JP', localService: false },
    { name: 'Microsoft Haruka', lang: 'ja-JP', localService: true },
  ]);
  assert.equal(selected.name, 'Microsoft Haruka');
});

class SuccessfulAudio {
  constructor(src) { this.src = src; SuccessfulAudio.instances.push(this); }
  play() { queueMicrotask(() => this.onended?.()); return Promise.resolve(); }
  pause() {}
}
SuccessfulAudio.instances = [];

class FailedAudio {
  play() { return Promise.reject(new Error('404')); }
  pause() {}
}

class PendingAudio {
  play() { return Promise.resolve(); }
  pause() {}
}

class FakeUtterance {
  constructor(text) { this.text = text; }
}

function fakeSynthesis() {
  return {
    spoken: [],
    cancelled: 0,
    getVoices: () => [{ name: 'Haruka', lang: 'ja-JP', localService: true }],
    speak(utterance) { this.spoken.push(utterance); queueMicrotask(() => utterance.onend?.()); },
    cancel() { this.cancelled += 1; },
  };
}

test('fixed audio is always attempted first', async () => {
  SuccessfulAudio.instances.length = 0;
  const synthesis = fakeSynthesis();
  const audio = createAudioController({ AudioClass: SuccessfulAudio, speechSynthesis: synthesis, UtteranceClass: FakeUtterance });
  const result = await audio.playKana('あ');
  assert.equal(result.source, 'fixed');
  assert.equal(synthesis.spoken.length, 0);
  assert.match(SuccessfulAudio.instances[0].src, /assets\/audio\/kana\/a\.wav$/);
});

test('failed fixed audio falls back to Japanese TTS', async () => {
  const synthesis = fakeSynthesis();
  const audio = createAudioController({ AudioClass: FailedAudio, speechSynthesis: synthesis, UtteranceClass: FakeUtterance });
  const result = await audio.playKana('あ');
  assert.equal(result.source, 'tts');
  assert.equal(synthesis.spoken[0].text, 'あ');
  assert.equal(synthesis.spoken[0].lang, 'ja-JP');
  assert.equal(synthesis.spoken[0].voice.name, 'Haruka');
});

test('speech and effects settings are independent and never throw without browser APIs', async () => {
  const audio = createAudioController({ AudioClass: undefined, speechSynthesis: undefined, UtteranceClass: undefined, AudioContextClass: null });
  audio.setSettings({ speechEnabled: false, effectsEnabled: false, volume: 4 });
  assert.deepEqual(audio.getSettings(), { speechEnabled: false, effectsEnabled: false, volume: 1 });
  assert.equal((await audio.playKana('あ')).source, 'disabled');
  assert.equal(await audio.playEffect('correct'), false);
});

test('interrupting fixed speech settles the old request without starting stale TTS', async () => {
  const synthesis = fakeSynthesis();
  const audio = createAudioController({ AudioClass: PendingAudio, speechSynthesis: synthesis, UtteranceClass: FakeUtterance });
  const pending = audio.playKana('あ');
  audio.stop();
  assert.deepEqual(await pending, { source: 'cancelled', ok: false });
  assert.equal(synthesis.spoken.length, 0);
});

test('Web Audio effects schedule local oscillator notes', async () => {
  const oscillators = [];
  const parameter = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  class FakeContext {
    constructor() { this.state = 'running'; this.currentTime = 2; this.destination = {}; }
    createOscillator() {
      const node = { frequency: parameter, connect: (next) => next, start: (time) => { node.started = time; }, stop: (time) => { node.stopped = time; } };
      oscillators.push(node);
      return node;
    }
    createGain() { return { gain: parameter, connect: (next) => next }; }
    close() { this.state = 'closed'; }
  }
  const synth = createSfxSynth({ AudioContextClass: FakeContext });
  assert.equal(await synth.play('whistle'), true);
  assert.equal(oscillators.length, 2);
  assert.ok(oscillators.every((node) => node.stopped > node.started));
});
