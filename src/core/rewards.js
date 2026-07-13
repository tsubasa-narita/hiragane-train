import { BASIC_ROUTE_IDS, ROUTES, ROUTE_BY_ID } from "../data/routes.js";
import { getMasteryState } from "./mastery.js";

const STATE_RANK = Object.freeze({ new: 0, practicing: 1, almost: 2, mastered: 3 });

export const TRAIN_UNLOCKS = Object.freeze([
  { id: "hayabusa", stars: 0 },
  { id: "komachi", stars: 15 },
  { id: "doctor-yellow", stars: 30 },
  { id: "n700s", stars: 50 },
  { id: "kagayaki", stars: 75 },
]);

export const BACKGROUND_UNLOCKS = Object.freeze([
  { id: "seaside", stars: 0 },
  { id: "mountain", stars: 10 },
  { id: "country", stars: 25 },
  { id: "city", stars: 45 },
  { id: "snow", stars: 70 },
  { id: "sunset", stars: 100 },
]);

export function createDefaultCollections(now = new Date().toISOString()) {
  return {
    id: "main",
    trains: { hayabusa: { acquiredAt: now } },
    backgrounds: { seaside: { acquiredAt: now } },
    stamps: {},
    tickets: [],
  };
}
export function isRouteUnlocked(routeId, mastery, options = {}) {
  const route = ROUTE_BY_ID.get(routeId);
  if (!route) return false;
  if (options.unlockAllRoutes === true) return true;
  const requirement = route.unlock;
  if (requirement.type === "always") return true;
  const map = asMap(mastery);
  if (requirement.type === "route-at-least") {
    const source = ROUTE_BY_ID.get(requirement.routeId);
    return countAtLeast(source?.kanaIds ?? [], map, requirement.status) >= requirement.count;
  }
  if (requirement.type === "basic-at-least") {
    const ids = BASIC_ROUTE_IDS.flatMap((id) => ROUTE_BY_ID.get(id).kanaIds);
    return countAtLeast(ids, map, requirement.status) >= requirement.count;
  }
  return false;
}

export function getRouteUnlockProgress(routeId, mastery, options = {}) {
  const route = ROUTE_BY_ID.get(routeId);
  if (!route) return null;
  if (options.unlockAllRoutes || route.unlock.type === "always") return { unlocked: true, current: 1, required: 1 };
  const map = asMap(mastery);
  const ids = route.unlock.type === "basic-at-least"
    ? BASIC_ROUTE_IDS.flatMap((id) => ROUTE_BY_ID.get(id).kanaIds)
    : ROUTE_BY_ID.get(route.unlock.routeId)?.kanaIds ?? [];
  const current = countAtLeast(ids, map, route.unlock.status);
  return { unlocked: current >= route.unlock.count, current, required: route.unlock.count, status: route.unlock.status };
}

export function getUnlockedRoutes(mastery, options = {}) {
  return ROUTES.filter(({ id }) => isRouteUnlocked(id, mastery, options)).map(({ id }) => id);
}

export function evaluateCollectionUnlocks(profile, collections, now = new Date().toISOString()) {
  const next = cloneCollections(collections, now);
  const unlocked = [];
  const stars = Math.max(0, Number(profile?.stars) || 0);
  for (const item of TRAIN_UNLOCKS) {
    if (stars >= item.stars && !next.trains[item.id]) {
      next.trains[item.id] = { acquiredAt: now };
      unlocked.push({ type: "train", id: item.id });
    }
  }
  // A v1 user's selected train must never become locked.
  if (profile?.selectedTrain && !next.trains[profile.selectedTrain]) {
    next.trains[profile.selectedTrain] = { acquiredAt: now, legacy: true };
    unlocked.push({ type: "train", id: profile.selectedTrain, legacy: true });
  }
  for (const item of BACKGROUND_UNLOCKS) {
    if (stars >= item.stars && !next.backgrounds[item.id]) {
      next.backgrounds[item.id] = { acquiredAt: now };
      unlocked.push({ type: "background", id: item.id });
    }
  }
  return { collections: next, unlocked };
}

export function applySessionRewards(profile, collections, sessionSummary, now = new Date().toISOString()) {
  if (!sessionSummary || sessionSummary.status !== "completed") {
    return { profile: { ...profile }, collections: cloneCollections(collections, now), unlocked: [], earnedStars: 0 };
  }
  const correct = Math.max(0, Number(sessionSummary.correct) || 0);
  const total = Math.max(correct, Number(sessionSummary.total) || 0);
  const perfectBonus = total > 0 && correct === total ? 2 : 1;
  const earnedStars = correct + perfectBonus;
  const nextProfile = {
    ...profile,
    id: "main",
    stars: Math.max(0, Number(profile?.stars) || 0) + earnedStars,
    journeys: Math.max(0, Number(profile?.journeys) || 0) + 1,
    updatedAt: now,
  };
  let nextCollections = cloneCollections(collections, now);
  const route = ROUTE_BY_ID.get(sessionSummary.routeId);
  if (route) {
    const existing = nextCollections.stamps[route.id] ?? [];
    if (existing.length < route.stationCount) {
      nextCollections.stamps[route.id] = [...existing, { station: existing.length + 1, acquiredAt: now }];
    }
    const color = ["blue", "orange", "green", "pink"][nextProfile.journeys % 4];
    const ticketId = `${route.id}-${nextProfile.journeys}`;
    if (!nextCollections.tickets.some(({ id }) => id === ticketId)) {
      nextCollections.tickets.push({ id: ticketId, routeId: route.id, color, acquiredAt: now });
    }
  }
  const result = evaluateCollectionUnlocks(nextProfile, nextCollections, now);
  nextCollections = result.collections;
  return { profile: nextProfile, collections: nextCollections, unlocked: result.unlocked, earnedStars };
}

function countAtLeast(ids, mastery, requiredStatus) {
  const required = STATE_RANK[requiredStatus] ?? STATE_RANK.almost;
  return ids.filter((id) => STATE_RANK[getMasteryState(mastery.get(id) ?? { id })] >= required).length;
}

function asMap(value) {
  if (value instanceof Map) return value;
  if (Array.isArray(value)) return new Map(value.map((item) => [item.id, item]));
  return new Map(Object.entries(value ?? {}).map(([id, item]) => [id, { ...item, id }]));
}

function cloneCollections(value, now) {
  const source = value ?? createDefaultCollections(now);
  return {
    id: "main",
    trains: structuredCloneSafe(source.trains ?? {}),
    backgrounds: structuredCloneSafe(source.backgrounds ?? {}),
    stamps: structuredCloneSafe(source.stamps ?? {}),
    tickets: structuredCloneSafe(source.tickets ?? []),
  };
}

function structuredCloneSafe(value) {
  return typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}
