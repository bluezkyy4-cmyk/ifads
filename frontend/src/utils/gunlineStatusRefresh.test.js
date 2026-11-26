import test from 'node:test';
import assert from 'node:assert/strict';
import { gunlineStatusEventMatchesContext } from './gunlineStatusRefresh.js';

const context = { scenarioId: 's1', missionId: 'm1', firingUnitId: 'u1', firingPointId: 'fp1' };

test('gunline events refresh only the matching Dual pair', () => {
  assert.equal(gunlineStatusEventMatchesContext({ scenarioId: 's1', missionId: 'm1', firingUnitId: 'u1' }, context), true);
  assert.equal(gunlineStatusEventMatchesContext({ scenarioId: 's1', missionId: 'm1', firingUnitId: 'u2' }, context), false);
  assert.equal(gunlineStatusEventMatchesContext({ missionId: 'm2', commands: [] }, context), false);
});

test('gunline event scope can be inferred from its command rows', () => {
  assert.equal(gunlineStatusEventMatchesContext({ commands: [{ missionId: 'm1', firingUnitId: 'u1', firingPointId: 'fp1' }] }, context), true);
  assert.equal(gunlineStatusEventMatchesContext({ commands: [{ missionId: 'm1', firingUnitId: 'u2', firingPointId: 'fp1' }] }, context), false);
});

