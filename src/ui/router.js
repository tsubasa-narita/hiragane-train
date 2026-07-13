export function createRouter(onRoute) {
  let route = location.hash.slice(1) || "home";
  function navigate(next, { replace = false } = {}) {
    const hash = `#${next}`;
    if (replace) history.replaceState(null, "", hash); else if (location.hash !== hash) location.hash = hash;
    route = next;
    onRoute(route);
  }
  const handler = () => { route = location.hash.slice(1) || "home"; onRoute(route); };
  addEventListener("hashchange", handler);
  return Object.freeze({ navigate, current: () => route, start: handler, destroy: () => removeEventListener("hashchange", handler) });
}
