import { KANA, KANA_BY_ID, QUESTION_MODES } from "../data/kana.js";
import { getMasteryState } from "./mastery.js";

const TICKET_STYLES = Object.freeze(["sky", "sun", "leaf", "berry"]);
const VEHICLE_COLORS = TICKET_STYLES;
const SAFE_ID = /^[A-Za-z0-9:._-]{1,180}$/;
const COMMON_KEYS = ["id", "mode", "kanaId", "routeId", "answer", "prompt"];
const MODE_KEYS = Object.freeze({
  "sound-choice": [...COMMON_KEYS, "audio", "choices"],
  "word-initial": [...COMMON_KEYS, "image", "word", "targetIndex", "wordMode", "audio", "choices"],
  "ticket-match": [...COMMON_KEYS, "sample", "choices"],
  "carriage-order": [...COMMON_KEYS, "image", "word", "tokens", "interaction"],
  "platform-arrival": [...COMMON_KEYS, "audio", "choices", "timed"],
  "glyph-discrimination": [...COMMON_KEYS, "focusPairIds", "choices"],
  trace: [...COMMON_KEYS, "glyph", "traceGuideKey", "thresholds", "maxGuidedRetries"],
});

export function generateQuestion(kanaId, mode, options = {}) {
  const target = KANA_BY_ID.get(kanaId);
  if (!target) throw new RangeError(`未定義の文字です: ${kanaId}`);
  if (!QUESTION_MODES.includes(mode)) throw new RangeError(`未定義の問題形式です: ${mode}`);
  const random = typeof options.random === "function" ? options.random : Math.random;
  const pool = (options.kana ?? KANA).filter((item) => item.id !== target.id);
  const choiceCount = resolveChoiceCount(options.choiceCount, options.mastery);
  const id = options.id ?? `${mode}:${target.id}:${Date.now().toString(36)}`;
  const common = { id, mode, kanaId: target.id, routeId: target.routeId, answer: target.id };

  switch (mode) {
    case "sound-choice":
      return freezeQuestion({
        ...common,
        prompt: `「${target.kana}」は、どれかな？`,
        audio: { type: "kana", key: target.kana, fallbackText: target.kana },
        choices: glyphChoices(target, pool, choiceCount, random),
      });
    case "word-initial":
      return freezeQuestion({
        ...common,
        prompt: target.prompt,
        image: { type: "emoji", value: target.emoji, alt: target.word },
        word: target.word,
        targetIndex: target.targetIndex,
        wordMode: target.wordMode,
        audio: { type: "dynamic", fallbackText: target.prompt },
        choices: glyphChoices(target, pool, choiceCount, random),
      });
    case "ticket-match":
      return freezeQuestion({
        ...common,
        prompt: "おなじ もじの きっぷを みつけよう！",
        sample: { kana: target.kana, variant: "sample" },
        choices: glyphChoices(target, pool, choiceCount, random).map((choice, index) => ({
          ...choice,
          style: TICKET_STYLES[index % TICKET_STYLES.length],
          scale: 0.88 + (index % 3) * 0.12,
          rotation: [-2, 1, 2][index % 3],
        })),
      });
    case "carriage-order": {
      const sequence = Array.from(target.word).map((glyph, index) => ({ id: `${index}:${glyph}`, glyph, position: index }));
      return freezeQuestion({
        ...common,
        prompt: `${target.word}の じゅんに、かしゃを つなごう！`,
        image: { type: "emoji", value: target.emoji, alt: target.word },
        word: target.word,
        answer: sequence.map(({ id: tokenId }) => tokenId),
        tokens: shuffled(sequence, random),
        interaction: ["tap", "drag"],
      });
    }
    case "platform-arrival":
      return freezeQuestion({
        ...common,
        prompt: `「${target.kana}」のでんしゃを、ホームに いれよう！`,
        audio: { type: "kana", key: target.kana, fallbackText: target.kana },
        choices: glyphChoices(target, pool, choiceCount, random).map((choice, index) => ({
          ...choice,
          platform: index + 1,
          vehicleColor: TICKET_STYLES[index % TICKET_STYLES.length],
        })),
        timed: false,
      });
    case "glyph-discrimination": {
      const similarityPool = target.similar.map((similarId) => KANA_BY_ID.get(similarId)).filter(Boolean);
      return freezeQuestion({
        ...common,
        prompt: `よくみて、「${target.kana}」を みつけよう！`,
        focusPairIds: similarityPool.map(({ id: similarId }) => similarId),
        choices: glyphChoices(target, [...similarityPool, ...pool], choiceCount, random),
      });
    }
    case "trace":
      return freezeQuestion({
        ...common,
        prompt: `せんろを なぞって、「${target.kana}」を かこう！`,
        glyph: target.kana,
        traceGuideKey: target.traceGuideKey,
        thresholds: { guideCoverage: 0.60, insideRatio: 0.65, checkpointRatio: 0.70 },
        maxGuidedRetries: 2,
      });
    default:
      throw new RangeError(`未定義の問題形式です: ${mode}`);
  }
}

export function generateQuestions(schedule, options = {}) {
  return schedule.map((item, index) => generateQuestion(item.kanaId, item.mode, {
    ...options,
    id: options.sessionId ? `${options.sessionId}:${index}` : undefined,
  }));
}

export function isCorrectAnswer(question, response) {
  if (!question) return false;
  if (question.mode === "carriage-order") {
    return Array.isArray(response)
      && response.length === question.answer.length
      && response.every((value, index) => value === question.answer[index]);
  }
  return response === question.answer;
}

export function validateQuestion(question) {
  const errors = [];
  if (!isPlainObject(question)) return ["問題がオブジェクトではありません"];
  if (!QUESTION_MODES.includes(question.mode)) return ["問題形式が不正です"];
  rejectUnexpectedKeys(question, MODE_KEYS[question.mode], "問題", errors);
  const target = KANA_BY_ID.get(question.kanaId);
  if (!target) errors.push("対象文字が不正です");
  if (!isSafeId(question.id)) errors.push("問題IDが不正です");
  if (target && question.routeId !== target.routeId) errors.push("路線IDが対象文字と一致しません");
  if (!target) return errors;

  const expectedPrompt = promptFor(target, question.mode);
  if (!isSafeText(question.prompt, 120) || question.prompt !== expectedPrompt) errors.push("案内文が不正です");
  if (question.mode !== "carriage-order" && question.answer !== target.id) errors.push("正解IDが不正です");

  switch (question.mode) {
    case "sound-choice":
      validateKanaAudio(question.audio, target, errors);
      validateChoices(question.choices, target, "plain", errors);
      break;
    case "word-initial":
      validateImage(question.image, target, errors);
      if (question.word !== target.word || !isSafeText(question.word, 12)) errors.push("単語が不正です");
      if (question.targetIndex !== target.targetIndex) errors.push("対象文字位置が不正です");
      if (question.wordMode !== target.wordMode || !["initial", "contains"].includes(question.wordMode)) errors.push("単語問題形式が不正です");
      if (!isPlainObject(question.audio) || question.audio.type !== "dynamic"
        || question.audio.fallbackText !== target.prompt || !hasOnlyKeys(question.audio, ["type", "fallbackText"])) errors.push("単語音声が不正です");
      validateChoices(question.choices, target, "plain", errors);
      break;
    case "ticket-match":
      if (!isPlainObject(question.sample) || !hasOnlyKeys(question.sample, ["kana", "variant"])
        || question.sample.kana !== target.kana || question.sample.variant !== "sample") errors.push("見本切符が不正です");
      validateChoices(question.choices, target, "ticket", errors);
      break;
    case "carriage-order":
      validateImage(question.image, target, errors);
      validateCarriage(question, target, errors);
      break;
    case "platform-arrival":
      validateKanaAudio(question.audio, target, errors);
      if (question.timed !== false) errors.push("ホーム到着に時間制限は設定できません");
      validateChoices(question.choices, target, "platform", errors);
      break;
    case "glyph-discrimination":
      if (!Array.isArray(question.focusPairIds)
        || question.focusPairIds.length < 1 || question.focusPairIds.length > 4
        || question.focusPairIds.some((id) => !KANA_BY_ID.has(id) || !target.similar.includes(id))
        || new Set(question.focusPairIds).size !== question.focusPairIds.length) errors.push("比較文字が不正です");
      validateChoices(question.choices, target, "plain", errors);
      break;
    case "trace":
      validateTrace(question, target, errors);
      break;
  }
  return errors;
}

function promptFor(target, mode) {
  return {
    "sound-choice": `「${target.kana}」は、どれかな？`,
    "word-initial": target.prompt,
    "ticket-match": "おなじ もじの きっぷを みつけよう！",
    "carriage-order": `${target.word}の じゅんに、かしゃを つなごう！`,
    "platform-arrival": `「${target.kana}」のでんしゃを、ホームに いれよう！`,
    "glyph-discrimination": `よくみて、「${target.kana}」を みつけよう！`,
    trace: `せんろを なぞって、「${target.kana}」を かこう！`,
  }[mode];
}

function validateChoices(choices, target, variant, errors) {
  if (!Array.isArray(choices) || choices.length < 2 || choices.length > 3) {
    errors.push("選択肢は2〜3個必要です");
    return;
  }
  const ids = new Set();
  choices.forEach((choice, index) => {
    const allowed = variant === "ticket"
      ? ["id", "kana", "ariaLabel", "style", "scale", "rotation"]
      : variant === "platform"
        ? ["id", "kana", "ariaLabel", "platform", "vehicleColor"]
        : ["id", "kana", "ariaLabel"];
    if (!isPlainObject(choice) || !hasOnlyKeys(choice, allowed)) {
      errors.push(`選択肢${index + 1}の構造が不正です`);
      return;
    }
    const item = KANA_BY_ID.get(choice.id);
    if (!item || choice.kana !== item.kana || choice.ariaLabel !== item.kana
      || !isSafeText(choice.kana, 2) || !isSafeText(choice.ariaLabel, 2)) errors.push(`選択肢${index + 1}の文字が不正です`);
    if (ids.has(choice.id)) errors.push("選択肢IDが重複しています");
    ids.add(choice.id);
    if (variant === "ticket") {
      const expectedScale = 0.88 + (index % 3) * 0.12;
      const expectedRotation = [-2, 1, 2][index % 3];
      if (!TICKET_STYLES.includes(choice.style) || choice.style !== TICKET_STYLES[index % TICKET_STYLES.length]
        || !isFiniteNumber(choice.scale, 0.5, 1.5) || Math.abs(choice.scale - expectedScale) > 1e-9
        || !isFiniteNumber(choice.rotation, -10, 10) || choice.rotation !== expectedRotation) errors.push(`選択肢${index + 1}の切符表示が不正です`);
    }
    if (variant === "platform") {
      if (!Number.isInteger(choice.platform) || choice.platform !== index + 1 || choice.platform < 1 || choice.platform > 3
        || !VEHICLE_COLORS.includes(choice.vehicleColor) || choice.vehicleColor !== VEHICLE_COLORS[index % VEHICLE_COLORS.length]) errors.push(`選択肢${index + 1}のホーム表示が不正です`);
    }
  });
  if (!ids.has(target.id)) errors.push("選択肢に正解がありません");
}

function validateCarriage(question, target, errors) {
  const expected = Array.from(target.word).map((glyph, index) => ({ id: `${index}:${glyph}`, glyph, position: index }));
  if (question.word !== target.word || !isSafeText(question.word, 12)) errors.push("貨車の単語が不正です");
  if (!Array.isArray(question.tokens) || question.tokens.length !== expected.length || question.tokens.length < 2 || question.tokens.length > 3) {
    errors.push("貨車は2〜3個必要です");
  } else {
    const expectedById = new Map(expected.map((item) => [item.id, item]));
    const ids = new Set();
    for (const token of question.tokens) {
      const canonical = isPlainObject(token) ? expectedById.get(token.id) : null;
      if (!canonical || !hasOnlyKeys(token, ["id", "glyph", "position"])
        || token.glyph !== canonical.glyph || token.position !== canonical.position
        || !isSafeText(token.glyph, 2)) errors.push("貨車トークンが不正です");
      if (ids.has(token?.id)) errors.push("貨車トークンが重複しています");
      ids.add(token?.id);
    }
  }
  const expectedAnswer = expected.map(({ id }) => id);
  if (!Array.isArray(question.answer) || question.answer.length !== expectedAnswer.length
    || question.answer.some((id, index) => id !== expectedAnswer[index] || !isSafeText(id, 8))) errors.push("貨車の正解順が不正です");
  if (!Array.isArray(question.interaction) || question.interaction.length !== 2
    || question.interaction[0] !== "tap" || question.interaction[1] !== "drag") errors.push("貨車の操作形式が不正です");
}

function validateTrace(question, target, errors) {
  if (question.glyph !== target.kana || question.traceGuideKey !== target.kana
    || !isSafeText(question.glyph, 2) || !isSafeText(question.traceGuideKey, 2)) errors.push("なぞり文字が不正です");
  const thresholds = question.thresholds;
  if (!isPlainObject(thresholds) || !hasOnlyKeys(thresholds, ["guideCoverage", "insideRatio", "checkpointRatio"])
    || thresholds.guideCoverage !== 0.60 || thresholds.insideRatio !== 0.65 || thresholds.checkpointRatio !== 0.70
    || !Object.values(thresholds ?? {}).every((value) => isFiniteNumber(value, 0, 1))) errors.push("なぞり判定値が不正です");
  if (question.maxGuidedRetries !== 2) errors.push("なぞり再試行回数が不正です");
}

function validateImage(image, target, errors) {
  if (!isPlainObject(image) || !hasOnlyKeys(image, ["type", "value", "alt"])
    || image.type !== "emoji" || image.value !== target.emoji || image.alt !== target.word
    || !isSafeText(image.value, 8) || !isSafeText(image.alt, 12)) errors.push("問題画像が不正です");
}

function validateKanaAudio(audio, target, errors) {
  if (!isPlainObject(audio) || !hasOnlyKeys(audio, ["type", "key", "fallbackText"])
    || audio.type !== "kana" || audio.key !== target.kana || audio.fallbackText !== target.kana
    || !isSafeText(audio.key, 2) || !isSafeText(audio.fallbackText, 2)) errors.push("文字音声が不正です");
}

function rejectUnexpectedKeys(value, allowed, label, errors) {
  if (!hasOnlyKeys(value, allowed)) errors.push(`${label}に未定義の項目があります`);
}

function hasOnlyKeys(value, allowed) {
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  return keys.length === allowed.length && keys.every((key) => allowed.includes(key));
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function isSafeText(value, maxLength) {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength && !/[\u0000-\u001F\u007F]/u.test(value);
}

function isSafeId(value) {
  return typeof value === "string" && SAFE_ID.test(value);
}

function isFiniteNumber(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function resolveChoiceCount(setting, mastery) {
  if (setting === 2 || setting === 3) return setting;
  return mastery && getMasteryState(mastery) !== "new" ? 3 : 2;
}

function glyphChoices(target, pool, count, random) {
  const unique = new Map();
  for (const similarId of target.similar) {
    const item = KANA_BY_ID.get(similarId);
    if (item) unique.set(item.id, item);
  }
  for (const item of pool) unique.set(item.id, item);
  const distractors = [...unique.values()].filter(({ id }) => id !== target.id).slice(0, Math.max(0, count - 1));
  const choices = [{ id: target.id, kana: target.kana, ariaLabel: target.kana }, ...distractors.map((item) => ({
    id: item.id,
    kana: item.kana,
    ariaLabel: item.kana,
  }))];
  return shuffled(choices, random);
}

function shuffled(items, random) {
  const output = items.map((item) => ({ ...item }));
  for (let index = output.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [output[index], output[swap]] = [output[swap], output[index]];
  }
  return output;
}

function freezeQuestion(question) {
  return Object.freeze(question);
}
