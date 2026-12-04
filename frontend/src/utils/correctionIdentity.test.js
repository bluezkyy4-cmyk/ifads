import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterRegistrationCorrectionsForUnit,
  getCorrectionDisplayName,
  resolveRegistrationCorrectionFiringUnitId,
} from './correctionIdentity.js';

test('transferred correction displays destination GFT identity instead of stale source identity', () => {
  const correction = {
    id: 'transfer-1',
    firingUnitId: 'unit-473',
    transferredFromCorrectionId: 'source-472',
    data: {
      registration: { gftLabel: 'ร้อย.ป.473 CHG 6 RG 4600 EL 330' },
      correctionIdentity: {
        displayName: 'ร้อย.ป.472 CHG 6 RG 4600 EL 273',
        formation: { firingUnitId: 'unit-472' },
      },
    },
  };

  assert.equal(getCorrectionDisplayName(correction), 'ร้อย.ป.473 CHG 6 RG 4600 EL 330');
});

test('resolves correction owner from canonical column and legacy embedded contexts', () => {
  assert.equal(resolveRegistrationCorrectionFiringUnitId({ firingUnitId: 473 }), '473');
  assert.equal(resolveRegistrationCorrectionFiringUnitId({ data: { firingConditions: { firingUnitId: 'legacy-fc' } } }), 'legacy-fc');
  assert.equal(resolveRegistrationCorrectionFiringUnitId({ data: { correctionIdentity: { formation: { firingUnitId: 'legacy-id' } } } }), 'legacy-id');
  assert.equal(resolveRegistrationCorrectionFiringUnitId({ data: { snapshot: { firingConditions: { firingUnitId: 'legacy-snapshot' } } } }), 'legacy-snapshot');
  assert.equal(resolveRegistrationCorrectionFiringUnitId({ data: { registration: { gftLabel: 'ร้อย.ป.473' } } }), null);
});

test('filters precision corrections by active unit and firing-table context', () => {
  const corrections = [
    { id: 'native-473', firingUnitId: 'unit-473', weaponType: '105mm', charge: 'CHG 6', curve: '0' },
    { id: 'embedded-473', data: { firingConditions: { firingUnitId: 'unit-473' } }, weaponType: '105mm', charge: 'CHG 6', curve: 0 },
    { id: 'source-472', firingUnitId: 'unit-472', weaponType: '105mm', charge: 'CHG 6', curve: '0' },
    { id: 'wrong-charge', firingUnitId: 'unit-473', weaponType: '105mm', charge: 'CHG 7', curve: '0' },
    { id: 'ownerless', data: { registration: { gftLabel: 'ร้อย.ป.473' } }, weaponType: '105mm', charge: 'CHG 6', curve: '0' },
  ];

  assert.deepEqual(
    filterRegistrationCorrectionsForUnit(corrections, 'unit-473', {
      weaponType: '105mm',
      charge: 'CHG 6',
      curve: '0',
    }).map((item) => item.id),
    ['native-473', 'embedded-473']
  );
});
