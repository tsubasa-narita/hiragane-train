import test from "node:test";
import assert from "node:assert/strict";
import {
  DAILY_PIECES, beginDailyJourney, chooseDailySurprise, completeDailyJourney,
  createDailyJourney, getDailyWeek, localDateKey, revealDailyPiece, validateDailyJourney,
} from "../../src/core/daily.js";
import { DAILY_SURPRISES } from "../../src/data/daily-surprises.js";
import { createStorage } from "../../src/core/storage.js";

test("daily journey uses a local date and a valid mystery train", () => {
  const journey = createDailyJourney({ date: new Date(2026, 6, 14, 23, 30) });
  assert.equal(journey.dateKey, "2026-07-14");
  assert.ok(DAILY_SURPRISES.some(({ id }) => id === journey.surpriseId));
  assert.deepEqual(validateDailyJourney(journey), []);
  assert.equal(localDateKey(new Date(2026, 0, 2)), "2026-01-02");
});

test("daily selection avoids all recently seen trains when possible", () => {
  const first = chooseDailySurprise("2026-07-14", []);
  const otherIds = DAILY_SURPRISES.filter(({ id }) => id !== first.id).map(({ id }) => id);
  assert.equal(chooseDailySurprise("2026-07-14", otherIds).id, first.id);
  assert.notEqual(chooseDailySurprise("2026-07-14", [first.id]).id, first.id);
});

test("daily journey reveals exactly four pieces and completes without accuracy gating", () => {
  const ready = createDailyJourney({ dateKey: "2026-07-14" });
  const started = beginDailyJourney(ready, "session-safe-id", "2026-07-14T10:00:00.000Z");
  const progressed = revealDailyPiece(started, 3);
  const completed = completeDailyJourney(progressed, "2026-07-14T10:05:00.000Z");
  assert.equal(progressed.revealed, 3);
  assert.equal(completed.revealed, DAILY_PIECES);
  assert.equal(completed.status, "completed");
  assert.deepEqual(validateDailyJourney(completed), []);
});

test("weekly ticket rail keeps missed days blank instead of resetting progress", () => {
  const completed = completeDailyJourney(createDailyJourney({ dateKey: "2026-07-13" }), "2026-07-13T10:00:00.000Z");
  const week = getDailyWeek([completed], new Date(2026, 6, 14, 20));
  assert.equal(week.length, 7);
  assert.equal(week.at(-1).dateKey, "2026-07-14");
  assert.equal(week.find(({ dateKey }) => dateKey === "2026-07-13").journey.status, "completed");
  assert.equal(week[0].journey, null);
});

test("daily journey persists and resumes independently from learning sessions", async () => {
  const storage = await createStorage({ forceMemory: true, now: () => Date.parse("2026-07-14T12:00:00.000Z") });
  const started = beginDailyJourney(createDailyJourney({ dateKey: "2026-07-14" }), "session-safe-id", "2026-07-14T12:00:00.000Z");
  await storage.saveDailyJourney(revealDailyPiece(started, 2));
  const saved = await storage.getDailyJourney("2026-07-14");
  assert.equal(saved.revealed, 2);
  assert.equal(saved.sessionId, "session-safe-id");
  assert.equal((await storage.getDailyJourneys()).length, 1);
});
