import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEntityNodeDismissals,
  buildEntityRelationshipModel,
  findTargetAssociationForHistoryEvent,
  formatGrid,
  isEntityNodeNew,
  resolveEntityActiveId,
  resolveEntityAssociationPath,
  resolveEntitySelectionPath,
} from './entityRelationships.js';

test('formats Entity coordinates without a GRID prefix', () => {
  assert.equal(formatGrid(8391, 9615), '8391 9615');
  assert.equal(formatGrid(null, 9615), '—');
});

function baseScenario() {
  return {
    firingUnits: [
      { id: 'u1', unitName: 'ร้อย.ป.471', callSign: 'ALPHA', activeFiringPointId: 'fp1' },
      { id: 'u2', unitName: 'ร้อย.ป.472', callSign: 'BRAVO', activeFiringPointId: 'fp3' },
    ],
    firingPoints: [
      { id: 'fp1', firingUnitId: 'u1', name: 'FP A', easting: 8100, northing: 9200, altitude: 100 },
      { id: 'fp2', firingUnitId: 'u1', name: 'FP B', easting: 8200, northing: 9300, altitude: 120 },
      { id: 'fp3', firingUnitId: 'u2', name: 'FP C', easting: 8300, northing: 9400, altitude: 140 },
    ],
    observers: [{ id: 'ob1', name: 'Observer One', callSign: 'O1', easting: 8000, northing: 9000 }],
    positions: [],
  };
}

function issuedSetup(id, firingPointId, firingUnitId, overrides = {}) {
  return {
    id,
    firingPointId,
    firingUnitId,
    controls: {
      issuedFireOrder: {
        computationSnapshot: {
          controls: {
            firingPointId,
            selectedFiringUnitId: firingUnitId,
          },
        },
      },
    },
    ...overrides,
  };
}

function directionalRelationshipModel() {
  return buildEntityRelationshipModel(baseScenario(), [
    {
      id: 'm-path-1',
      targetNumber: 'AA1001',
      cff: { observer: { id: 'ob1', callSign: 'O1' }, warningOrder: 'ADJUST FIRE' },
      firingPointSetups: [
        issuedSetup('path-s1', 'fp1', 'u1'),
        issuedSetup('path-s2', 'fp3', 'u2'),
      ],
    },
    {
      id: 'm-path-2',
      targetNumber: 'AA1002',
      cff: { observer: { id: 'ob1', callSign: 'O1' }, warningOrder: 'FIRE FOR EFFECT' },
      firingPointSetups: [
        issuedSetup('path-s3', 'fp2', 'u1'),
      ],
    },
  ]);
}

test('builds Unit to FP relationships only from each Unit active firing point', () => {
  const model = buildEntityRelationshipModel(baseScenario(), []);
  const unitEdges = model.edges.filter((edge) => edge.type === 'UNIT_FP' && edge.from === 'unit:u1');
  assert.deepEqual(unitEdges.map((edge) => edge.to), ['fp:fp1']);
  assert.ok(model.edges.some((edge) => edge.type === 'UNIT_FP' && edge.from === 'unit:u2' && edge.to === 'fp:fp3'));
  assert.equal(model.edges.some((edge) => edge.type === 'UNIT_FP' && edge.from === 'unit:u1' && edge.to === 'fp:fp2'), false);
  assert.equal(model.counts.UNIT, 2);
  assert.equal(model.counts.FP, 3);
});

test('allows multiple Units to share one active FP regardless of its creator Unit', () => {
  const scenario = baseScenario();
  scenario.firingUnits[1].activeFiringPointId = 'fp1';
  const model = buildEntityRelationshipModel(scenario, []);
  const fpEdges = model.edges.filter((edge) => edge.type === 'UNIT_FP' && edge.to === 'fp:fp1');
  assert.deepEqual(fpEdges.map((edge) => edge.from).sort(), ['unit:u1', 'unit:u2']);
  const fpNode = model.nodes.find((node) => node.id === 'fp:fp1');
  assert.equal(fpNode.details.find((detail) => detail.label === 'ACTIVE COUNT').value, 2);
  assert.match(fpNode.details.find((detail) => detail.label === 'ACTIVE UNITS').value, /ร้อย\.ป\.471/);
  assert.match(fpNode.details.find((detail) => detail.label === 'ACTIVE UNITS').value, /ร้อย\.ป\.472/);
});

test('target path includes only the Unit named by its issued Fire Order at a shared FP', () => {
  const scenario = baseScenario();
  scenario.firingUnits[1].activeFiringPointId = 'fp1';
  scenario.firingUnits.push({ id: 'u3', unitName: 'ร้อย.ป.473', callSign: 'CHARLIE', activeFiringPointId: 'fp1' });
  const model = buildEntityRelationshipModel(scenario, [{
    id: 'm-shared-fp',
    targetNumber: 'AA1100',
    cff: { observer: { id: 'ob1' } },
    firingPointSetups: [issuedSetup('shared-s1', 'fp1', 'u1')],
  }]);

  const path = resolveEntitySelectionPath('tgt:m-shared-fp', model.nodes, model.edges, model.targetAssociations);
  assert.ok(path.nodeIds.has('unit:u1'));
  assert.equal(path.nodeIds.has('unit:u2'), false);
  assert.equal(path.nodeIds.has('unit:u3'), false);
  assert.ok(path.edgeIds.has('UNIT_FP:unit:u1->fp:fp1'));
  assert.equal(path.overlayEdges.length, 0);

  const observerPath = resolveEntitySelectionPath('observer:ob1', model.nodes, model.edges, model.targetAssociations);
  assert.ok(observerPath.nodeIds.has('unit:u1'));
  assert.equal(observerPath.nodeIds.has('unit:u2'), false);
  assert.equal(observerPath.nodeIds.has('unit:u3'), false);
  assert.ok(observerPath.edgeIds.has('UNIT_FP:unit:u1->fp:fp1'));
});

test('matches Target History by canonical Unit and FP ids and previews only that issued branch', () => {
  const model = directionalRelationshipModel();
  const targetId = 'tgt:m-path-1';
  const event = {
    eventType: 'TARGET_FIRE_ORDER_ISSUED',
    metadata: { unit: { id: 'u2', label: '472' }, fp: { id: 'fp3', label: 'FP C' } },
  };
  const association = findTargetAssociationForHistoryEvent(targetId, event, model.targetAssociations);
  assert.ok(association);
  assert.equal(association.firingUnitId, 'u2');
  assert.equal(association.firingPointId, 'fp3');

  const path = resolveEntityAssociationPath(targetId, association, model.nodes, model.edges);
  assert.ok(path.nodeIds.has('unit:u2'));
  assert.ok(path.nodeIds.has('fp:fp3'));
  assert.ok(path.nodeIds.has('observer:ob1'));
  assert.equal(path.nodeIds.has('unit:u1'), false);
  assert.equal(path.nodeIds.has('fp:fp1'), false);
  assert.ok(path.edgeIds.has('FP_TGT:fp:fp3->tgt:m-path-1'));
});

test('does not activate stale or non-issued Target History records', () => {
  const model = directionalRelationshipModel();
  assert.equal(findTargetAssociationForHistoryEvent('tgt:m-path-1', {
    eventType: 'TARGET_FIRE_ORDER_CANCELLED',
    metadata: { unit: { id: 'u1' }, fp: { id: 'fp1' } },
  }, model.targetAssociations), null);
  assert.equal(findTargetAssociationForHistoryEvent('tgt:m-path-1', {
    eventType: 'TARGET_FIRE_ORDER_ISSUED',
    metadata: { unit: { id: 'u1' }, fp: { id: 'fp-missing' } },
  }, model.targetAssociations), null);
});

test('target path exposes a departed Unit as a target-only historical overlay', () => {
  const scenario = baseScenario();
  scenario.firingUnits[0].activeFiringPointId = 'fp2';
  const model = buildEntityRelationshipModel(scenario, [{
    id: 'm-departed',
    targetNumber: 'AA1101',
    cff: { observer: { id: 'ob1' } },
    firingPointSetups: [issuedSetup('departed-s1', 'fp1', 'u1')],
  }]);

  const targetPath = resolveEntitySelectionPath('tgt:m-departed', model.nodes, model.edges, model.targetAssociations);
  assert.ok(targetPath.nodeIds.has('unit:u1'));
  assert.ok(targetPath.nodeIds.has('fp:fp1'));
  assert.equal(targetPath.nodeIds.has('fp:fp2'), false);
  assert.equal(targetPath.overlayEdges.length, 1);
  assert.equal(targetPath.overlayEdges[0].departed, true);
  assert.equal(targetPath.overlayEdges[0].from, 'unit:u1');
  assert.equal(targetPath.overlayEdges[0].to, 'fp:fp1');
  assert.match(targetPath.overlayEdges[0].label, /ออกจาก/);
  assert.equal(model.edges.some((edge) => edge.id === targetPath.overlayEdges[0].id), false);

  const unitPath = resolveEntitySelectionPath('unit:u1', model.nodes, model.edges, model.targetAssociations);
  assert.ok(unitPath.nodeIds.has('fp:fp2'));
  assert.equal(unitPath.nodeIds.has('fp:fp1'), false);
  assert.equal(unitPath.overlayEdges.length, 0);
});

test('setup without an issued Fire Order does not create a Target firing relationship', () => {
  const model = buildEntityRelationshipModel(baseScenario(), [{
    id: 'm-pending-setup',
    cffNumber: 22,
    cff: { observer: { id: 'ob1' } },
    firingPointSetups: [{ id: 'pending-s1', firingPointId: 'fp1', firingUnitId: 'u1' }],
  }]);
  const target = model.nodes.find((node) => node.id === 'tgt:m-pending-setup');
  assert.equal(target.unlinked, true);
  assert.equal(model.edges.some((edge) => edge.type === 'FP_TGT' && edge.to === target.id), false);
  assert.deepEqual(model.targetAssociations.get(target.id), undefined);
  const observerPath = resolveEntitySelectionPath('observer:ob1', model.nodes, model.edges, model.targetAssociations);
  assert.deepEqual([...observerPath.nodeIds].sort(), ['observer:ob1', target.id].sort());
  assert.equal(observerPath.overlayEdges.length, 0);
});

test('observer path deduplicates a departed Unit-to-FP overlay shared by multiple Targets', () => {
  const scenario = baseScenario();
  scenario.firingUnits[0].activeFiringPointId = 'fp2';
  const model = buildEntityRelationshipModel(scenario, [
    {
      id: 'm-departed-a',
      targetNumber: 'AA1110',
      cff: { observer: { id: 'ob1' } },
      firingPointSetups: [issuedSetup('departed-a-s1', 'fp1', 'u1')],
    },
    {
      id: 'm-departed-b',
      targetNumber: 'AA1111',
      cff: { observer: { id: 'ob1' } },
      firingPointSetups: [issuedSetup('departed-b-s1', 'fp1', 'u1')],
    },
  ]);

  const path = resolveEntitySelectionPath('observer:ob1', model.nodes, model.edges, model.targetAssociations);
  assert.ok(path.nodeIds.has('tgt:m-departed-a'));
  assert.ok(path.nodeIds.has('tgt:m-departed-b'));
  assert.ok(path.nodeIds.has('unit:u1'));
  assert.equal(path.overlayEdges.length, 1);
  assert.equal(path.overlayEdges[0].from, 'unit:u1');
  assert.equal(path.overlayEdges[0].to, 'fp:fp1');
  assert.equal([...path.edgeIds].filter((id) => id.startsWith('FP_TGT:')).length, 2);
});

test('issued snapshot Unit takes precedence over stale setup ownership', () => {
  const setup = issuedSetup('snapshot-s1', 'fp1', 'u1', { firingUnitId: 'u2' });
  const model = buildEntityRelationshipModel(baseScenario(), [{
    id: 'm-snapshot-unit',
    targetNumber: 'AA1102',
    cff: { observer: { id: 'ob1' } },
    firingPointSetups: [setup],
  }]);
  const path = resolveEntitySelectionPath('tgt:m-snapshot-unit', model.nodes, model.edges, model.targetAssociations);
  assert.ok(path.nodeIds.has('unit:u1'));
  assert.equal(path.nodeIds.has('unit:u2'), false);
});

test('setup Unit takes precedence over legacy CFF ownership when the issued snapshot has no Unit', () => {
  const model = buildEntityRelationshipModel(baseScenario(), [{
    id: 'm-setup-fallback',
    targetNumber: 'AA1104',
    cff: { observer: { id: 'ob1' }, firingUnit: { id: 'u2' } },
    firingPointSetups: [{
      id: 'setup-fallback-s1',
      firingPointId: 'fp1',
      firingUnitId: 'u1',
      controls: {
        issuedFireOrder: {
          computationSnapshot: { controls: { firingPointId: 'fp1' } },
        },
      },
    }],
  }]);
  const path = resolveEntitySelectionPath('tgt:m-setup-fallback', model.nodes, model.edges, model.targetAssociations);
  assert.ok(path.nodeIds.has('unit:u1'));
  assert.equal(path.nodeIds.has('unit:u2'), false);
});

test('legacy mission Fire Order still creates an exact Target path for its matching FP', () => {
  const model = buildEntityRelationshipModel(baseScenario(), [{
    id: 'm-legacy-order',
    targetNumber: 'AA1103',
    cff: { observer: { id: 'ob1' } },
    fireOrder: {
      computationSnapshot: {
        controls: { firingPointId: 'fp1', selectedFiringUnitId: 'u1' },
      },
    },
    firingPointSetups: [{ id: 'legacy-s1', firingPointId: 'fp1', firingUnitId: 'u2' }],
  }]);
  const path = resolveEntitySelectionPath('tgt:m-legacy-order', model.nodes, model.edges, model.targetAssociations);
  assert.ok(path.nodeIds.has('unit:u1'));
  assert.equal(path.nodeIds.has('unit:u2'), false);
  assert.ok(path.edgeIds.has('FP_TGT:fp:fp1->tgt:m-legacy-order'));
});

test('keeps inactive creator-owned FP standby and ignores setup ownership for Unit edges', () => {
  const scenario = baseScenario();
  const model = buildEntityRelationshipModel(scenario, [{
    id: 'm-setup-only',
    cff: {},
    firingPointSetups: [{ id: 's-setup-only', firingPointId: 'fp2', firingUnitId: 'u1' }],
  }]);
  assert.equal(model.edges.some((edge) => edge.type === 'UNIT_FP' && edge.from === 'unit:u1' && edge.to === 'fp:fp2'), false);
  const fpNode = model.nodes.find((node) => node.id === 'fp:fp2');
  assert.equal(fpNode.details.find((detail) => detail.label === 'STATE').value, 'STANDBY');
  assert.equal(fpNode.details.find((detail) => detail.label === 'ACTIVE COUNT').value, 0);
});

test('projects a missing active FP as the only orphan Unit-to-FP relationship', () => {
  const scenario = baseScenario();
  scenario.firingUnits[0].activeFiringPointId = 'missing-active-fp';
  const model = buildEntityRelationshipModel(scenario, []);
  assert.ok(model.nodes.some((node) => node.id === 'fp:orphan:missing-active-fp' && node.orphan));
  assert.ok(model.edges.some((edge) => edge.type === 'UNIT_FP' && edge.from === 'unit:u1' && edge.to === 'fp:orphan:missing-active-fp' && edge.orphan));
});

test('builds one composite Target/CFF node when linked to multiple firing points', () => {
  const missions = [{
    id: 'm1',
    cffNumber: 7,
    targetNumber: 'AA1007',
    status: 'FIRE_ORDER_ISSUED',
    cff: { observer: { id: 'ob1', callSign: 'O1' }, warningOrder: 'ADJUST FIRE', targetEasting: 8400, targetNorthing: 9500 },
    firingPointSetups: [
      issuedSetup('s1', 'fp1', 'u1'),
      issuedSetup('s2', 'fp3', 'u2'),
    ],
  }];
  const model = buildEntityRelationshipModel(baseScenario(), missions);
  assert.equal(model.nodes.some((node) => node.id === 'cff:m1'), false);
  assert.equal(model.nodes.filter((node) => node.id === 'tgt:m1').length, 1);
  assert.equal(model.edges.filter((edge) => edge.type === 'FP_TGT' && edge.to === 'tgt:m1').length, 2);
  assert.ok(model.edges.some((edge) => edge.type === 'OBSERVER_TGT' && edge.from === 'observer:ob1' && edge.to === 'tgt:m1'));
  const composite = model.nodes.find((node) => node.id === 'tgt:m1');
  assert.equal(composite.unlinked, false);
  assert.equal(composite.subtitle, 'CFF #7 · ADJUST FIRE');
});

test('links Observer directly to composite Target/CFF while leaving it unlinked without an FP setup', () => {
  const missions = [{ id: 'm2', cffNumber: 8, cff: { observer: { id: 'ob1' }, targetEasting: 8500, targetNorthing: 9600 }, firingPointSetups: [] }];
  const model = buildEntityRelationshipModel(baseScenario(), missions);
  assert.equal(model.nodes.find((node) => node.id === 'tgt:m2').unlinked, true);
  assert.ok(model.edges.some((edge) => edge.type === 'OBSERVER_TGT' && edge.from === 'observer:ob1' && edge.to === 'tgt:m2'));
});

test('adds manual targets as independent manual unlinked nodes', () => {
  const scenario = baseScenario();
  scenario.positions = [{ id: 'p1', type: 'TARGET', targetNumber: 'AB2001', easting: 8001, northing: 9001, altitude: 50 }];
  const model = buildEntityRelationshipModel(scenario, []);
  const node = model.nodes.find((item) => item.id === 'tgt:position:p1');
  assert.equal(node.manual, true);
  assert.equal(node.unlinked, true);
  assert.equal(model.edges.some((edge) => edge.from === node.id || edge.to === node.id), false);
});

test('projects missing setup references as orphan nodes without throwing', () => {
  const missions = [{
    id: 'm3',
    cffNumber: 9,
    cff: { targetEasting: 8600, targetNorthing: 9700 },
    firingPointSetups: [issuedSetup('s3', 'missing-fp', 'missing-unit')],
  }];
  const model = buildEntityRelationshipModel(baseScenario(), missions);
  assert.ok(model.nodes.some((node) => node.id === 'fp:orphan:missing-fp' && node.orphan));
  assert.equal(model.nodes.some((node) => node.id === 'unit:orphan:missing-unit'), false);
  assert.ok(model.nodes.some((node) => node.id === 'tgt:m3' && node.orphan));
  assert.equal(model.counts.ORPHAN, 2);
  assert.ok(model.orphanIds.includes('setup:s3'));
  assert.ok(model.edges.some((edge) => edge.from === 'fp:orphan:missing-fp' && edge.to === 'tgt:m3'));
  const orphanPath = resolveEntitySelectionPath('tgt:m3', model.nodes, model.edges, model.targetAssociations);
  assert.ok(orphanPath.nodeIds.has('fp:orphan:missing-fp'));
  assert.equal(orphanPath.nodeIds.has('unit:orphan:missing-unit'), false);
});

test('projects a missing observer as an orphan source for the composite Target/CFF', () => {
  const missions = [{
    id: 'm4',
    cffNumber: 10,
    cff: { observer: { id: 'missing-observer' }, targetEasting: 8700, targetNorthing: 9800 },
    firingPointSetups: [issuedSetup('s4', 'fp1', 'u1')],
  }];
  const model = buildEntityRelationshipModel(baseScenario(), missions);
  assert.ok(model.nodes.some((node) => node.id === 'observer:orphan:missing-observer' && node.orphan));
  assert.ok(model.nodes.some((node) => node.id === 'tgt:m4' && node.orphan));
  assert.ok(model.edges.some((edge) => edge.from === 'observer:orphan:missing-observer' && edge.to === 'tgt:m4'));
  assert.equal(model.counts.ORPHAN, 2);
});

test('dismisses only the selected orphan node and its incident relationships', () => {
  const model = buildEntityRelationshipModel(baseScenario(), [{
    id: 'm-dismiss',
    cffNumber: 11,
    cff: { observer: { id: 'ob1' } },
    firingPointSetups: [issuedSetup('s-dismiss', 'missing-fp', 'missing-unit')],
  }]);
  const dismissed = applyEntityNodeDismissals(model, ['fp:orphan:missing-fp']);
  assert.equal(dismissed.nodes.some((node) => node.id === 'fp:orphan:missing-fp'), false);
  assert.ok(dismissed.nodes.some((node) => node.id === 'tgt:m-dismiss' && node.orphan));
  assert.equal(dismissed.edges.some((edge) => edge.from === 'fp:orphan:missing-fp' || edge.to === 'fp:orphan:missing-fp'), false);
  assert.equal(dismissed.counts.ORPHAN, 1);
});

test('dismissal never hides a healthy node and expires when an orphan is repaired', () => {
  const healthy = buildEntityRelationshipModel(baseScenario(), []);
  const ignoredHealthyDismissal = applyEntityNodeDismissals(healthy, ['fp:fp1']);
  assert.ok(ignoredHealthyDismissal.nodes.some((node) => node.id === 'fp:fp1'));

  const brokenScenario = baseScenario();
  brokenScenario.firingUnits[0].activeFiringPointId = 'missing-active-fp';
  const broken = buildEntityRelationshipModel(brokenScenario, []);
  const hidden = applyEntityNodeDismissals(broken, ['fp:orphan:missing-active-fp']);
  assert.equal(hidden.nodes.some((node) => node.id === 'fp:orphan:missing-active-fp'), false);

  const repairedScenario = baseScenario();
  repairedScenario.firingPoints.push({
    id: 'missing-active-fp', firingUnitId: 'u1', name: 'Repaired FP', easting: 1, northing: 2, altitude: 3,
  });
  repairedScenario.firingUnits[0].activeFiringPointId = 'missing-active-fp';
  const repaired = applyEntityNodeDismissals(
    buildEntityRelationshipModel(repairedScenario, []),
    ['fp:orphan:missing-active-fp'],
  );
  assert.ok(repaired.nodes.some((node) => node.id === 'fp:missing-active-fp' && !node.orphan));

  const mission = {
    id: 'm-repair',
    cffNumber: 12,
    cff: { observer: { id: 'repair-observer' } },
    firingPointSetups: [issuedSetup('s-repair', 'fp1', 'u1')],
  };
  const brokenTarget = applyEntityNodeDismissals(
    buildEntityRelationshipModel(baseScenario(), [mission]),
    ['tgt:m-repair'],
  );
  assert.equal(brokenTarget.nodes.some((node) => node.id === 'tgt:m-repair'), false);

  const repairedTargetScenario = baseScenario();
  repairedTargetScenario.observers.push({ id: 'repair-observer', callSign: 'R1' });
  const repairedTarget = applyEntityNodeDismissals(
    buildEntityRelationshipModel(repairedTargetScenario, [mission]),
    ['tgt:m-repair'],
  );
  assert.ok(repairedTarget.nodes.some((node) => node.id === 'tgt:m-repair' && !node.orphan));
});

test('marks nodes new for exactly five minutes from server createdAt', () => {
  const createdAt = '2026-11-14T08:00:00.000Z';
  const node = { createdAt };
  assert.equal(isEntityNodeNew(node, Date.parse('2026-11-14T08:04:59.999Z')), true);
  assert.equal(isEntityNodeNew(node, Date.parse('2026-11-14T08:05:00.000Z')), false);
  assert.equal(isEntityNodeNew({ createdAt: null }, Date.parse(createdAt)), false);
});

test('projects server timestamps onto canonical and manual target nodes', () => {
  const scenario = baseScenario();
  scenario.firingUnits[0].createdAt = '2026-11-14T08:00:00.000Z';
  scenario.positions = [{ id: 'p-new', type: 'TARGET', label: 'NEW TGT', easting: 1, northing: 2, altitude: 3, createdAt: '2026-11-14T08:01:00.000Z' }];
  const model = buildEntityRelationshipModel(scenario, []);
  assert.equal(model.nodes.find((node) => node.id === 'unit:u1').createdAt, scenario.firingUnits[0].createdAt);
  assert.equal(model.nodes.find((node) => node.id === 'tgt:position:p-new').createdAt, scenario.positions[0].createdAt);
});

test('source selection spans to the opposite end without expanding into sibling source branches', () => {
  const model = directionalRelationshipModel();
  const unitPath = resolveEntitySelectionPath('unit:u1', model.nodes, model.edges, model.targetAssociations);
  assert.deepEqual(
    [...unitPath.nodeIds].sort(),
    ['fp:fp1', 'observer:ob1', 'tgt:m-path-1', 'unit:u1'].sort(),
  );
  assert.equal(unitPath.nodeIds.has('unit:u2'), false);
  assert.equal(unitPath.nodeIds.has('fp:fp3'), false);

  const observerPath = resolveEntitySelectionPath('observer:ob1', model.nodes, model.edges, model.targetAssociations);
  assert.deepEqual(
    [...observerPath.nodeIds].sort(),
    ['fp:fp1', 'fp:fp2', 'fp:fp3', 'observer:ob1', 'tgt:m-path-1', 'tgt:m-path-2', 'unit:u1', 'unit:u2'].sort(),
  );
  assert.ok([...observerPath.edgeIds].some((id) => id.startsWith('OBSERVER_TGT:')));
  assert.equal(observerPath.overlayEdges.length, 1);
  assert.equal(observerPath.overlayEdges[0].from, 'unit:u1');
  assert.equal(observerPath.overlayEdges[0].to, 'fp:fp2');
});

test('firing point selection highlights its complete end-to-end branch', () => {
  const model = directionalRelationshipModel();
  const firingPointPath = resolveEntitySelectionPath('fp:fp1', model.nodes, model.edges, model.targetAssociations);
  assert.deepEqual([...firingPointPath.nodeIds].sort(), ['fp:fp1', 'observer:ob1', 'tgt:m-path-1', 'unit:u1'].sort());
});

test('target selection reverses only through sources related to that target', () => {
  const model = directionalRelationshipModel();
  const targetPath = resolveEntitySelectionPath('tgt:m-path-1', model.nodes, model.edges, model.targetAssociations);
  assert.deepEqual(
    [...targetPath.nodeIds].sort(),
    ['fp:fp1', 'fp:fp3', 'observer:ob1', 'tgt:m-path-1', 'unit:u1', 'unit:u2'].sort(),
  );
  assert.equal(targetPath.nodeIds.has('fp:fp2'), false);
  assert.equal(targetPath.nodeIds.has('tgt:m-path-2'), false);
  assert.ok([...targetPath.edgeIds].every((id) => !id.includes('m-path-2')));
});

test('manual target selection remains isolated', () => {
  const scenario = baseScenario();
  scenario.positions = [{ id: 'manual-only', type: 'TARGET', label: 'MANUAL', easting: 1, northing: 2, altitude: 3 }];
  const model = buildEntityRelationshipModel(scenario, []);
  const path = resolveEntitySelectionPath('tgt:position:manual-only', model.nodes, model.edges, model.targetAssociations);
  assert.deepEqual([...path.nodeIds], ['tgt:position:manual-only']);
  assert.equal(path.edgeIds.size, 0);
});

test('persistent selection suppresses other node hover and keyboard focus previews', () => {
  assert.equal(resolveEntityActiveId('unit:u1', 'fp:fp2', 'observer:ob1'), 'unit:u1');
  assert.equal(resolveEntityActiveId('unit:u1', '', 'observer:ob1'), 'unit:u1');
  assert.equal(resolveEntityActiveId('unit:u1', '', ''), 'unit:u1');
  assert.equal(resolveEntityActiveId('unit:u1', 'fp:fp2', 'observer:ob1', true), 'unit:u1');
  assert.equal(resolveEntityActiveId('', 'fp:fp2', 'observer:ob1'), 'fp:fp2');
  assert.equal(resolveEntityActiveId('', '', 'observer:ob1'), 'observer:ob1');
  assert.equal(resolveEntityActiveId('', '', ''), '');
});
