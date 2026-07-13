import { KANA, QUESTION_MODES } from "../data/kana.js";
import { ROUTES } from "../data/routes.js";
import { createMastery, getMasteryMetrics, getMasteryState } from "./mastery.js";

export const SCHEDULER_RATIOS = Object.freeze({ new: 0.40, due: 0.35, weak: 0.25 });
export const SESSION_LENGTHS = Object.freeze([4, 6, 8]);

/** Build a deterministic schedule when a seeded `random` function is supplied. */
export function scheduleSession(options = {}) {
  const count = SESSION_LENGTHS.includes(options.count) ? options.count : 6;
  const now = Number(options.now ?? Date.now());
  const random = typeof options.random === "function" ? options.random : Math.random;
  const mastery = asMasteryMap(options.mastery);
  const allowedRoutes = options.routeIds?.length ? new Set(options.routeIds) : null;
  const allowedKana = (options.kana ?? KANA).filter((item) => !allowedRoutes || allowedRoutes.has(item.routeId));
  if (!allowedKana.length) throw new RangeError("出題できる文字がありません");

  const enabledModes = normalizeModes(options.modes);
  if (!enabledModes.length) throw new RangeError("出題できる問題形式がありません");

  const buckets = buildBuckets(allowedKana, mastery, now, random);
  const allocation = allocateBuckets(count, SCHEDULER_RATIOS);
  const selected = [];
  const used = new Set();
  const preferredSources = [
    ...Array(allocation.new).fill("new"),
    ...Array(allocation.due).fill("due"),
    ...Array(allocation.weak).fill("weak"),
  ];

  // Interleave categories; a seeded shuffle prevents all new items clustering.
  shuffle(preferredSources, random);
  for (const preferred of preferredSources) {
    const lastId = selected.at(-1)?.kanaId;
    const choice = pickCandidate(preferred, buckets, allowedKana, used, lastId, mastery, now, random);
    selected.push({ kanaId: choice.item.id, source: choice.source });
    used.add(choice.item.id);
  }

  const modes = assignModes(count, enabledModes, random);
  return selected.map((item, index) => Object.freeze({ ...item, mode: modes[index] }));
}

export function allocateBuckets(count, ratios = SCHEDULER_RATIOS) {
  const keys = ["new", "due", "weak"];
  const exact = keys.map((key) => ({ key, exact: count * ratios[key] }));
  const output = Object.fromEntries(exact.map(({ key, exact: value }) => [key, Math.floor(value)]));
  let remaining = count - Object.values(output).reduce((sum, value) => sum + value, 0);
  exact.sort((a, b) => (b.exact % 1) - (a.exact % 1) || keys.indexOf(a.key) - keys.indexOf(b.key));
  for (let index = 0; index < remaining; index += 1) output[exact[index].key] += 1;
  return output;
}

export function buildBuckets(kana, mastery, now = Date.now(), random = Math.random) {
  const buckets = { new: [], due: [], weak: [] };
  for (const item of kana) {
    const record = mastery.get(item.id) ?? createMastery(item.id);
    const metrics = getMasteryMetrics(record, now);
    if (getMasteryState(record) === "new") buckets.new.push(item);
    else if (metrics.isDue) buckets.due.push(item);
    else buckets.weak.push(item);
  }
  shuffle(buckets.new, random);
  buckets.due.sort((a, b) => getMasteryMetrics(mastery.get(b.id), now).overdueMs - getMasteryMetrics(mastery.get(a.id), now).overdueMs);
  buckets.weak.sort((a, b) => getMasteryMetrics(mastery.get(b.id), now).weakness - getMasteryMetrics(mastery.get(a.id), now).weakness);
  return buckets;
}

export function recommendRoute(options = {}) {
  const mastery = asMasteryMap(options.mastery);
  const now = Number(options.now ?? Date.now());
  const allowed = options.routeIds?.length ? new Set(options.routeIds) : null;
  const candidates = ROUTES.filter(({ id }) => !allowed || allowed.has(id)).map((route) => {
    const score = route.kanaIds.reduce((sum, id) => {
      const record = mastery.get(id) ?? createMastery(id);
      const metrics = getMasteryMetrics(record, now);
      if (getMasteryState(record) === "new") return sum + 1;
      if (metrics.isDue) return sum + 3 + Math.min(2, metrics.overdueMs / 86_400_000);
      return sum + metrics.weakness * 2;
    }, 0) / route.kanaIds.length;
    return { routeId: route.id, score: Number(score.toFixed(4)) };
  });
  return candidates.sort((a, b) => b.score - a.score || ROUTES.findIndex(({ id }) => id === a.routeId) - ROUTES.findIndex(({ id }) => id === b.routeId))[0] ?? null;
}

function pickCandidate(preferred, buckets, all, used, lastId, mastery, now, random) {
  const sources = [preferred, ...["new", "due", "weak"].filter((source) => source !== preferred)];
  for (const requireUnused of [true, false]) {
    for (const source of sources) {
      const pool = buckets[source].filter((item) => item.id !== lastId && (!requireUnused || !used.has(item.id)));
      if (pool.length) return { item: source === "weak" || source === "due" ? pool[0] : pool[Math.floor(random() * pool.length)], source };
    }
  }
  const fallback = all.find((item) => item.id !== lastId) ?? all[0];
  const record = mastery.get(fallback.id) ?? createMastery(fallback.id);
  const source = getMasteryState(record) === "new" ? "new" : getMasteryMetrics(record, now).isDue ? "due" : "weak";
  return { item: fallback, source };
}

function assignModes(count, enabled, random) {
  const required = ["sound-choice", "word-initial", "trace"].filter((mode) => enabled.includes(mode));
  const output = required.slice(0, count);
  while (output.length < count) {
    const previous = output.at(-1);
    const choices = enabled.filter((mode) => mode !== previous);
    const pool = choices.length ? choices : enabled;
    output.push(pool[Math.floor(random() * pool.length)]);
  }
  // Keep guarantees, but rotate them so sessions don't always start identically.
  if (output.length > 1 && output[0] !== output.at(-1)) {
    const shift = Math.floor(random() * output.length);
    return output.map((_, index) => output[(index + shift) % output.length]);
  }
  return output;
}

function normalizeModes(modes) {
  if (!modes) return [...QUESTION_MODES];
  if (Array.isArray(modes)) return [...new Set(modes.filter((mode) => QUESTION_MODES.includes(mode)))];
  return QUESTION_MODES.filter((mode) => modes[mode] !== false);
}

function asMasteryMap(value) {
  if (value instanceof Map) return value;
  if (Array.isArray(value)) return new Map(value.map((item) => [item.id, item]));
  return new Map(Object.entries(value ?? {}).map(([id, item]) => [id, { ...item, id }]));
}

function shuffle(items, random) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}
