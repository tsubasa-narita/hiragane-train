/**
 * Curriculum routes. Unlock requirements are declarative so the parent UI can
 * explain a lock without duplicating business logic.
 */
export const ROUTES = Object.freeze([
  route("a", "あいうえお線", ["a", "i", "u", "e", "o"], "seaside", { type: "always" }),
  route("ka", "かきくけこ線", ["ka", "ki", "ku", "ke", "ko"], "mountain", previous("a", 2)),
  route("sa", "さしすせそ線", ["sa", "shi", "su", "se", "so"], "country", previous("ka", 2)),
  route("ta", "たちつてと線", ["ta", "chi", "tsu", "te", "to"], "city", previous("sa", 2)),
  route("na", "なにぬねの線", ["na", "ni", "nu", "ne", "no"], "snow", previous("ta", 2)),
  route("ha", "はひふへほ線", ["ha", "hi", "fu", "he", "ho"], "sunset", previous("na", 2)),
  route("ma", "まみむめも線", ["ma", "mi", "mu", "me", "mo"], "seaside", previous("ha", 2)),
  route("ya", "やゆよ線", ["ya", "yu", "yo"], "mountain", previous("ma", 2)),
  route("ra", "らりるれろ線", ["ra", "ri", "ru", "re", "ro"], "country", previous("ya", 2)),
  route("wa", "わをん線", ["wa", "wo", "n"], "city", previous("ra", 2)),
  route("voiced", "がざだ行線", [
    "ga", "gi", "gu", "ge", "go",
    "za", "ji", "zu", "ze", "zo",
    "da", "di", "du", "de", "do",
  ], "snow", { type: "basic-at-least", status: "almost", count: 20 }),
  route("semi-voiced", "ばぱ行線", [
    "ba", "bi", "bu", "be", "bo",
    "pa", "pi", "pu", "pe", "po",
  ], "sunset", { type: "route-at-least", routeId: "voiced", status: "almost", count: 5 }),
]);

function previous(routeId, count) {
  return { type: "route-at-least", routeId, status: "almost", count };
}
function route(id, name, kanaIds, theme, unlock) {
  return Object.freeze({
    id,
    name,
    shortName: name.replace("線", ""),
    kanaIds: Object.freeze(kanaIds),
    theme,
    unlock: Object.freeze(unlock),
    stationCount: Math.min(5, kanaIds.length),
  });
}

export const ROUTE_BY_ID = new Map(ROUTES.map((item) => [item.id, item]));
export const BASIC_ROUTE_IDS = Object.freeze(ROUTES.slice(0, 10).map(({ id }) => id));
export const ADVANCED_ROUTE_IDS = Object.freeze(ROUTES.slice(10).map(({ id }) => id));

export function getRoute(routeId) {
  return ROUTE_BY_ID.get(routeId) ?? null;
}

export function getRouteForKana(kanaId) {
  return ROUTES.find((item) => item.kanaIds.includes(kanaId)) ?? null;
}
