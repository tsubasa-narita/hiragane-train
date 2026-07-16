import { DAILY_SURPRISES, getDailySurprise } from "../data/daily-surprises.js";

export const DAILY_PIECES = 4;

export function localDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError("有効な日付が必要です");
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function createDailyJourney(options = {}) {
  const dateKey = options.dateKey ?? localDateKey(options.date ?? new Date());
  const recentIds = (options.history ?? [])
    .filter((item) => item?.dateKey < dateKey)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, Math.max(0, DAILY_SURPRISES.length - 1))
    .map((item) => item.surpriseId);
  const surprise = chooseDailySurprise(dateKey, recentIds);
  return {
    id: `daily-${dateKey}`,
    dateKey,
    surpriseId: surprise.id,
    sessionId: null,
    status: "ready",
    revealed: 0,
    startedAt: null,
    completedAt: null,
  };
}

export function chooseDailySurprise(dateKey, recentIds = []) {
  const blocked = new Set(recentIds);
  const start = hashDate(dateKey) % DAILY_SURPRISES.length;
  for (let offset = 0; offset < DAILY_SURPRISES.length; offset += 1) {
    const candidate = DAILY_SURPRISES[(start + offset) % DAILY_SURPRISES.length];
    if (!blocked.has(candidate.id)) return candidate;
  }
  return DAILY_SURPRISES[start];
}

export function beginDailyJourney(journey, sessionId, at = new Date().toISOString()) {
  return normalizeDailyJourney({ ...journey, sessionId, status: "in-progress", startedAt: journey.startedAt ?? at });
}

export function revealDailyPiece(journey, count) {
  return normalizeDailyJourney({ ...journey, revealed: Math.max(journey.revealed ?? 0, count) });
}

export function completeDailyJourney(journey, at = new Date().toISOString()) {
  return normalizeDailyJourney({ ...journey, status: "completed", revealed: DAILY_PIECES, completedAt: at });
}

export function resetDailyJourney(journey) {
  return normalizeDailyJourney({ ...journey, sessionId: null, status: "ready", revealed: 0, startedAt: null, completedAt: null });
}

export function normalizeDailyJourney(value) {
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(value?.dateKey ?? "") ? value.dateKey : localDateKey();
  const status = ["ready", "in-progress", "completed"].includes(value?.status) ? value.status : "ready";
  const surprise = getDailySurprise(value?.surpriseId);
  const revealed = status === "completed" ? DAILY_PIECES : clampInteger(value?.revealed, 0, DAILY_PIECES - 1);
  return {
    id: `daily-${dateKey}`,
    dateKey,
    surpriseId: surprise.id,
    sessionId: typeof value?.sessionId === "string" && value.sessionId.length <= 100 ? value.sessionId : null,
    status,
    revealed,
    startedAt: validIso(value?.startedAt),
    completedAt: status === "completed" ? validIso(value?.completedAt) : null,
  };
}

export function validateDailyJourney(value) {
  const normalized = normalizeDailyJourney(value);
  const errors = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) errors.push("日替わり記録が不正です");
  if (value?.id !== normalized.id || value?.dateKey !== normalized.dateKey) errors.push("日付が不正です");
  if (value?.surpriseId !== normalized.surpriseId) errors.push("秘密電車が不正です");
  if (value?.status !== normalized.status || value?.revealed !== normalized.revealed) errors.push("進み具合が不正です");
  if (value?.sessionId !== normalized.sessionId) errors.push("セッション参照が不正です");
  if (value?.startedAt !== normalized.startedAt || value?.completedAt !== normalized.completedAt) errors.push("日時が不正です");
  if (normalized.status === "in-progress" && !normalized.sessionId) errors.push("進行中のセッションがありません");
  if (normalized.status === "completed" && !normalized.completedAt) errors.push("完了日時がありません");
  return [...new Set(errors)];
}

export function getDailyWeek(history, today = new Date()) {
  const end = new Date(today);
  end.setHours(0, 0, 0, 0);
  const byDate = new Map((history ?? []).map((item) => [item.dateKey, normalizeDailyJourney(item)]));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(end);
    date.setDate(end.getDate() - (6 - index));
    const dateKey = localDateKey(date);
    return { dateKey, label: ["日", "月", "火", "水", "木", "金", "土"][date.getDay()], journey: byDate.get(dateKey) ?? null, isToday: index === 6 };
  });
}

function hashDate(value) {
  let hash = 2166136261;
  for (const char of value) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}
function clampInteger(value, min, max) { const n = Math.floor(Number(value) || 0); return Math.max(min, Math.min(max, n)); }
function validIso(value) { const time = Date.parse(value); return Number.isFinite(time) ? new Date(time).toISOString() : null; }
