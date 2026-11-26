const test = require('node:test');
const assert = require('node:assert/strict');
const { requiresSessionTakeover, sessionDeviceLabel } = require('../src/services/activeSessionPolicy');

test('an active session requires explicit takeover confirmation', () => {
  const active = { id: 'session-1' };
  assert.equal(requiresSessionTakeover(active, false), true);
  assert.equal(requiresSessionTakeover(active, undefined), true);
  assert.equal(requiresSessionTakeover(active, true), false);
  assert.equal(requiresSessionTakeover(null, false), false);
});

test('session conflict exposes a safe device label only', () => {
  assert.equal(sessionDeviceLabel({ deviceName: 'Command Tablet' }), 'Command Tablet');
  assert.equal(sessionDeviceLabel({ userAgent: 'Mozilla/5.0 (iPad)' }), 'iPad');
  assert.equal(sessionDeviceLabel({ userAgent: 'Mozilla/5.0 Chrome/140.0' }), 'Google Chrome');
});
