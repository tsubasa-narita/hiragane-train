import test from "node:test";
import assert from "node:assert/strict";
import { KANA, KANA_BY_ID, QUESTION_MODES, validateKanaData } from "../../src/data/kana.js";
import { ROUTES } from "../../src/data/routes.js";

test("71文字が12路線に重複なく収録されている", () => {
  assert.equal(KANA.length, 71);
  assert.equal(ROUTES.length, 12);
  assert.deepEqual(validateKanaData(), []);
  const assigned = ROUTES.flatMap(({ kanaIds }) => kanaIds);
  assert.equal(assigned.length, 71);
  assert.equal(new Set(assigned).size, 71);
  assert.ok(assigned.every((id) => KANA_BY_ID.has(id)));
  assert.equal(QUESTION_MODES.length, 7);
});
test("全文字に幼児向け問題生成に必要なメタデータがある", () => {
  for (const item of KANA) {
    assert.ok(item.word.length >= 2, item.id);
    assert.ok(item.emoji, item.id);
    assert.ok(item.prompt.includes("どれかな"), item.id);
    assert.ok(item.targetIndex >= 0, item.id);
    assert.ok(item.similar.length >= 1, item.id);
  }
});
