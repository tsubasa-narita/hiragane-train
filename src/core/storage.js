import { KANA, KANA_BY_GLYPH, KANA_BY_ID, QUESTION_MODES } from "../data/kana.js";
import { ROUTES } from "../data/routes.js";
import { createMastery } from "./mastery.js";
import { BACKGROUND_UNLOCKS, TRAIN_UNLOCKS, createDefaultCollections, evaluateCollectionUnlocks } from "./rewards.js";
import { validateSession } from "./session.js";
import { normalizeDailyJourney, validateDailyJourney } from "./daily.js";

export const DB_NAME = "hiragana-train-v2";
export const DB_VERSION = 2;
export const BACKUP_SCHEMA = "hiragana-train-backup";
export const BACKUP_VERSION = 2;
export const LEGACY_STORAGE_KEY = "hiragana-train-progress-v1";
export const STORE_NAMES = Object.freeze(["profile", "mastery", "sessions", "collections", "daily"]);

export function createDefaultProfile(now = new Date().toISOString()) {
  return {
    id: "main",
    stars: 0,
    journeys: 0,
    selectedTrain: "hayabusa",
    selectedBackground: "seaside",
    settings: {
      sessionLength: 6,
      enabledRoutes: Object.fromEntries(ROUTES.map(({ id }) => [id, true])),
      enabledModes: Object.fromEntries(QUESTION_MODES.map((mode) => [mode, true])),
      voice: true,
      soundEffects: true,
      vibration: true,
      motion: true,
      shortRewards: false,
      choiceCount: "auto",
      unlockAllRoutes: false,
      dailyAdventure: true,
    },
    migration: { v1Completed: false, completedAt: null },
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Opens IndexedDB and falls back to an in-memory repository when unavailable.
 * Pass `{ forceMemory: true }` for tests or privacy-mode diagnostics.
 */
export async function createStorage(options = {}) {
  let backend;
  const indexedDBFactory = options.indexedDB ?? globalThis.indexedDB;
  if (!options.forceMemory && indexedDBFactory) {
    try {
      backend = await IndexedDBBackend.open(indexedDBFactory, options.dbName ?? DB_NAME);
    } catch (error) {
      options.onWarning?.({ code: "indexeddb-unavailable", error });
    }
  }
  backend ??= new MemoryBackend(options.initialData);
  const repository = new StorageRepository(backend, options);
  await repository.initialize();
  return repository;
}

export class StorageRepository {
  constructor(backend, options = {}) {
    this.backend = backend;
    this.kind = backend.kind;
    this.localStorage = Object.hasOwn(options, "localStorage") ? options.localStorage : getGlobalLocalStorage();
    this.onWarning = options.onWarning ?? null;
    this.lastWarning = null;
    this.now = typeof options.now === "function" ? options.now : () => Date.now();
  }

  async initialize() {
    let profile = await this._read("profile", "main", null);
    if (!profile) {
      profile = createDefaultProfile(new Date(this.now()).toISOString());
      await this._write("profile", profile);
    }
    if (!await this._read("collections", "main", null)) {
      await this._write("collections", createDefaultCollections(new Date(this.now()).toISOString()));
    }
    await this.migrateV1();
    await this.pruneSessions();
    await this.pruneDailyJourneys();
    return this;
  }

  async getProfile() {
    const stored = await this._read("profile", "main", null);
    return normalizeProfile(stored ?? createDefaultProfile(new Date(this.now()).toISOString()));
  }

  async saveProfile(profile) {
    const value = normalizeProfile({ ...profile, id: "main", updatedAt: new Date(this.now()).toISOString() });
    await this._write("profile", value);
    return value;
  }

  async getMastery(kanaId) {
    return normalizeMasteryRecord(await this._read("mastery", kanaId, null), kanaId);
  }

  async getAllMastery({ includeNew = false } = {}) {
    const records = await this._all("mastery");
    const map = new Map(records.map((record) => [record.id, normalizeMasteryRecord(record, record.id)]));
    if (includeNew) for (const item of KANA) if (!map.has(item.id)) map.set(item.id, createMastery(item.id));
    return map;
  }

  async saveMastery(record) {
    if (!record?.id || !KANA_BY_ID.has(record.id)) throw new TypeError("有効な文字IDが必要です");
    const value = normalizeMasteryRecord(record, record.id);
    await this._write("mastery", value);
    return value;
  }

  async saveMasteryBatch(records) {
    const values = [...records].map((record) => {
      if (!record?.id || !KANA_BY_ID.has(record.id)) throw new TypeError("有効な文字IDが必要です");
      return normalizeMasteryRecord(record, record.id);
    });
    for (const value of values) await this._write("mastery", value);
    return values;
  }

  async saveSession(session) {
    if (!session?.id || typeof session.id !== "string") throw new TypeError("セッションIDが必要です");
    const value = clone(session);
    const errors = validateSession(value);
    if (errors.length) throw new TypeError(errors.join("、"));
    await this._write("sessions", value);
    await this.pruneSessions();
    return value;
  }

  async getSession(id) {
    return this._read("sessions", id, null);
  }

  async getSessions(options = {}) {
    const since = options.since ? Date.parse(options.since) : Number.NEGATIVE_INFINITY;
    const records = (await this._all("sessions"))
      .filter((session) => !options.status || session.status === options.status)
      .filter((session) => Date.parse(session.startedAt ?? session.updatedAt ?? 0) >= since)
      .sort((a, b) => Date.parse(b.updatedAt ?? b.startedAt ?? 0) - Date.parse(a.updatedAt ?? a.startedAt ?? 0));
    return Number.isInteger(options.limit) ? records.slice(0, options.limit) : records;
  }

  async getActiveSession() {
    return (await this.getSessions({ status: "in-progress", limit: 1 }))[0] ?? null;
  }

  async getDailyUsage(days = 7) {
    const safeDays = Math.min(90, Math.max(1, Math.floor(Number(days) || 7)));
    const end = new Date(this.now());
    end.setHours(0, 0, 0, 0);
    const output = Array.from({ length: safeDays }, (_, index) => {
      const date = localDateKey(new Date(end.getTime() - (safeDays - 1 - index) * 86_400_000));
      return { date, durationMs: 0, sessions: 0 };
    });
    const byDate = new Map(output.map((item) => [item.date, item]));
    const since = new Date(end.getTime() - (safeDays - 1) * 86_400_000).toISOString();
    for (const session of await this.getSessions({ since })) {
      const date = localDateKey(new Date(session.startedAt));
      const bucket = byDate.get(date);
      if (!bucket) continue;
      bucket.sessions += 1;
      const start = Date.parse(session.startedAt ?? 0);
      const endAt = Date.parse(session.completedAt ?? session.updatedAt ?? session.startedAt ?? 0);
      bucket.durationMs += Number.isFinite(endAt - start) ? Math.max(0, endAt - start) : 0;
    }
    return output;
  }

  async getDailyJourney(dateKey) {
    const value = await this._read("daily", `daily-${dateKey}`, null);
    return value ? normalizeDailyJourney(value) : null;
  }

  async getDailyJourneys(options = {}) {
    const limit = Math.min(400, Math.max(1, Math.floor(Number(options.limit) || 90)));
    return (await this._all("daily"))
      .map((item) => normalizeDailyJourney(item))
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .slice(0, limit);
  }

  async saveDailyJourney(journey) {
    const value = normalizeDailyJourney(journey);
    const errors = validateDailyJourney(value);
    if (errors.length) throw new TypeError(errors.join("、"));
    await this._write("daily", value);
    return value;
  }

  async pruneDailyJourneys(days = 400) {
    const cutoff = new Date(this.now() - days * 86_400_000);
    const cutoffKey = localDateKey(cutoff);
    for (const journey of await this._all("daily")) {
      if (typeof journey?.dateKey !== "string" || journey.dateKey < cutoffKey) await this._delete("daily", journey.id);
    }
  }

  async deleteSession(id) {
    return this._delete("sessions", id);
  }

  async pruneSessions(days = 90) {
    const cutoff = this.now() - days * 86_400_000;
    for (const session of await this._all("sessions")) {
      if (session.status !== "in-progress" && Date.parse(session.startedAt ?? 0) < cutoff) {
        await this._delete("sessions", session.id);
      }
    }
  }

  async getCollections() {
    return await this._read("collections", "main", null) ?? createDefaultCollections(new Date(this.now()).toISOString());
  }

  async saveCollections(collections) {
    const value = { ...clone(collections), id: "main" };
    if (!isValidCollectionsShape(value)) throw new TypeError("コレクションの内容が不正です");
    await this._write("collections", value);
    return value;
  }

  async migrateV1() {
    const profile = await this.getProfile();
    if (profile.migration?.v1Completed) return { migrated: false, reason: "already-migrated" };
    let legacy = null;
    try {
      const raw = this.localStorage?.getItem?.(LEGACY_STORAGE_KEY);
      legacy = raw ? JSON.parse(raw) : null;
    } catch (error) {
      this._warn("legacy-read-failed", error);
    }

    const migratedAt = new Date(this.now()).toISOString();
    if (legacy && typeof legacy === "object" && !Array.isArray(legacy)) {
      profile.stars = safeCount(legacy.stars);
      profile.journeys = safeCount(legacy.journeys);
      if (TRAIN_UNLOCKS.some(({ id }) => id === legacy.selectedTrain)) profile.selectedTrain = legacy.selectedTrain;
      if (typeof legacy.sound === "boolean") {
        profile.settings.voice = legacy.sound;
        profile.settings.soundEffects = legacy.sound;
      }
      for (const glyph of Array.isArray(legacy.learned) ? legacy.learned : []) {
        const item = KANA_BY_GLYPH.get(glyph);
        if (!item || await this._read("mastery", item.id, null)) continue;
        const time = this.now();
        await this._write("mastery", createMastery(item.id, {
          seen: 3, correct: 3, streak: 3, reviewLevel: 2,
          lastSeenAt: new Date(time).toISOString(),
          lastCorrectAt: new Date(time).toISOString(),
          dueAt: new Date(time + 7 * 86_400_000).toISOString(),
          modeStats: {
            "sound-choice": { seen: 1, correct: 1 },
            "word-initial": { seen: 1, correct: 1 },
            trace: { seen: 1, correct: 1 },
          },
          history: [
            { at: new Date(time - 2 * 86_400_000).toISOString(), mode: "sound-choice", correct: true },
            { at: new Date(time - 86_400_000).toISOString(), mode: "word-initial", correct: true },
            { at: new Date(time).toISOString(), mode: "trace", correct: true },
          ],
        }));
      }
    }
    profile.migration = { v1Completed: true, completedAt: migratedAt, hadLegacyData: Boolean(legacy) };
    const unlocked = evaluateCollectionUnlocks(profile, await this.getCollections(), migratedAt);
    await this.saveCollections(unlocked.collections);
    await this.saveProfile(profile);
    return { migrated: Boolean(legacy), learned: Array.isArray(legacy?.learned) ? legacy.learned.length : 0 };
  }

  async exportBackup({ pretty = true } = {}) {
    const payload = {
      schema: BACKUP_SCHEMA,
      version: BACKUP_VERSION,
      exportedAt: new Date(this.now()).toISOString(),
      profile: await this.getProfile(),
      mastery: [...(await this.getAllMastery()).values()],
      sessions: await this.getSessions(),
      collections: await this.getCollections(),
    };
    return JSON.stringify(payload, null, pretty ? 2 : 0);
  }

  async inspectBackup(input) {
    const validation = validateBackup(input);
    if (!validation.valid) return validation;
    const currentMastery = await this.getAllMastery();
    const currentSessions = await this.getSessions();
    return {
      ...validation,
      summary: {
        incomingMastery: validation.data.mastery.length,
        newMastery: validation.data.mastery.filter(({ id }) => !currentMastery.has(id)).length,
        changedMastery: validation.data.mastery.filter((item) => JSON.stringify(currentMastery.get(item.id)) !== JSON.stringify(item)).length,
        incomingSessions: validation.data.sessions.length,
        newSessions: validation.data.sessions.filter((item) => !currentSessions.some(({ id }) => id === item.id)).length,
        incomingStars: validation.data.profile.stars,
        currentStars: (await this.getProfile()).stars,
      },
    };
  }

  async importBackup(input, { mode = "replace" } = {}) {
    const validation = validateBackup(input);
    if (!validation.valid) return validation;
    if (!['replace', 'merge'].includes(mode)) throw new RangeError("mode は replace または merge です");
    const data = validation.data;
    const currentProfile = mode === "merge" ? await this.getProfile() : createDefaultProfile();
    const importedProfile = normalizeProfile(mode === "merge" ? mergeProfile(currentProfile, data.profile) : data.profile);
    importedProfile.migration = { v1Completed: true, completedAt: new Date(this.now()).toISOString(), hadLegacyData: false };
    if (mode === "replace") {
      try {
        await this.backend.replaceAll({
          profile: [importedProfile],
          mastery: data.mastery,
          sessions: data.sessions,
          collections: [data.collections],
        });
      } catch (error) {
        this._warn("storage-write-failed", error);
        return { valid: true, imported: false, errors: ["バックアップを保存できませんでした"] };
      }
    } else {
      let success = await this._write("profile", importedProfile);
      for (const record of data.mastery) success = await this._write("mastery", mergeMastery(await this._read("mastery", record.id, null), record)) && success;
      for (const session of data.sessions) success = await this._write("sessions", session) && success;
      success = await this._write("collections", mergeCollections(await this.getCollections(), data.collections)) && success;
      if (!success) return { valid: true, imported: false, errors: ["一部のバックアップを保存できませんでした"] };
    }
    await this.pruneSessions();
    return { valid: true, imported: true, mode };
  }

  async reset() {
    const now = new Date(this.now()).toISOString();
    const profile = createDefaultProfile(now);
    // The legacy payload is intentionally retained as a safety backup, so a
    // reset must not silently import it again on the next launch.
    profile.migration = { v1Completed: true, completedAt: now, hadLegacyData: false };
    try {
      await this.backend.replaceAll({
        profile: [profile], mastery: [], sessions: [], collections: [createDefaultCollections(now)],
      });
      return true;
    } catch (error) {
      this._warn("storage-write-failed", error);
      return false;
    }
  }

  async close() {
    this.backend.close?.();
  }

  async _read(store, key, fallback) {
    try { return clone(await this.backend.get(store, key)) ?? fallback; }
    catch (error) { this._warn("storage-read-failed", error); return fallback; }
  }
  async _all(store) {
    try { return clone(await this.backend.getAll(store)) ?? []; }
    catch (error) { this._warn("storage-read-failed", error); return []; }
  }
  async _write(store, value) {
    try { await this.backend.put(store, clone(value)); return true; }
    catch (error) { this._warn("storage-write-failed", error); return false; }
  }
  async _delete(store, key) {
    try { await this.backend.delete(store, key); return true; }
    catch (error) { this._warn("storage-write-failed", error); return false; }
  }
  _warn(code, error) {
    this.lastWarning = { code, message: error?.message ?? String(error), at: new Date(this.now()).toISOString() };
    this.onWarning?.(this.lastWarning);
  }
}

export function validateBackup(input) {
  let data = input;
  const errors = [];
  if (typeof input === "string") {
    if (input.length > 10_000_000) return { valid: false, errors: ["バックアップのサイズが大きすぎます"] };
    try { data = JSON.parse(input); }
    catch { return { valid: false, errors: ["JSONの形式が正しくありません"] }; }
  }
  if (!isPlainObject(data)) return { valid: false, errors: ["バックアップはオブジェクトである必要があります"] };
  if (!hasExactKeys(data, ["schema", "version", "exportedAt", "profile", "mastery", "sessions", "collections"])) errors.push("バックアップに未定義または不足した項目があります");
  if (data.schema !== BACKUP_SCHEMA) errors.push("未対応のバックアップ形式です");
  if (data.version !== BACKUP_VERSION) errors.push("未対応のバックアップバージョンです");
  if (!validDate(data.exportedAt)) errors.push("書き出し日時が不正です");
  if (!isPlainObject(data.profile)) errors.push("プロフィールがありません");
  else {
    if (!isValidProfileShape(data.profile)) errors.push("プロフィールの内容が不正です");
  }
  if (!Array.isArray(data.mastery) || data.mastery.length > KANA.length) errors.push("文字別成績が不正です");
  if (!Array.isArray(data.sessions) || data.sessions.length > 1000) errors.push("セッション履歴が不正です");
  if (!isPlainObject(data.collections)) errors.push("コレクションが不正です");
  const masteryIds = new Set();
  for (const item of Array.isArray(data.mastery) ? data.mastery : []) {
    if (!isPlainObject(item) || !KANA_BY_ID.has(item.id)) errors.push("未定義の文字別成績があります");
    else if (masteryIds.has(item.id)) errors.push(`文字別成績が重複しています: ${item.id}`);
    else {
      masteryIds.add(item.id);
      if (!isValidMasteryShape(item)) errors.push(`文字別成績の内容が不正です: ${item.id}`);
    }
  }
  if (isPlainObject(data.collections)) {
    if (!isValidCollectionsShape(data.collections)) errors.push("コレクションの内容が不正です");
  }
  const sessionIds = new Set();
  for (const item of Array.isArray(data.sessions) ? data.sessions : []) {
    if (!isPlainObject(item) || typeof item.id !== "string" || item.id.length > 100) errors.push("セッションIDが不正です");
    else if (sessionIds.has(item.id)) errors.push(`セッションが重複しています: ${item.id}`);
    else {
      sessionIds.add(item.id);
      if (validateSession(item).length) errors.push(`セッション内容が不正です: ${item.id}`);
    }
  }
  if (errors.length) return { valid: false, errors: [...new Set(errors)] };
  return {
    valid: true,
    errors: [],
    data: {
      schema: BACKUP_SCHEMA,
      version: BACKUP_VERSION,
      exportedAt: validDate(data.exportedAt) ?? new Date(0).toISOString(),
      profile: normalizeProfile(data.profile),
      mastery: data.mastery.map((item) => normalizeMasteryRecord(item, item.id)),
      sessions: clone(data.sessions),
      collections: normalizeCollections(data.collections),
    },
  };
}

export class MemoryBackend {
  constructor(initialData = {}) {
    this.kind = "memory";
    this.stores = Object.fromEntries(STORE_NAMES.map((name) => [name, new Map()]));
    for (const name of STORE_NAMES) for (const item of initialData[name] ?? []) this.stores[name].set(item.id, clone(item));
  }
  async get(store, key) { return clone(this.stores[store].get(key)); }
  async getAll(store) { return [...this.stores[store].values()].map(clone); }
  async put(store, value) { this.stores[store].set(value.id, clone(value)); }
  async delete(store, key) { this.stores[store].delete(key); }
  async clearAll() { for (const store of Object.values(this.stores)) store.clear(); }
  async replaceAll(data) {
    const replacement = Object.fromEntries(STORE_NAMES.map((name) => [name, new Map()]));
    for (const name of STORE_NAMES) for (const item of data[name] ?? []) replacement[name].set(item.id, clone(item));
    this.stores = replacement;
  }
}

export class IndexedDBBackend {
  constructor(db) { this.kind = "indexeddb"; this.db = db; }
  static open(factory, name = DB_NAME) {
    return new Promise((resolve, reject) => {
      const request = factory.open(name, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const store of STORE_NAMES) if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: "id" });
      };
      request.onsuccess = () => resolve(new IndexedDBBackend(request.result));
      request.onerror = () => reject(request.error ?? new Error("IndexedDBを開けませんでした"));
      request.onblocked = () => reject(new Error("IndexedDBの更新がブロックされました"));
    });
  }
  get(store, key) { return this._request(store, "readonly", (objectStore) => objectStore.get(key)); }
  getAll(store) { return this._request(store, "readonly", (objectStore) => objectStore.getAll()); }
  put(store, value) { return this._request(store, "readwrite", (objectStore) => objectStore.put(value)); }
  delete(store, key) { return this._request(store, "readwrite", (objectStore) => objectStore.delete(key)); }
  async clearAll() { for (const store of STORE_NAMES) await this._request(store, "readwrite", (objectStore) => objectStore.clear()); }
  replaceAll(data) {
    return new Promise((resolve, reject) => {
      let transaction;
      try {
        transaction = this.db.transaction(STORE_NAMES, "readwrite");
        for (const name of STORE_NAMES) {
          const store = transaction.objectStore(name);
          store.clear();
          for (const item of data[name] ?? []) store.put(clone(item));
        }
      } catch (error) {
        reject(error);
        return;
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB一括更新に失敗しました"));
      transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB一括更新が中断されました"));
    });
  }
  close() { this.db.close(); }
  _request(store, mode, operation) {
    return new Promise((resolve, reject) => {
      let request;
      try { request = operation(this.db.transaction(store, mode).objectStore(store)); }
      catch (error) { reject(error); return; }
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB操作に失敗しました"));
    });
  }
}

function normalizeProfile(value) {
  const defaults = createDefaultProfile(validDate(value?.createdAt) ?? new Date().toISOString());
  const sourceSettings = isPlainObject(value?.settings) ? value.settings : {};
  return {
    ...defaults,
    id: "main",
    stars: safeCount(value?.stars),
    journeys: safeCount(value?.journeys),
    selectedTrain: TRAIN_UNLOCKS.some(({ id }) => id === value?.selectedTrain) ? value.selectedTrain : defaults.selectedTrain,
    selectedBackground: BACKGROUND_UNLOCKS.some(({ id }) => id === value?.selectedBackground) ? value.selectedBackground : defaults.selectedBackground,
    createdAt: validDate(value?.createdAt) ?? defaults.createdAt,
    updatedAt: validDate(value?.updatedAt) ?? defaults.updatedAt,
    settings: {
      ...defaults.settings,
      sessionLength: [4, 6, 8].includes(sourceSettings.sessionLength) ? sourceSettings.sessionLength : 6,
      enabledRoutes: booleanMap(defaults.settings.enabledRoutes, sourceSettings.enabledRoutes),
      enabledModes: booleanMap(defaults.settings.enabledModes, sourceSettings.enabledModes),
      voice: sourceSettings.voice !== false,
      soundEffects: sourceSettings.soundEffects !== false,
      vibration: sourceSettings.vibration !== false,
      motion: sourceSettings.motion !== false,
      shortRewards: sourceSettings.shortRewards === true,
      choiceCount: [2, 3, "auto"].includes(sourceSettings.choiceCount) ? sourceSettings.choiceCount : "auto",
      unlockAllRoutes: sourceSettings.unlockAllRoutes === true,
      dailyAdventure: sourceSettings.dailyAdventure !== false,
    },
    migration: {
      v1Completed: value?.migration?.v1Completed === true,
      completedAt: validDate(value?.migration?.completedAt),
      hadLegacyData: value?.migration?.hadLegacyData === true,
    },
  };
}

function normalizeMasteryRecord(value, id) {
  return createMastery(id, value ?? {});
}

function normalizeCollections(value) {
  return {
    id: "main",
    trains: isPlainObject(value?.trains) ? clone(value.trains) : {},
    backgrounds: isPlainObject(value?.backgrounds) ? clone(value.backgrounds) : {},
    stamps: isPlainObject(value?.stamps) ? clone(value.stamps) : {},
    tickets: Array.isArray(value?.tickets) ? clone(value.tickets).slice(0, 2000) : [],
  };
}

function mergeProfile(current, incoming) {
  return {
    ...current, ...incoming,
    stars: Math.max(current.stars, incoming.stars),
    journeys: Math.max(current.journeys, incoming.journeys),
    settings: { ...current.settings, ...incoming.settings },
  };
}
function mergeMastery(current, incoming) {
  if (!current) return incoming;
  return Date.parse(incoming.lastSeenAt ?? 0) >= Date.parse(current.lastSeenAt ?? 0) ? incoming : current;
}
function mergeCollections(current, incoming) {
  const tickets = [...current.tickets, ...incoming.tickets];
  return normalizeCollections({
    trains: { ...current.trains, ...incoming.trains },
    backgrounds: { ...current.backgrounds, ...incoming.backgrounds },
    stamps: Object.fromEntries(ROUTES.map(({ id }) => [id, [...(current.stamps[id] ?? []), ...(incoming.stamps[id] ?? [])]
      .filter((item, index, all) => all.findIndex(({ station }) => station === item.station) === index)])),
    tickets: tickets.filter((item, index) => tickets.findIndex(({ id }) => id === item.id) === index),
  });
}

function clone(value) { return value == null ? value : typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value)); }
function safeCount(value) { const number = Number(value); return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0; }
function isSafeCount(value) { return Number.isInteger(value) && value >= 0 && value <= 10_000_000; }
function isPlainObject(value) { return value !== null && typeof value === "object" && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null); }
function validDate(value) { const time = typeof value === "number" ? value : Date.parse(value); return Number.isFinite(time) ? new Date(time).toISOString() : null; }
function booleanMap(defaults, value) { return Object.fromEntries(Object.keys(defaults).map((key) => [key, value?.[key] !== false])); }
function getGlobalLocalStorage() { try { return globalThis.localStorage ?? null; } catch { return null; } }
function localDateKey(date) {
  if (!Number.isFinite(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function isValidMasteryShape(value) {
  if (!hasExactKeys(value, ["id", "seen", "correct", "incorrect", "hintCount", "streak", "reviewLevel", "modeStats", "lastSeenAt", "lastCorrectAt", "dueAt", "history"])) return false;
  const counters = ["seen", "correct", "incorrect", "hintCount", "streak", "reviewLevel"];
  if (!counters.every((key) => isSafeCount(value[key]))) return false;
  if (value.correct + value.incorrect !== value.seen || value.streak > value.correct || value.reviewLevel > 3) return false;
  if (!isPlainObject(value.modeStats) || !Array.isArray(value.history) || value.history.length > 12) return false;
  if (![value.lastSeenAt, value.lastCorrectAt, value.dueAt].every((item) => item == null || validDate(item))) return false;
  for (const [mode, stats] of Object.entries(value.modeStats)) {
    if (!QUESTION_MODES.includes(mode) || !isPlainObject(stats)
      || !hasExactKeys(stats, ["seen", "correct", "incorrect", "hints"])
      || !["seen", "correct", "incorrect", "hints"].every((key) => isSafeCount(stats[key]))) return false;
  }
  return value.history.every((item) => isPlainObject(item) && hasExactKeys(item, ["at", "mode", "correct", "hinted"]) && QUESTION_MODES.includes(item.mode)
    && typeof item.correct === "boolean" && typeof item.hinted === "boolean" && Boolean(validDate(item.at)));
}

function isValidProfileShape(value) {
  const trainIds = new Set(TRAIN_UNLOCKS.map(({ id }) => id));
  const backgroundIds = new Set(BACKGROUND_UNLOCKS.map(({ id }) => id));
  if (!hasExactKeys(value, ["id", "stars", "journeys", "selectedTrain", "selectedBackground", "settings", "migration", "createdAt", "updatedAt"])
    || value.id !== "main" || !isSafeCount(value.stars) || !isSafeCount(value.journeys)
    || !trainIds.has(value.selectedTrain) || !backgroundIds.has(value.selectedBackground)
    || !validDate(value.createdAt) || !validDate(value.updatedAt)) return false;
  const settings = value.settings;
  const legacySettingKeys = ["sessionLength", "enabledRoutes", "enabledModes", "voice", "soundEffects", "vibration", "motion", "shortRewards", "choiceCount", "unlockAllRoutes"];
  const settingKeysValid = hasExactKeys(settings, legacySettingKeys) || hasExactKeys(settings, [...legacySettingKeys, "dailyAdventure"]);
  if (!isPlainObject(settings) || !settingKeysValid
    || ![4, 6, 8].includes(settings.sessionLength) || ![2, 3, "auto"].includes(settings.choiceCount)
    || !["voice", "soundEffects", "vibration", "motion", "shortRewards", "unlockAllRoutes"].every((key) => typeof settings[key] === "boolean")
    || (settings.dailyAdventure !== undefined && typeof settings.dailyAdventure !== "boolean")
    || !isExactBooleanMap(settings.enabledRoutes, ROUTES.map(({ id }) => id))
    || !isExactBooleanMap(settings.enabledModes, QUESTION_MODES)) return false;
  const migration = value.migration;
  return isPlainObject(migration) && hasExactKeys(migration, ["v1Completed", "completedAt", "hadLegacyData"])
    && typeof migration.v1Completed === "boolean" && typeof migration.hadLegacyData === "boolean"
    && (migration.completedAt === null || Boolean(validDate(migration.completedAt)));
}

function isValidCollectionsShape(value) {
  if (!hasExactKeys(value, ["id", "trains", "backgrounds", "stamps", "tickets"]) || value.id !== "main"
    || !isPlainObject(value.trains) || !isPlainObject(value.backgrounds) || !isPlainObject(value.stamps)
    || !Array.isArray(value.tickets) || value.tickets.length > 2000) return false;
  const trainIds = new Set(TRAIN_UNLOCKS.map(({ id }) => id));
  const backgroundIds = new Set(BACKGROUND_UNLOCKS.map(({ id }) => id));
  for (const [id, item] of Object.entries(value.trains)) {
    if (!trainIds.has(id) || !isAcquiredItem(item, true)) return false;
  }
  for (const [id, item] of Object.entries(value.backgrounds)) {
    if (!backgroundIds.has(id) || !isAcquiredItem(item, false)) return false;
  }
  for (const [routeId, stamps] of Object.entries(value.stamps)) {
    const route = ROUTES.find(({ id }) => id === routeId);
    if (!route || !Array.isArray(stamps) || stamps.length > route.stationCount) return false;
    const stations = new Set();
    for (const stamp of stamps) {
      if (!isPlainObject(stamp) || !hasExactKeys(stamp, ["station", "acquiredAt"])
        || !Number.isInteger(stamp.station) || stamp.station < 1 || stamp.station > route.stationCount
        || stations.has(stamp.station) || !validDate(stamp.acquiredAt)) return false;
      stations.add(stamp.station);
    }
  }
  const ticketIds = new Set();
  for (const ticket of value.tickets) {
    if (!isPlainObject(ticket) || !hasExactKeys(ticket, ["id", "routeId", "color", "acquiredAt"])
      || typeof ticket.id !== "string" || !/^[A-Za-z0-9._-]{1,100}$/.test(ticket.id)
      || !ROUTES.some(({ id }) => id === ticket.routeId) || !["blue", "orange", "green", "pink"].includes(ticket.color)
      || !validDate(ticket.acquiredAt) || ticketIds.has(ticket.id)) return false;
    ticketIds.add(ticket.id);
  }
  return true;
}

function isAcquiredItem(item, allowLegacy) {
  if (!isPlainObject(item)) return false;
  const allowedKeys = allowLegacy && item.legacy === true ? ["acquiredAt", "legacy"] : ["acquiredAt"];
  return hasExactKeys(item, allowedKeys) && Boolean(validDate(item.acquiredAt));
}

function isExactBooleanMap(value, keys) {
  return isPlainObject(value) && hasExactKeys(value, keys) && keys.every((key) => typeof value[key] === "boolean");
}

function hasExactKeys(value, keys) {
  if (!isPlainObject(value)) return false;
  const actual = Object.keys(value);
  return actual.length === keys.length && actual.every((key) => keys.includes(key));
}
