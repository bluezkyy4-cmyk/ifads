import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALERT_SOUND_PRESETS,
  ALERT_SOUND_STORAGE_KEY,
  alertSoundEventKey,
  normalizeAlertSoundPreference,
  readAlertSoundPreference,
  writeAlertSoundPreference,
} from './alertSound.js';

test('offers exactly ten distinct alert sound presets with valid notes', () => {
  assert.equal(ALERT_SOUND_PRESETS.length, 10);
  assert.equal(new Set(ALERT_SOUND_PRESETS.map((preset) => preset.id)).size, 10);
  assert.equal(ALERT_SOUND_PRESETS[2].id, 'digital');
  ALERT_SOUND_PRESETS.forEach((preset) => {
    assert.ok(preset.name);
    assert.ok(preset.notes.length > 0);
    preset.notes.forEach((note) => {
      assert.ok(note.frequency > 0);
      assert.ok(note.duration > 0);
    });
  });
});

test('normalizes invalid sound preferences to safe defaults', () => {
  assert.deepEqual(normalizeAlertSoundPreference({
    enabled: false,
    soundId: 'missing',
    volume: 2,
  }), {
    enabled: false,
    soundId: 'digital',
    volume: 1,
  });
});

test('reads and writes a device-local preference', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  const saved = writeAlertSoundPreference({ enabled: true, soundId: 'radar', volume: 0.4 }, storage);
  assert.deepEqual(saved, { enabled: true, soundId: 'radar', volume: 0.4 });
  assert.ok(values.has(ALERT_SOUND_STORAGE_KEY));
  assert.deepEqual(readAlertSoundPreference(storage), saved);
});

test('deduplication identity ignores delivery panel but changes with revision', () => {
  const base = {
    source: 'OPERATIONAL',
    eventType: 'FIRE_ORDER_ISSUED',
    alertId: 'alert-1',
    revision: 1,
  };
  assert.equal(
    alertSoundEventKey({ ...base, deliveryFireStationId: 'mortar-1' }),
    alertSoundEventKey({ ...base, deliveryFireStationId: 'mortar-2' }),
  );
  assert.notEqual(alertSoundEventKey(base), alertSoundEventKey({ ...base, revision: 2 }));
});
