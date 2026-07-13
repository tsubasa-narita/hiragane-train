import test from "node:test";
import assert from "node:assert/strict";
import { KANA } from "../../src/data/kana.js";
import { createMastery, getMasteryMetrics, getMasteryState, recordAttempt } from "../../src/core/mastery.js";
import { allocateBuckets, scheduleSession } from "../../src/core/scheduler.js";

const DAY = 86_400_000;

test("習熟度は4段階を履歴から説明可能に判定する", () => {
  const start = Date.UTC(2026, 0, 1);
  let record = createMastery("a");
  assert.equal(getMasteryState(record), "new");
  record = recordAttempt(record, { mode: "sound-choice", correct: true, at: start });
  assert.equal(getMasteryState(record), "new");
  record = recordAttempt(record, { mode: "word-initial", correct: true, at: start + 1_000 });
  assert.equal(getMasteryState(record), "almost");
  record = recordAttempt(record, { mode: "trace", correct: true, at: start + DAY });
  assert.equal(getMasteryState(record), "mastered");
  assert.equal(record.dueAt, new Date(start + DAY + 7 * DAY).toISOString());
});

test("誤答は出題済み状態をnewへ戻さず復習期限を10分後へ近づける", () => {
  const at = Date.UTC(2026, 0, 1);
  let record = createMastery("a", { seen: 4, correct: 3, streak: 3 });
  record = recordAttempt(record, { mode: "sound-choice", correct: false, at });
  assert.equal(getMasteryState(record), "practicing");
  assert.equal(record.dueAt, new Date(at + 10 * 60_000).toISOString());
  assert.equal(getMasteryMetrics(record, at + 11 * 60_000).isDue, true);
});

test("4/6/8問の配分は40/35/25に最も近い整数になる", () => {
  assert.deepEqual(allocateBuckets(4), { new: 2, due: 1, weak: 1 });
  assert.deepEqual(allocateBuckets(6), { new: 2, due: 2, weak: 2 });
  assert.deepEqual(allocateBuckets(8), { new: 3, due: 3, weak: 2 });
});

test("スケジューラは期限文字を含め、文字と形式を連続重複させず必須3分類を含む", () => {
  const now = Date.UTC(2026, 0, 10);
  const routeKana = KANA.filter(({ routeId }) => routeId === "a");
  const mastery = new Map();
  mastery.set("a", createMastery("a", { seen: 3, correct: 2, dueAt: new Date(now - DAY).toISOString() }));
  mastery.set("i", createMastery("i", { seen: 3, correct: 1, incorrect: 2, dueAt: new Date(now + DAY).toISOString() }));
  const scheduled = scheduleSession({ kana: routeKana, count: 6, mastery, now, random: () => 0.2 });
  assert.equal(scheduled.length, 6);
  assert.ok(scheduled.some(({ kanaId, source }) => kanaId === "a" && source === "due"));
  for (let index = 1; index < scheduled.length; index += 1) {
    assert.notEqual(scheduled[index].kanaId, scheduled[index - 1].kanaId);
    assert.notEqual(scheduled[index].mode, scheduled[index - 1].mode);
  }
  assert.ok(scheduled.some(({ mode }) => mode === "sound-choice"));
  assert.ok(scheduled.some(({ mode }) => mode === "word-initial"));
  assert.ok(scheduled.some(({ mode }) => mode === "trace"));
});

test("候補3文字・8問でも100通りの乱数で連続重複しない", () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    let state = seed;
    const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const scheduled = scheduleSession({ count: 8, routeIds: ["ya"], random });
    for (let index = 1; index < scheduled.length; index += 1) {
      assert.notEqual(scheduled[index].kanaId, scheduled[index - 1].kanaId, `seed ${seed}`);
      assert.notEqual(scheduled[index].mode, scheduled[index - 1].mode, `seed ${seed}`);
    }
  }
});
