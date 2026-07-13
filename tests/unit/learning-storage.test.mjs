import test from "node:test";
import assert from "node:assert/strict";
import { createMastery, getMasteryState } from "../../src/core/mastery.js";
import { BACKUP_SCHEMA, createStorage, validateBackup } from "../../src/core/storage.js";
import { createSession } from "../../src/core/session.js";
import { createFakeIndexedDB } from "./fake-indexeddb.mjs";

const NOW = Date.UTC(2026, 0, 20, 12);

test("IndexedDB経路でprofile/mastery/sessions/collectionsをCRUDできる", async () => {
  const storage = await createStorage({ indexedDB: createFakeIndexedDB(), localStorage: null, now: () => NOW });
  assert.equal(storage.kind, "indexeddb");
  const profile = await storage.getProfile();
  profile.stars = 12;
  await storage.saveProfile(profile);
  assert.equal((await storage.getProfile()).stars, 12);
  await storage.saveMastery(createMastery("a", { seen: 2, correct: 1, incorrect: 1 }));
  assert.equal((await storage.getMastery("a")).seen, 2);
  await storage.saveSession(createSession({ id: "s1", routeId: "a", count: 4, now: NOW, random: () => 0.3 }));
  assert.equal((await storage.getSessions()).length, 1);
  const collections = await storage.getCollections();
  collections.tickets.push({ id: "a-1", routeId: "a", color: "blue", acquiredAt: new Date(NOW).toISOString() });
  await storage.saveCollections(collections);
  assert.equal((await storage.getCollections()).tickets.length, 1);
  await storage.deleteSession("s1");
  assert.equal((await storage.getSessions()).length, 0);
  const backup = await storage.exportBackup();
  const imported = JSON.parse(backup);
  imported.profile.stars = 64;
  assert.equal((await storage.importBackup(imported, { mode: "replace" })).imported, true);
  assert.equal((await storage.getProfile()).stars, 64);
});

test("v1データを保持したまま星・旅・文字・車両・音を一度だけ移行する", async () => {
  const legacy = { stars: 23, journeys: 4, learned: ["あ", "い"], selectedTrain: "komachi", sound: false };
  const localStorage = { getItem: () => JSON.stringify(legacy) };
  const storage = await createStorage({ forceMemory: true, localStorage, now: () => NOW });
  const profile = await storage.getProfile();
  assert.equal(profile.stars, 23);
  assert.equal(profile.journeys, 4);
  assert.equal(profile.selectedTrain, "komachi");
  assert.equal(profile.settings.voice, false);
  assert.equal(profile.migration.v1Completed, true);
  assert.equal(getMasteryState(await storage.getMastery("a")), "mastered");
  assert.ok((await storage.getCollections()).trains.komachi);
  assert.equal((await storage.migrateV1()).reason, "already-migrated");
});

test("JSONは検証・差分確認後にreplace/mergeで復元でき、不正入力は変更しない", async () => {
  const source = await createStorage({ forceMemory: true, localStorage: null, now: () => NOW });
  const profile = await source.getProfile(); profile.stars = 42; await source.saveProfile(profile);
  await source.saveMastery(createMastery("a", { seen: 3, correct: 3 }));
  await source.saveSession(createSession({ id: "resume-me", routeId: "a", count: 4, now: NOW, random: () => 0.2 }));
  const json = await source.exportBackup();
  assert.equal(JSON.parse(json).schema, BACKUP_SCHEMA);

  const target = await createStorage({ forceMemory: true, localStorage: null, now: () => NOW });
  const inspection = await target.inspectBackup(json);
  assert.equal(inspection.valid, true);
  assert.equal(inspection.summary.incomingStars, 42);
  assert.equal((await target.importBackup(json, { mode: "replace" })).imported, true);
  assert.equal((await target.getProfile()).stars, 42);
  assert.equal((await target.getMastery("a")).seen, 3);
  assert.equal((await target.getActiveSession()).id, "resume-me");

  const invalid = JSON.stringify({ schema: BACKUP_SCHEMA, version: 99 });
  assert.equal(validateBackup(invalid).valid, false);
  assert.equal((await target.importBackup(invalid)).valid, false);
  assert.equal((await target.getProfile()).stars, 42);
});

test("初期化後に残存v1データを再移行しない", async () => {
  const localStorage = { getItem: () => JSON.stringify({ stars: 99, learned: ["あ"] }) };
  const storage = await createStorage({ forceMemory: true, localStorage, now: () => NOW });
  await storage.reset();
  assert.equal((await storage.getProfile()).stars, 0);
  assert.equal((await storage.migrateV1()).reason, "already-migrated");
  assert.equal((await storage.getMastery("a")).seen, 0);
});

test("バックアップ内の7形式固有payloadと過長DOM文字列をすべて拒否する", async () => {
  const modes = ["sound-choice", "word-initial", "ticket-match", "carriage-order", "platform-arrival", "glyph-discrimination", "trace", "sound-choice"];
  const schedule = modes.map((mode, index) => ({ kanaId: ["a", "i", "u", "e", "o"][index % 5], mode, source: "new" }));
  const storage = await createStorage({ forceMemory: true, localStorage: null, now: () => NOW });
  await storage.saveSession(createSession({ id: "all-modes", routeId: "a", schedule, now: NOW, random: () => 0.3 }));
  const clean = JSON.parse(await storage.exportBackup());
  assert.equal(validateBackup(clean).valid, true);

  const corruptions = {
    "sound-choice": (question) => { question.choices[0].ariaLabel = "あ".repeat(500); },
    "word-initial": (question) => { question.image.value = { html: "<img>" }; },
    "ticket-match": (question) => { question.sample.variant = "remote"; },
    "carriage-order": (question) => { question.tokens[0].glyph = "x".repeat(500); },
    "platform-arrival": (question) => { question.choices[0].vehicleColor = "url(evil)"; },
    "glyph-discrimination": (question) => { question.focusPairIds = ["not-a-kana"]; },
    trace: (question) => { question.glyph = "<svg onload=alert(1)>"; },
  };
  for (const mode of Object.keys(corruptions)) {
    const backup = structuredClone(clean);
    const question = backup.sessions[0].questions.find((item) => item.mode === mode);
    corruptions[mode](question);
    assert.equal(validateBackup(backup).valid, false, mode);
  }
});

test("バックアップのprofile/collections列挙値と余分な項目を拒否する", async () => {
  const storage = await createStorage({ forceMemory: true, localStorage: null, now: () => NOW });
  const clean = JSON.parse(await storage.exportBackup());
  const badTrain = structuredClone(clean); badTrain.profile.selectedTrain = "https://evil.example/train";
  assert.equal(validateBackup(badTrain).valid, false);
  const badSetting = structuredClone(clean); badSetting.profile.settings.choiceCount = "many";
  assert.equal(validateBackup(badSetting).valid, false);
  const extra = structuredClone(clean); extra.profile.settings.injectedHtml = "<script>alert(1)</script>";
  assert.equal(validateBackup(extra).valid, false);
  const badCollection = structuredClone(clean); badCollection.collections.backgrounds.remote = { acquiredAt: new Date(NOW).toISOString() };
  assert.equal(validateBackup(badCollection).valid, false);
});
