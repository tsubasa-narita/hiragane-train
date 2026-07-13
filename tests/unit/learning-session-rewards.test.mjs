import test from "node:test";
import assert from "node:assert/strict";
import { createMastery, recordAttempt } from "../../src/core/mastery.js";
import { applySessionRewards, createDefaultCollections, evaluateCollectionUnlocks, isRouteUnlocked } from "../../src/core/rewards.js";
import { createSession, advanceSession, restoreSession, submitAnswer, summarizeSession, validateSession } from "../../src/core/session.js";
import { createDefaultProfile } from "../../src/core/storage.js";

test("セッションは誤答で留まり、正解で進み、完了集計と復帰ができる", () => {
  const now = Date.UTC(2026, 0, 1);
  let session = createSession({ routeId: "a", count: 4, now, random: () => 0.3 });
  const restored = restoreSession(session, { now: now + 1000 });
  assert.equal(restored.resumable, true);
  const question = session.questions[0];
  const wrong = submitAnswer(session, "not-answer", createMastery(question.kanaId), { at: now + 1000 });
  assert.equal(wrong.correct, false);
  assert.equal(wrong.session.currentIndex, 0);
  const right = submitAnswer(wrong.session, question.answer, wrong.mastery, { at: now + 2000, hinted: true });
  session = advanceSession(right.session, { at: now + 3000 });
  assert.equal(session.currentIndex, 1);
  while (session.status === "in-progress") {
    const current = session.questions[session.currentIndex];
    const result = submitAnswer(session, current.answer, createMastery(current.kanaId), { at: now + 4000 + session.currentIndex });
    session = advanceSession(result.session, { at: now + 5000 + session.currentIndex });
  }
  const summary = summarizeSession(session);
  assert.equal(summary.status, "completed");
  assert.equal(summary.total, 4);
  assert.equal(summary.correct, 4);
  assert.equal(summary.attempts, 5);
});

test("解放条件・既存選択車両例外・星報酬・スタンプ・切符が機能する", () => {
  const mastery = new Map();
  const start = Date.UTC(2026, 0, 1);
  for (const id of ["a", "i"]) {
    let record = createMastery(id);
    record = recordAttempt(record, { mode: "sound-choice", correct: true, at: start });
    record = recordAttempt(record, { mode: "word-initial", correct: true, at: start + 1 });
    mastery.set(id, record);
  }
  assert.equal(isRouteUnlocked("ka", mastery), true);
  assert.equal(isRouteUnlocked("voiced", mastery), false);

  const profile = { ...createDefaultProfile(), stars: 49, selectedTrain: "kagayaki" };
  const unlocked = evaluateCollectionUnlocks(profile, createDefaultCollections());
  assert.ok(unlocked.collections.trains.kagayaki.legacy);
  const reward = applySessionRewards(profile, unlocked.collections, {
    status: "completed", routeId: "a", correct: 4, total: 4,
  });
  assert.equal(reward.earnedStars, 6);
  assert.equal(reward.profile.stars, 55);
  assert.ok(reward.collections.trains.n700s);
  assert.equal(reward.collections.stamps.a.length, 1);
  assert.equal(reward.collections.tickets.length, 1);
});

test("復帰セッションは形式固有payload・回答履歴・結果の細工を拒否する", () => {
  const now = Date.UTC(2026, 0, 1);
  const original = createSession({ routeId: "a", count: 4, now, random: () => 0.4 });
  const brokenQuestion = structuredClone(original);
  brokenQuestion.questions[0].prompt = "x".repeat(1000);
  assert.ok(validateSession(brokenQuestion).length);

  const current = original.questions[0];
  const answered = submitAnswer(original, current.answer, createMastery(current.kanaId), { at: now + 1000 }).session;
  const brokenAttempt = structuredClone(answered);
  brokenAttempt.attempts[0].response = { html: "<script>" };
  assert.ok(validateSession(brokenAttempt).length);

  const brokenResult = structuredClone(answered);
  brokenResult.results[current.id].attempts = 100000;
  assert.ok(validateSession(brokenResult).length);
});

test("日本語トークンを含む貨車回答は安全な復帰データとして有効", () => {
  const schedule = ["sound-choice", "word-initial", "ticket-match", "carriage-order"].map((mode, index) => ({
    kanaId: ["a", "i", "u", "e"][index], mode, source: "new",
  }));
  let session = createSession({ id: "carriage-safe", routeId: "a", schedule, now: Date.UTC(2026, 0, 1), random: () => 0.3 });
  session.currentIndex = 3;
  const question = session.questions[3];
  session = submitAnswer(session, question.answer, createMastery(question.kanaId), { at: Date.UTC(2026, 0, 1, 0, 0, 1) }).session;
  assert.deepEqual(validateSession(session), []);
});
