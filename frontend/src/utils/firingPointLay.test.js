import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFiringPointActivationLayPatch,
  resolveFiringPointLayValue,
} from './firingPointLay.js';

test('uses the firing unit lay value when a shared firing point has no value', () => {
  assert.equal(
    resolveFiringPointLayValue({ azimuthOfLay: null }, { azimuthOfLay: 6300 }, 'azimuthOfLay'),
    6300,
  );
  assert.equal(
    resolveFiringPointLayValue({ deflection: '' }, { deflection: 4400 }, 'deflection'),
    4400,
  );
});

test('keeps a firing-point value ahead of its unit fallback', () => {
  assert.equal(
    resolveFiringPointLayValue({ azimuthOfLay: 120 }, { azimuthOfLay: 6300 }, 'azimuthOfLay'),
    120,
  );
});

test('activation uses Safety AOL first and otherwise preserves point or unit AOL', () => {
  assert.deepEqual(
    buildFiringPointActivationLayPatch({
      point: { azimuthOfLay: null },
      firingUnit: { azimuthOfLay: 6300 },
      selectedAol: null,
    }),
    { deflection: 4400, azimuthOfLay: 6300 },
  );
  assert.deepEqual(
    buildFiringPointActivationLayPatch({
      point: { azimuthOfLay: 120 },
      firingUnit: { azimuthOfLay: 6300 },
      selectedAol: 800,
    }),
    { deflection: 4400, azimuthOfLay: 800 },
  );
});
