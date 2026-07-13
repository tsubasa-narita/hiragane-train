import { QUESTION_MODES } from "../data/kana.js";

export const MASTERY_STATES = Object.freeze(["new", "practicing", "almost", "mastered"]);
export const MASTERY_LABELS = Object.freeze({
  new: "はじめまして",
  practicing: "れんしゅうちゅう",
  almost: "もうすこし",
  mastered: "おぼえたよ",
});

const DAY = 86_400_000;
const REVIEW_INTERVALS = Object.freeze([DAY, 3 * DAY, 7 * DAY, 14 * DAY]);
const MAX_HISTORY = 12;

export function createMastery(kanaId, overrides = {}) {
  const base = {
    id: kanaId,
    seen: 0,
    correct: 0,
    incorrect: 0,
    hintCount: 0,
    streak: 0,
    reviewLevel: 0,
    modeStats: {},
    lastSeenAt: null,
    lastCorrectAt: null,
    dueAt: null,
    history: [],
  };
  return normalizeMastery({ ...base, ...overrides, id: kanaId });
}

export function normalizeMastery(value = {}) {
  const id = typeof value.id === "string" ? value.id : "";
  const modeStats = {};
  for (const mode of QUESTION_MODES) {
    const source = value.modeStats?.[mode];
    if (!source) continue;
    modeStats[mode] = {
      seen: nonNegative(source.seen),
      correct: nonNegative(source.correct),
      incorrect: nonNegative(source.incorrect),
      hints: nonNegative(source.hints),
    };
  }
  const history = Array.isArray(value.history)
    ? value.history.slice(-MAX_HISTORY).map(normalizeHistory).filter(Boolean)
    : [];
  return {
    id,
    seen: nonNegative(value.seen),
    correct: nonNegative(value.correct),
    incorrect: nonNegative(value.incorrect),
    hintCount: nonNegative(value.hintCount),
    streak: nonNegative(value.streak),
    reviewLevel: clamp(nonNegative(value.reviewLevel), 0, REVIEW_INTERVALS.length - 1),
    modeStats,
    lastSeenAt: dateOrNull(value.lastSeenAt),
    lastCorrectAt: dateOrNull(value.lastCorrectAt),
    dueAt: dateOrNull(value.dueAt),
    history,
  };
}

export function recordAttempt(record, attempt) {
  if (!attempt || typeof attempt.mode !== "string" || !QUESTION_MODES.includes(attempt.mode)) {
    throw new TypeError("有効な問題形式が必要です");
  }
  const at = toIso(attempt.at ?? Date.now());
  const correct = attempt.correct === true;
  const hinted = attempt.hinted === true || nonNegative(attempt.hintCount) > 0;
  const next = normalizeMastery(record);
  const currentMode = next.modeStats[attempt.mode] ?? { seen: 0, correct: 0, incorrect: 0, hints: 0 };

  next.seen += 1;
  next.correct += correct ? 1 : 0;
  next.incorrect += correct ? 0 : 1;
  next.hintCount += hinted ? Math.max(1, nonNegative(attempt.hintCount)) : 0;
  next.streak = correct ? (hinted ? next.streak : next.streak + 1) : 0;
  next.lastSeenAt = at;
  if (correct) next.lastCorrectAt = at;
  next.modeStats[attempt.mode] = {
    seen: currentMode.seen + 1,
    correct: currentMode.correct + (correct ? 1 : 0),
    incorrect: currentMode.incorrect + (correct ? 0 : 1),
    hints: currentMode.hints + (hinted ? 1 : 0),
  };
  next.history = [...next.history, { at, mode: attempt.mode, correct, hinted }].slice(-MAX_HISTORY);

  const timestamp = Date.parse(at);
  if (correct) {
    const interval = hinted ? DAY : REVIEW_INTERVALS[next.reviewLevel];
    if (!hinted) next.reviewLevel = clamp(next.reviewLevel + 1, 0, REVIEW_INTERVALS.length - 1);
    next.dueAt = new Date(timestamp + interval).toISOString();
  } else {
    next.reviewLevel = Math.max(0, next.reviewLevel - 1);
    next.dueAt = new Date(timestamp + 10 * 60_000).toISOString();
  }
  return next;
}

export function getMasteryState(record) {
  const value = normalizeMastery(record);
  if (value.seen < 2) return "new";

  const recent = value.history.slice(-MAX_HISTORY);
  const accuracy = recent.length
    ? recent.filter(({ correct }) => correct).length / recent.length
    : value.correct / Math.max(1, value.seen);
  const modesCorrect = Object.values(value.modeStats).filter(({ correct }) => correct > 0).length;
  const correctDays = new Set(recent.filter(({ correct }) => correct).map(({ at }) => at.slice(0, 10))).size;

  if (correctDays >= 2 && modesCorrect >= 3 && accuracy >= 0.85 && value.streak >= 3) return "mastered";
  if (modesCorrect >= 2 && accuracy >= 0.75 && value.streak >= 2) return "almost";
  return "practicing";
}

export function getMasteryMetrics(record, now = Date.now()) {
  const value = normalizeMastery(record);
  const recent = value.history.slice(-MAX_HISTORY);
  const recentCorrect = recent.filter(({ correct }) => correct).length;
  const dueTime = value.dueAt ? Date.parse(value.dueAt) : Number.POSITIVE_INFINITY;
  return {
    state: getMasteryState(value),
    accuracy: value.seen ? value.correct / value.seen : 0,
    recentAccuracy: recent.length ? recentCorrect / recent.length : (value.seen ? value.correct / value.seen : 0),
    modesSeen: Object.keys(value.modeStats).length,
    modesCorrect: Object.values(value.modeStats).filter(({ correct }) => correct > 0).length,
    correctDays: new Set(recent.filter(({ correct }) => correct).map(({ at }) => at.slice(0, 10))).size,
    isDue: Number.isFinite(dueTime) && dueTime <= Number(now),
    overdueMs: Number.isFinite(dueTime) ? Math.max(0, Number(now) - dueTime) : 0,
    weakness: getWeaknessScore(value, now),
  };
}

export function getWeaknessScore(record, now = Date.now()) {
  const value = normalizeMastery(record);
  if (!value.seen) return 0;
  const recent = value.history.slice(-MAX_HISTORY);
  const errors = recent.filter(({ correct }) => !correct).length;
  const accuracyPenalty = 1 - (recent.length ? (recent.length - errors) / recent.length : value.correct / value.seen);
  const hintPenalty = Math.min(1, value.hintCount / Math.max(1, value.seen));
  const overdue = value.dueAt ? Math.max(0, Number(now) - Date.parse(value.dueAt)) / DAY : 0;
  return Number((accuracyPenalty * 0.6 + hintPenalty * 0.2 + Math.min(1, errors / 3) * 0.2 + Math.min(0.25, overdue / 56)).toFixed(4));
}

export function summarizeMastery(records, now = Date.now()) {
  const summary = Object.fromEntries(MASTERY_STATES.map((state) => [state, []]));
  for (const record of records instanceof Map ? records.values() : Object.values(records ?? {})) {
    const normalized = normalizeMastery(record);
    summary[getMasteryState(normalized)].push({ ...normalized, metrics: getMasteryMetrics(normalized, now) });
  }
  return summary;
}

export function getWeakestMastery(records, limit = 5, now = Date.now()) {
  const values = records instanceof Map ? [...records.values()] : Object.values(records ?? {});
  return values
    .map((record) => {
      const normalized = normalizeMastery(record);
      const metrics = getMasteryMetrics(normalized, now);
      const reasons = [];
      if (metrics.isDue) reasons.push("ふくしゅうのじかん");
      if (metrics.recentAccuracy < 0.75 && normalized.seen > 0) reasons.push("まちがえやすい");
      if (normalized.hintCount > 0) reasons.push("ヒントをつかった");
      return { id: normalized.id, record: normalized, metrics, reasons };
    })
    .filter(({ record, metrics }) => record.seen > 0 && (metrics.isDue || metrics.weakness > 0))
    .sort((a, b) => Number(b.metrics.isDue) - Number(a.metrics.isDue) || b.metrics.weakness - a.metrics.weakness)
    .slice(0, Math.max(0, limit));
}

export function getRecentGrowth(records, since = Date.now() - 7 * DAY, limit = 5) {
  const values = records instanceof Map ? [...records.values()] : Object.values(records ?? {});
  return values
    .map((record) => {
      const normalized = normalizeMastery(record);
      const recent = normalized.history.filter(({ at }) => Date.parse(at) >= Number(since));
      const score = recent.reduce((sum, item) => sum + (item.correct ? 1 : -0.5), 0);
      return { id: normalized.id, score, correct: recent.filter(({ correct }) => correct).length, attempts: recent.length };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.correct - a.correct)
    .slice(0, Math.max(0, limit));
}

function normalizeHistory(item) {
  if (!item || typeof item.mode !== "string" || !QUESTION_MODES.includes(item.mode)) return null;
  const at = dateOrNull(item.at);
  return at ? { at, mode: item.mode, correct: item.correct === true, hinted: item.hinted === true } : null;
}

function nonNegative(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function dateOrNull(value) {
  if (value == null || value === "") return null;
  const time = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function toIso(value) {
  const iso = dateOrNull(value);
  if (!iso) throw new TypeError("有効な日時が必要です");
  return iso;
}
