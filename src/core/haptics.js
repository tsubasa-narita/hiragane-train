export const HAPTIC_PATTERNS = Object.freeze({
  tap: Object.freeze([12]),
  correct: Object.freeze([24]),
  departure: Object.freeze([18, 45, 28]),
  arrival: Object.freeze([20, 35, 20]),
});

export function createHaptics({
  navigatorObject = globalThis.navigator,
  enabled = true,
} = {}) {
  let isEnabled = Boolean(enabled);

  function isSupported() {
    return typeof navigatorObject?.vibrate === 'function';
  }

  function setEnabled(value) {
    isEnabled = Boolean(value);
    if (!isEnabled) cancel();
    return isEnabled;
  }

  function trigger(nameOrPattern = 'tap') {
    if (!isEnabled || !isSupported()) return false;
    const pattern = typeof nameOrPattern === 'string'
      ? HAPTIC_PATTERNS[nameOrPattern]
      : nameOrPattern;
    if (!Array.isArray(pattern) || !pattern.length
      || pattern.some((part) => !Number.isFinite(part) || part < 0 || part > 250)) return false;
    try {
      return navigatorObject.vibrate([...pattern]) !== false;
    } catch {
      return false;
    }
  }

  function cancel() {
    if (!isSupported()) return false;
    try { return navigatorObject.vibrate(0) !== false; } catch { return false; }
  }

  return Object.freeze({
    isSupported,
    isEnabled: () => isEnabled,
    setEnabled,
    trigger,
    cancel,
  });
}
