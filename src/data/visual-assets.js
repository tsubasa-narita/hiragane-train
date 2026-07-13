/**
 * Project-owned visual asset registry.
 *
 * Paths are root-relative without a leading slash so they work both on
 * localhost and under the GitHub Pages sub-path. UI code may prepend its
 * configured base URL when needed.
 */

export const SCENE_ASSETS = freezeItems([
  scene("seaside", "うみべと はし", "assets/scenes/seaside-bridge.webp", 0, "あおい うみを わたる はし"),
  scene("mountain", "やまと トンネル", "assets/scenes/mountain-tunnel.webp", 10, "みどりの やまの トンネル"),
  scene("country", "たんぼと ちいさな えき", "assets/scenes/countryside-station.webp", 25, "のどかな たんぼの えき"),
  scene("city", "まちと こうかせん", "assets/scenes/city-viaduct.webp", 45, "たてものの あいだを はしる せんろ"),
  scene("snow", "ゆきの くに", "assets/scenes/snow-country.webp", 70, "ふわふわ ゆきの せかい"),
  scene("sunset", "ゆうやけと ほしぞら", "assets/scenes/sunset-stars.webp", 100, "ゆうやけから ほしぞらへ"),
]);

export const TRAIN_VISUAL_ASSETS = freezeItems([
  train("hayabusa", "E5けい はやぶさ", "E5系", "エメラルドグリーン", "assets/trains/hayabusa.webp", 0,
    "ながい はなの みどりいろの しんかんせん。"),
  train("komachi", "E6けい こまち", "E6系", "あか", "assets/trains/komachi.webp", 15,
    "あざやかな あかいろが かっこいい しんかんせん。"),
  train("doctor-yellow", "923がた ドクターイエロー", "923形", "きいろ", "assets/trains/doctor-yellow-v2.webp", 30,
    "せんろの あんぜんを みまもる きいろい しんかんせん。"),
  train("n700s", "N700Sけい", "N700S系", "しろと あお", "assets/trains/n700s.webp", 50,
    "しろい からだに あおい ラインの しんかんせん。"),
  train("kagayaki", "E7けい かがやき", "E7系", "あおと どういろ", "assets/trains/kagayaki.webp", 75,
    "あおと どういろの ラインが かがやく しんかんせん。"),
]);

export const STAMP_ASSETS = freezeItems([
  collectible("seaside", "うみべの スタンプ", "assets/stamps/seaside.svg"),
  collectible("mountain", "やまの スタンプ", "assets/stamps/mountain.svg"),
  collectible("country", "たんぼの スタンプ", "assets/stamps/country.svg"),
  collectible("city", "まちの スタンプ", "assets/stamps/city.svg"),
  collectible("snow", "ゆきの スタンプ", "assets/stamps/snow.svg"),
  collectible("sunset", "ゆうやけの スタンプ", "assets/stamps/sunset.svg"),
]);

export const TICKET_ASSETS = freezeItems([
  collectible("seaside", "うみべの きっぷ", "assets/tickets/seaside.svg", "blue"),
  collectible("mountain", "やまの きっぷ", "assets/tickets/mountain.svg", "green"),
  collectible("country", "たんぼの きっぷ", "assets/tickets/country.svg", "green"),
  collectible("city", "まちの きっぷ", "assets/tickets/city.svg", "blue"),
  collectible("snow", "ゆきの きっぷ", "assets/tickets/snow.svg", "pink"),
  collectible("sunset", "ゆうやけの きっぷ", "assets/tickets/sunset.svg", "orange"),
]);

export const TICKET_COLOR_FALLBACKS = Object.freeze({
  blue: "seaside",
  orange: "sunset",
  green: "mountain",
  pink: "snow",
});

export const SCENE_BY_ID = byId(SCENE_ASSETS);
export const TRAIN_VISUAL_BY_ID = byId(TRAIN_VISUAL_ASSETS);
export const STAMP_BY_THEME = byId(STAMP_ASSETS);
export const TICKET_BY_THEME = byId(TICKET_ASSETS);

export function getSceneAsset(id) {
  return SCENE_BY_ID.get(id) ?? null;
}

export function getTrainVisual(id) {
  return TRAIN_VISUAL_BY_ID.get(id) ?? null;
}

export function getStampAsset(theme) {
  return STAMP_BY_THEME.get(theme) ?? STAMP_BY_THEME.get("seaside");
}

export function getTicketAsset(theme, color = null) {
  const colorTheme = color ? TICKET_COLOR_FALLBACKS[color] : null;
  return TICKET_BY_THEME.get(colorTheme)
    ?? TICKET_BY_THEME.get(theme)
    ?? TICKET_BY_THEME.get("seaside");
}

function scene(id, name, src, unlockStars, description) {
  return { id, name, src, unlockStars, description, width: 1280, height: 720 };
}

function train(id, name, series, color, src, unlockStars, description) {
  return { id, name, series, color, src, unlockStars, description, width: 1200, height: 800 };
}

function collectible(id, name, src, color = null) {
  return color ? { id, name, src, color } : { id, name, src };
}

function freezeItems(items) {
  return Object.freeze(items.map((item) => Object.freeze(item)));
}

function byId(items) {
  return new Map(items.map((item) => [item.id, item]));
}
