import test from 'node:test';
import assert from 'node:assert/strict';

import { createHaptics, HAPTIC_PATTERNS } from '../../src/core/haptics.js';

test('known child-safe vibration patterns are sent as copies', () => {
  const calls = [];
  const haptics = createHaptics({ navigatorObject: { vibrate: (pattern) => { calls.push(pattern); return true; } } });
  assert.equal(haptics.trigger('correct'), true);
  assert.deepEqual(calls[0], HAPTIC_PATTERNS.correct);
  assert.notEqual(calls[0], HAPTIC_PATTERNS.correct);
});
test('disabled, unsupported and malformed patterns fail safely', () => {
  const haptics = createHaptics({ navigatorObject: {} });
  assert.equal(haptics.isSupported(), false);
  assert.equal(haptics.trigger('tap'), false);

  const calls = [];
  const supported = createHaptics({ navigatorObject: { vibrate: (value) => { calls.push(value); return true; } } });
  supported.setEnabled(false);
  assert.equal(supported.trigger('departure'), false);
  supported.setEnabled(true);
  assert.equal(supported.trigger([999]), false);
});

test('vibration API exceptions are contained', () => {
  const haptics = createHaptics({ navigatorObject: { vibrate: () => { throw new Error('denied'); } } });
  assert.equal(haptics.trigger('arrival'), false);
  assert.equal(haptics.cancel(), false);
});
