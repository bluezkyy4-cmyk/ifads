import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowedDisplayModes,
  canManageFdcHierarchy,
  canMatchFdcStation,
  canUseDual,
  isFdcOperator,
  normalizeDisplayModeForRole,
} from './roleCapabilities.js';

test('Computer is an FDC operator but cannot enter DUAL or mutate hierarchy', () => {
  assert.equal(isFdcOperator('COMPUTER'), true);
  assert.equal(canUseDual('COMPUTER'), false);
  assert.equal(canMatchFdcStation('COMPUTER'), false);
  assert.equal(canManageFdcHierarchy('COMPUTER'), false);
  assert.deepEqual(allowedDisplayModes('COMPUTER'), ['hub', 'classic']);
  assert.equal(normalizeDisplayModeForRole('dual', 'COMPUTER'), 'hub');
});

test('FDO and Admin retain DUAL access while only FDO is an operator role', () => {
  assert.equal(canUseDual('FDO'), true);
  assert.equal(canUseDual('ADMIN'), true);
  assert.equal(isFdcOperator('ADMIN'), false);
});
