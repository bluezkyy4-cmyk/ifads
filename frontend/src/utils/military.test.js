import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expandScenarioGridCoord,
  formatUnitToFireLabel,
  formatScenarioGridCoord,
  normalizeScenarioGridInput,
  sanitizeScenarioGridInput,
} from './military.js';

test('battery Unit to Fire label follows the selected firing unit', () => {
  assert.equal(formatUnitToFireLabel('BATTERY', {
    firingUnit: { unitName: 'ร้อย.ป.471', shortName: '471', callSign: 'PINGPONG' },
  }), 'ร้อย.471');
  assert.equal(formatUnitToFireLabel('BATTERY', {
    firingUnit: { unitName: 'ร้อยป.477' },
  }), 'ร้อย.477');
  assert.equal(formatUnitToFireLabel('BATTERY', {
    firingUnit: { unitName: 'ร้อย  ป.473' },
  }), 'ร้อย.473');
});

test('battery Unit to Fire label uses unit identity fallbacks without changing other canonical labels', () => {
  assert.equal(formatUnitToFireLabel('BATTERY', { firingUnit: { shortName: 'ร้อย.473' } }), 'ร้อย.473');
  assert.equal(formatUnitToFireLabel('BATTERY', { firingUnit: { callSign: 'JJ' } }), 'JJ');
  assert.equal(formatUnitToFireLabel('BATTERY'), 'ร้อย.472');
  assert.equal(formatUnitToFireLabel('1ST_PLT', { firingUnit: { unitName: 'ร้อย.ป.471' } }), 'มว.1');
  assert.equal(formatUnitToFireLabel('#3', { firingUnit: { unitName: 'ร้อย.ป.471' } }), '#3');
});

test('grid input is numeric and limited to four characters', () => {
  assert.equal(sanitizeScenarioGridInput('12a345'), '1234');
  assert.equal(sanitizeScenarioGridInput('0073'), '0073');
});

test('grid input adds precision zeros on the right', () => {
  assert.equal(normalizeScenarioGridInput('7'), '7000');
  assert.equal(normalizeScenarioGridInput('73'), '7300');
  assert.equal(normalizeScenarioGridInput('735'), '7350');
  assert.equal(normalizeScenarioGridInput('7350'), '7350');
  assert.equal(normalizeScenarioGridInput('0073'), '0073');
  assert.equal(normalizeScenarioGridInput(''), '');
});

test('stored numeric coordinates remain exact while typed shorthand expands precision', () => {
  assert.equal(expandScenarioGridCoord('73'), 7300);
  assert.equal(expandScenarioGridCoord(73), 73);
  assert.equal(formatScenarioGridCoord(73), '0073');
});
