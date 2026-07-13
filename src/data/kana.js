import { ROUTE_BY_ID } from "./routes.js";

export const QUESTION_MODES = Object.freeze([
  "sound-choice",
  "word-initial",
  "ticket-match",
  "carriage-order",
  "platform-arrival",
  "glyph-discrimination",
  "trace",
]);

const definitions = [
  // あ行
  ["a", "あ", "a", "あり", "🐜", "a", ["o"]], ["i", "い", "i", "いぬ", "🐕", "a", ["ri"]],
  ["u", "う", "u", "うし", "🐄", "a", ["fu"]], ["e", "え", "e", "えび", "🦐", "a", ["re"]],
  ["o", "お", "o", "おに", "👹", "a", ["a"]],
  // か行
  ["ka", "か", "ka", "かさ", "☂️", "ka", ["ya"]], ["ki", "き", "ki", "きのこ", "🍄", "ka", ["sa"]],
  ["ku", "く", "ku", "くま", "🐻", "ka", ["he"]], ["ke", "け", "ke", "けいと", "🧶", "ka", ["ha"]],
  ["ko", "こ", "ko", "こま", "🪀", "ka", ["ni"]],
  // さ行
  ["sa", "さ", "sa", "さる", "🐒", "sa", ["ki"]], ["shi", "し", "shi", "しか", "🦌", "sa", ["tsu"]],
  ["su", "す", "su", "すいか", "🍉", "sa", ["mu"]], ["se", "せ", "se", "せみ", "🪲", "sa", ["re"]],
  ["so", "そ", "so", "そら", "🌤️", "sa", ["n"]],
  // た行
  ["ta", "た", "ta", "たこ", "🐙", "ta", ["na"]], ["chi", "ち", "chi", "ちず", "🗺️", "ta", ["sa"]],
  ["tsu", "つ", "tsu", "つる", "🐦", "ta", ["shi"]], ["te", "て", "te", "てがみ", "✉️", "ta", ["de"]],
  ["to", "と", "to", "とら", "🐯", "ta", ["ko"]],
  // な行
  ["na", "な", "na", "なし", "🍐", "na", ["ta"]], ["ni", "に", "ni", "にじ", "🌈", "na", ["ko"]],
  ["nu", "ぬ", "nu", "ぬの", "🧣", "na", ["me"]], ["ne", "ね", "ne", "ねこ", "🐈", "na", ["re"]],
  ["no", "の", "no", "のり", "◼️", "na", ["me"]],
  // は行
  ["ha", "は", "ha", "はな", "🌷", "ha", ["ke"]], ["hi", "ひ", "hi", "ひと", "🧒", "ha", ["mi"]],
  ["fu", "ふ", "fu", "ふね", "⛵", "ha", ["u"]], ["he", "へ", "he", "へび", "🐍", "ha", ["ku"]],
  ["ho", "ほ", "ho", "ほし", "⭐", "ha", ["ma"]],
  // ま行
  ["ma", "ま", "ma", "まど", "🪟", "ma", ["ho"]], ["mi", "み", "mi", "みかん", "🍊", "ma", ["hi"]],
  ["mu", "む", "mu", "むし", "🐛", "ma", ["su"]], ["me", "め", "me", "めがね", "👓", "ma", ["nu"]],
  ["mo", "も", "mo", "もも", "🍑", "ma", ["ne"]],
  // や・ら・わ行
  ["ya", "や", "ya", "やま", "⛰️", "ya", ["ka"]], ["yu", "ゆ", "yu", "ゆき", "❄️", "ya", ["nu"]],
  ["yo", "よ", "yo", "よる", "🌙", "ya", ["ma"]],
  ["ra", "ら", "ra", "らっぱ", "📯", "ra", ["na"]], ["ri", "り", "ri", "りす", "🐿️", "ra", ["i"]],
  ["ru", "る", "ru", "くるま", "🚗", "ra", ["ro"]], ["re", "れ", "re", "れもん", "🍋", "ra", ["wa"]],
  ["ro", "ろ", "ro", "ろば", "🫏", "ra", ["ru"]],
  ["wa", "わ", "wa", "わに", "🐊", "wa", ["re"]], ["wo", "を", "wo", "ほんを", "📖", "wa", ["o"]],
  ["n", "ん", "n", "ぱん", "🍞", "wa", ["so"]],
  // が・ざ・だ行
  ["ga", "が", "ga", "がっき", "🎺", "voiced", ["ka"]], ["gi", "ぎ", "gi", "ぎん", "🥈", "voiced", ["ki"]],
  ["gu", "ぐ", "gu", "ぐみ", "🍬", "voiced", ["ku"]], ["ge", "げ", "ge", "げた", "👣", "voiced", ["ke"]],
  ["go", "ご", "go", "ごま", "⚫", "voiced", ["ko"]],
  ["za", "ざ", "za", "ざる", "🧺", "voiced", ["sa"]], ["ji", "じ", "ji", "じかん", "🕒", "voiced", ["shi", "di"]],
  ["zu", "ず", "zu", "ずこう", "🎨", "voiced", ["su", "du"]], ["ze", "ぜ", "ze", "ぜろ", "0️⃣", "voiced", ["se"]],
  ["zo", "ぞ", "zo", "ぞう", "🐘", "voiced", ["so"]],
  ["da", "だ", "da", "だるま", "🔴", "voiced", ["ta"]], ["di", "ぢ", "di", "ちぢむ", "🤏", "voiced", ["ji"]],
  ["du", "づ", "du", "つづみ", "🥁", "voiced", ["zu"]], ["de", "で", "de", "でんわ", "☎️", "voiced", ["te"]],
  ["do", "ど", "do", "どあ", "🚪", "voiced", ["to"]],
  // ば・ぱ行
  ["ba", "ば", "ba", "ばす", "🚌", "semi-voiced", ["ha", "pa"]], ["bi", "び", "bi", "びわ", "🍐", "semi-voiced", ["hi", "pi"]],
  ["bu", "ぶ", "bu", "ぶた", "🐖", "semi-voiced", ["fu", "pu"]], ["be", "べ", "be", "べる", "🔔", "semi-voiced", ["he", "pe"]],
  ["bo", "ぼ", "bo", "ぼうし", "🧢", "semi-voiced", ["ho", "po"]],
  ["pa", "ぱ", "pa", "ぱん", "🍞", "semi-voiced", ["ha", "ba"]], ["pi", "ぴ", "pi", "ぴあの", "🎹", "semi-voiced", ["hi", "bi"]],
  ["pu", "ぷ", "pu", "ぷりん", "🍮", "semi-voiced", ["fu", "bu"]], ["pe", "ぺ", "pe", "ぺん", "🖊️", "semi-voiced", ["he", "be"]],
  ["po", "ぽ", "po", "ぽすと", "📮", "semi-voiced", ["ho", "bo"]],
];

export const KANA = Object.freeze(definitions.map(([id, kana, romaji, word, emoji, routeId, similar]) => {
  const graphemes = Array.from(word);
  const targetIndex = graphemes.indexOf(kana);
  return Object.freeze({
    id,
    kana,
    romaji,
    routeId,
    word,
    reading: word,
    emoji,
    targetIndex,
    wordMode: targetIndex === 0 ? "initial" : "contains",
    prompt: targetIndex === 0
      ? `${word}の、さいしょのもじは、どれかな？`
      : `${word}に、はいっている「${kana}」は、どれかな？`,
    similar: Object.freeze(similar),
    // The tracing/audio subsystems are keyed by the display glyph.
    traceGuideKey: kana,
  });
}));

export const KANA_BY_ID = new Map(KANA.map((item) => [item.id, item]));
export const KANA_BY_GLYPH = new Map(KANA.map((item) => [item.kana, item]));

export function getKana(idOrGlyph) {
  return KANA_BY_ID.get(idOrGlyph) ?? KANA_BY_GLYPH.get(idOrGlyph) ?? null;
}

export function getKanaForRoute(routeId) {
  return KANA.filter((item) => item.routeId === routeId);
}

export function validateKanaData() {
  const errors = [];
  if (KANA.length !== 71) errors.push(`71文字ではありません: ${KANA.length}`);
  if (new Set(KANA.map(({ id }) => id)).size !== KANA.length) errors.push("文字IDが重複しています");
  if (new Set(KANA.map(({ kana }) => kana)).size !== KANA.length) errors.push("ひらがなが重複しています");
  for (const item of KANA) {
    if (!ROUTE_BY_ID.has(item.routeId)) errors.push(`${item.id}: 未定義の路線です`);
    if (item.targetIndex < 0) errors.push(`${item.id}: 例語に対象文字がありません`);
    for (const similar of item.similar) {
      if (!definitions.some(([id]) => id === similar)) errors.push(`${item.id}: 類似文字 ${similar} がありません`);
    }
  }
  return Object.freeze(errors);
}
