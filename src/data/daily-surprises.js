export const DAILY_SURPRISES = Object.freeze([
  surprise("moonlight-coast", "つきあかり うみべごう", "assets/daily/moonlight-coast.webp", "うみの うえを すいすい はしるよ", "#1f8f88"),
  surprise("firefly-forest", "ほたるの もりごう", "assets/daily/firefly-forest.webp", "ひかる もりを ぬけて しゅっぱつ", "#e75f45"),
  surprise("aurora-snow", "オーロラ ゆきごう", "assets/daily/aurora-snow.webp", "きらきらの ゆきの えきに とうちゃく", "#e8a817"),
  surprise("starlight-station", "ほしぞら とっきゅう", "assets/daily/starlight-station.webp", "おほしさまの えきで おやすみ", "#4b83c5"),
]);

export const DAILY_SURPRISE_BY_ID = new Map(DAILY_SURPRISES.map((item) => [item.id, item]));

export function getDailySurprise(id) {
  return DAILY_SURPRISE_BY_ID.get(id) ?? DAILY_SURPRISES[0];
}

function surprise(id, name, src, description, color) {
  return Object.freeze({ id, name, src, description, color, width: 1280, height: 720 });
}
