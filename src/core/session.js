import { KANA_BY_ID } from "../data/kana.js";
import { getRoute } from "../data/routes.js";
import { createMastery, recordAttempt } from "./mastery.js";
import { generateQuestion, isCorrectAnswer, validateQuestion } from "./questions.js";
import { scheduleSession } from "./scheduler.js";

export const SESSION_SCHEMA_VERSION = 2;

export function createSession(options = {}) {
  const route = getRoute(options.routeId);
  if (!route) throw new RangeError(`未定義の路線です: ${options.routeId}`);
  const now = toIso(options.now ?? Date.now());
  const id = options.id ?? `session-${Date.parse(now).toString(36)}-${randomId(options.random)}`;
  const mastery = asMap(options.mastery);
  const schedule = options.schedule ?? scheduleSession({
    count: options.count,
    routeIds: [route.id],
    modes: options.modes,
    mastery,
    now: Date.parse(now),
    random: options.random,
  });
  const questions = schedule.map((entry, index) => generateQuestion(entry.kanaId, entry.mode, {
    id: `${id}:${index}`,
    mastery: mastery.get(entry.kanaId),
    choiceCount: options.choiceCount,
    random: options.random,
  }));
  return {
    schemaVersion: SESSION_SCHEMA_VERSION,
    id,
    routeId: route.id,
    status: "in-progress",
    schedule: schedule.map((item) => ({ ...item })),
    questions,
    currentIndex: 0,
    attempts: [],
    results: {},
    startedAt: now,
    updatedAt: now,
    completedAt: null,
  };
}

export function getCurrentQuestion(session) {
  return session?.status === "in-progress" ? session.questions[session.currentIndex] ?? null : null;
}

/**
 * Records one interaction and returns both updated session and mastery. Wrong
 * answers deliberately keep the current question active for a gentle retry.
 */
export function submitAnswer(session, response, masteryRecord, options = {}) {
  const current = getCurrentQuestion(session);
  if (!current) throw new Error("回答できる問題がありません");
  const at = toIso(options.at ?? Date.now());
  const correct = typeof options.correct === "boolean" ? options.correct : isCorrectAnswer(current, response);
  const hinted = options.hinted === true || Number(options.hintCount) > 0;
  const attempt = {
    questionId: current.id,
    kanaId: current.kanaId,
    mode: current.mode,
    response: clone(response),
    correct,
    hinted,
    hintCount: Math.max(0, Number(options.hintCount) || 0),
    at,
  };
  const nextSession = clone(session);
  nextSession.attempts.push(attempt);
  nextSession.updatedAt = at;
  const prior = nextSession.results[current.id];
  nextSession.results[current.id] = {
    solved: correct || prior?.solved === true,
    correct: correct || prior?.correct === true,
    attempts: (prior?.attempts ?? 0) + 1,
    hints: (prior?.hints ?? 0) + (hinted ? 1 : 0),
    firstTry: prior ? prior.firstTry : correct,
    solvedAt: correct ? at : prior?.solvedAt ?? null,
  };
  const nextMastery = recordAttempt(masteryRecord ?? createMastery(current.kanaId), {
    mode: current.mode,
    correct,
    hinted,
    hintCount: attempt.hintCount,
    at,
  });
  return { session: nextSession, mastery: nextMastery, attempt, correct };
}

export function advanceSession(session, options = {}) {
  const current = getCurrentQuestion(session);
  if (!current) return clone(session);
  if (!session.results[current.id]?.solved && options.allowSkip !== true) {
    throw new Error("正解してから次の駅へ進めます");
  }
  const next = clone(session);
  const at = toIso(options.at ?? Date.now());
  if (next.currentIndex >= next.questions.length - 1) {
    next.status = "completed";
    next.completedAt = at;
  } else {
    next.currentIndex += 1;
  }
  next.updatedAt = at;
  return next;
}

export function abandonSession(session, at = Date.now()) {
  return { ...clone(session), status: "abandoned", updatedAt: toIso(at), completedAt: null };
}

export function summarizeSession(session) {
  const results = Object.values(session?.results ?? {});
  const end = Date.parse(session?.completedAt ?? session?.updatedAt ?? session?.startedAt ?? 0);
  const start = Date.parse(session?.startedAt ?? 0);
  return {
    id: session?.id,
    routeId: session?.routeId,
    status: session?.status,
    total: session?.questions?.length ?? 0,
    completedQuestions: results.filter(({ solved }) => solved).length,
    correct: results.filter(({ correct }) => correct).length,
    firstTryCorrect: results.filter(({ firstTry }) => firstTry).length,
    attempts: session?.attempts?.length ?? 0,
    hints: results.reduce((sum, item) => sum + (item.hints ?? 0), 0),
    durationMs: Number.isFinite(end - start) ? Math.max(0, end - start) : 0,
    startedAt: session?.startedAt ?? null,
    completedAt: session?.completedAt ?? null,
  };
}

export function validateSession(value) {
  const errors = [];
  if (!isPlainObject(value)) return ["セッションがオブジェクトではありません"];
  if (!hasOnlyKeys(value, ["schemaVersion", "id", "routeId", "status", "schedule", "questions", "currentIndex", "attempts", "results", "startedAt", "updatedAt", "completedAt"])) errors.push("セッションに未定義または不足した項目があります");
  if (value.schemaVersion !== SESSION_SCHEMA_VERSION) errors.push("セッションのバージョンが不正です");
  if (!isSafeId(value.id, 100)) errors.push("セッションIDが不正です");
  if (!getRoute(value.routeId)) errors.push("路線が不正です");
  if (!["in-progress", "completed", "abandoned"].includes(value.status)) errors.push("状態が不正です");
  const questionsValid = Array.isArray(value.questions) && [4, 6, 8].includes(value.questions.length)
    && value.questions.every((item) => validateQuestion(item).length === 0);
  if (!questionsValid) errors.push("問題データが不正です");
  const questionIds = new Set();
  if (Array.isArray(value.questions)) {
    value.questions.forEach((question, index) => {
      if (questionIds.has(question?.id) || question?.id !== `${value.id}:${index}`) errors.push("問題IDが不正または重複しています");
      questionIds.add(question?.id);
    });
  }
  if (!Array.isArray(value.schedule) || value.schedule.length !== value.questions?.length) errors.push("出題予定が不正です");
  else value.schedule.forEach((entry, index) => {
    const question = value.questions?.[index];
    if (!isPlainObject(entry) || !hasOnlyKeys(entry, ["kanaId", "source", "mode"])
      || !KANA_BY_ID.has(entry.kanaId) || !["new", "due", "weak"].includes(entry.source)
      || entry.kanaId !== question?.kanaId || entry.mode !== question?.mode) errors.push(`出題予定${index + 1}が不正です`);
  });
  if (!Number.isInteger(value.currentIndex) || value.currentIndex < 0 || value.currentIndex >= (value.questions?.length ?? 0)) errors.push("現在位置が不正です");
  if (!Array.isArray(value.attempts) || value.attempts.length > 1000) errors.push("回答履歴が不正です");
  else for (const attempt of value.attempts) validateStoredAttempt(attempt, value.questions ?? [], errors);
  if (!isPlainObject(value.results) || Object.keys(value.results).length > (value.questions?.length ?? 0)) errors.push("問題結果が不正です");
  else for (const [questionId, result] of Object.entries(value.results)) validateStoredResult(questionId, result, questionIds, errors);
  const startedAt = toIsoOrNull(value.startedAt);
  const updatedAt = toIsoOrNull(value.updatedAt);
  if (!startedAt || !updatedAt || Date.parse(updatedAt) < Date.parse(startedAt)) errors.push("日時が不正です");
  const completedAt = toIsoOrNull(value.completedAt);
  if (value.status === "completed") {
    if (!completedAt || Date.parse(completedAt) < Date.parse(startedAt)) errors.push("完了日時が不正です");
  } else if (value.completedAt !== null) errors.push("未完了セッションに完了日時があります");
  return errors;
}

function validateStoredAttempt(attempt, questions, errors) {
  if (!isPlainObject(attempt) || !hasOnlyKeys(attempt, ["questionId", "kanaId", "mode", "response", "correct", "hinted", "hintCount", "at"])) {
    errors.push("回答履歴の構造が不正です");
    return;
  }
  const question = questions.find(({ id }) => id === attempt.questionId);
  if (!question || attempt.kanaId !== question.kanaId || attempt.mode !== question.mode) errors.push("回答履歴の問題参照が不正です");
  if (typeof attempt.correct !== "boolean" || typeof attempt.hinted !== "boolean"
    || !Number.isInteger(attempt.hintCount) || attempt.hintCount < 0 || attempt.hintCount > 1000
    || !toIsoOrNull(attempt.at)) errors.push("回答履歴の値が不正です");
  if (!question) return;
  if (question.mode === "carriage-order") {
    const tokenIds = new Set(question.tokens.map(({ id }) => id));
    if (!Array.isArray(attempt.response) || attempt.response.length !== question.tokens.length
      || new Set(attempt.response).size !== attempt.response.length
      || attempt.response.some((id) => !isSafeToken(id, 8) || !tokenIds.has(id))) errors.push("貨車回答が不正です");
  } else if (question.mode === "trace") {
    if (attempt.response !== "trace") errors.push("なぞり回答が不正です");
  } else if (!isSafeId(attempt.response, 24) || !KANA_BY_ID.has(attempt.response)) errors.push("選択回答が不正です");
}

function validateStoredResult(questionId, result, questionIds, errors) {
  if (!questionIds.has(questionId) || !isPlainObject(result)
    || !hasOnlyKeys(result, ["solved", "correct", "attempts", "hints", "firstTry", "solvedAt"])) {
    errors.push("問題結果の構造が不正です");
    return;
  }
  if (typeof result.solved !== "boolean" || typeof result.correct !== "boolean" || typeof result.firstTry !== "boolean"
    || !Number.isInteger(result.attempts) || result.attempts < 1 || result.attempts > 1000
    || !Number.isInteger(result.hints) || result.hints < 0 || result.hints > result.attempts
    || (result.solved && (!result.correct || !toIsoOrNull(result.solvedAt)))
    || (!result.solved && result.solvedAt !== null)) errors.push("問題結果の値が不正です");
}

export function restoreSession(snapshot, options = {}) {
  const errors = validateSession(snapshot);
  if (errors.length) return { resumable: false, errors, session: null };
  if (snapshot.status !== "in-progress") return { resumable: false, errors: ["進行中ではありません"], session: null };
  const maxAgeMs = Number(options.maxAgeMs ?? 7 * 86_400_000);
  const age = Number(options.now ?? Date.now()) - Date.parse(snapshot.updatedAt);
  if (age > maxAgeMs) return { resumable: false, errors: ["再開期限を過ぎています"], session: null };
  return { resumable: true, errors: [], session: clone(snapshot) };
}

export async function persistSession(storage, session) {
  const errors = validateSession(session);
  if (errors.length) throw new TypeError(errors.join("、"));
  return storage.saveSession(session);
}

export async function resumeSession(storage, options = {}) {
  const active = await storage.getActiveSession();
  return active ? restoreSession(active, options) : { resumable: false, errors: ["進行中のセッションはありません"], session: null };
}

export function applySessionAttemptsToMastery(session, initial = new Map()) {
  const mastery = asMap(initial);
  for (const attempt of session.attempts ?? []) {
    if (!KANA_BY_ID.has(attempt.kanaId)) continue;
    mastery.set(attempt.kanaId, recordAttempt(mastery.get(attempt.kanaId) ?? createMastery(attempt.kanaId), attempt));
  }
  return mastery;
}

function asMap(value) {
  if (value instanceof Map) return new Map(value);
  if (Array.isArray(value)) return new Map(value.map((item) => [item.id, item]));
  return new Map(Object.entries(value ?? {}).map(([id, item]) => [id, { ...item, id }]));
}
function randomId(random = Math.random) { return Math.floor((typeof random === "function" ? random() : Math.random()) * 0xFFFFFF).toString(36).padStart(4, "0"); }
function clone(value) { return typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value)); }
function toIso(value) { const iso = toIsoOrNull(value); if (!iso) throw new TypeError("有効な日時が必要です"); return iso; }
function toIsoOrNull(value) { const time = typeof value === "number" ? value : Date.parse(value); return Number.isFinite(time) ? new Date(time).toISOString() : null; }
function isPlainObject(value) { return value !== null && typeof value === "object" && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null); }
function hasOnlyKeys(value, allowed) { const keys = Object.keys(value); return keys.length === allowed.length && keys.every((key) => allowed.includes(key)); }
function isSafeId(value, maxLength) { return typeof value === "string" && value.length <= maxLength && /^[A-Za-z0-9:._-]+$/.test(value); }
function isSafeToken(value, maxLength) { return typeof value === "string" && value.length > 0 && value.length <= maxLength && !/[\u0000-\u001F\u007F]/u.test(value); }
