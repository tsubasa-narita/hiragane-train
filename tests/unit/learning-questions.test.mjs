import test from "node:test";
import assert from "node:assert/strict";
import { KANA, QUESTION_MODES } from "../../src/data/kana.js";
import { generateQuestion, isCorrectAnswer, validateQuestion } from "../../src/core/questions.js";
import { getTraceGuide } from "../../src/data/trace-guides.js";

test("7形式すべてが有効な問題モデルを返す", () => {
  for (const mode of QUESTION_MODES) {
    const question = generateQuestion("a", mode, { random: () => 0.4, choiceCount: 3, id: `q-${mode}` });
    assert.deepEqual(validateQuestion(question), [], mode);
    assert.equal(question.mode, mode);
    if (mode === "carriage-order") assert.equal(isCorrectAnswer(question, question.answer), true);
    else if (mode !== "trace") assert.equal(isCorrectAnswer(question, question.answer), true);
  }
});

test("71文字×7形式の全497モデルが完全である", () => {
  for (const item of KANA) {
    for (const mode of QUESTION_MODES) {
      const question = generateQuestion(item.id, mode, { random: () => 0.61, choiceCount: 3, id: `${item.id}-${mode}` });
      assert.deepEqual(validateQuestion(question), [], `${item.id}/${mode}`);
    }
  }
});

test("を・んは先頭文字ではなく含まれる位置を問う", () => {
  for (const id of ["wo", "n"]) {
    const question = generateQuestion(id, "word-initial", { random: () => 0 });
    assert.equal(question.wordMode, "contains");
    assert.ok(question.targetIndex > 0);
    assert.ok(question.prompt.includes("はいっている"));
  }
});

test("貨車ならべは2〜3文字でタップとドラッグに対応する", () => {
  const question = generateQuestion("ki", "carriage-order", { random: () => 0.8 });
  assert.ok(question.tokens.length >= 2 && question.tokens.length <= 3);
  assert.deepEqual(question.interaction, ["tap", "drag"]);
  assert.equal(isCorrectAnswer(question, [...question.answer].reverse()), false);
});

test("音声となぞりのキー・しきい値は各担当APIと一致する", () => {
  const sound = generateQuestion("a", "sound-choice");
  assert.equal(sound.audio.key, "あ");
  const trace = generateQuestion("a", "trace");
  assert.equal(trace.traceGuideKey, "あ");
  assert.ok(getTraceGuide(trace.traceGuideKey));
  assert.deepEqual(trace.thresholds, { guideCoverage: 0.60, insideRatio: 0.65, checkpointRatio: 0.70 });
});

test("形式別の欠落・型違い・不正列挙・過長表示文字列を拒否する", () => {
  const corruptions = {
    "sound-choice": (question) => { delete question.audio; },
    "word-initial": (question) => { question.image.value = "🚂".repeat(20); },
    "ticket-match": (question) => { question.choices[0].style = "javascript"; },
    "carriage-order": (question) => { question.word = 42; },
    "platform-arrival": (question) => { question.choices[0].vehicleColor = "transparent"; question.choices[0].platform = 99; },
    "glyph-discrimination": (question) => { question.choices[0].ariaLabel = "あ".repeat(200); },
    trace: (question) => { question.glyph = "あ".repeat(200); question.thresholds.guideCoverage = 2; },
  };
  for (const mode of QUESTION_MODES) {
    const question = structuredClone(generateQuestion("a", mode, { id: `strict-${mode}`, choiceCount: 3 }));
    corruptions[mode](question);
    assert.ok(validateQuestion(question).length > 0, mode);
  }
});

test("選択肢payloadの不足・余分なDOM項目・文字ID不一致を拒否する", () => {
  const missing = structuredClone(generateQuestion("a", "sound-choice", { id: "missing-choice" }));
  delete missing.choices[0].ariaLabel;
  assert.ok(validateQuestion(missing).length);

  const extra = structuredClone(generateQuestion("a", "ticket-match", { id: "extra-choice" }));
  extra.choices[0].html = "<img src=x onerror=alert(1)>";
  assert.ok(validateQuestion(extra).length);

  const mismatch = structuredClone(generateQuestion("a", "platform-arrival", { id: "mismatch-choice" }));
  mismatch.choices[0].kana = "ん";
  assert.ok(validateQuestion(mismatch).length);
});
