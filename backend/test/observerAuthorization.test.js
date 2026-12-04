const test = require('node:test');
const assert = require('node:assert/strict');
const { createObserverFixture } = require('./helpers/observerFixture');

test('Observer HTTP authorization across actual routes', async (t) => {
  const fixture = createObserverFixture();
  const origin = await fixture.start();
  t.after(() => fixture.close());
  async function request(user, path, method = 'GET', body) {
    const response = await fetch(`${origin}/api${path}`, { method,
      headers: { Authorization: `Bearer ${fixture.token(user)}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }

  await t.test('list, scenario snapshot, counts and reference lists contain only permitted data', async () => {
    for (const user of ['a', 'a2']) {
      const list = await request(user, '/missions/scenario/s1');
      assert.equal(list.status, 200);
      assert.deepEqual(list.body.map((m) => m.id), ['m-a', 'm-legacy']);
      const snapshot = await request(user, '/scenarios/s1');
      assert.deepEqual(snapshot.body.missions.map((m) => m.id), ['m-a', 'm-legacy']);
      assert.equal(snapshot.body._count.missions, 2);
      assert.deepEqual(snapshot.body.observers.map((o) => o.id), ['o1', 'o2']);
      assert.ok(snapshot.body.chartMissions.some((mission) => mission.id === 'm-b'));
      assert.equal(snapshot.body.chartMissions.find((mission) => mission.id === 'm-b').fireOrder, undefined);
      assert.equal(JSON.stringify(snapshot.body).includes('REPORT-ONLY'), false);
      assert.equal((await request(user, '/scenarios')).body[0]._count.missions, 2);
      assert.deepEqual((await request(user, '/scenarios/s1/observers')).body.map((o) => o.id), ['o1']);
    }
    assert.deepEqual((await request('b', '/missions/scenario/s1')).body.map((m) => m.id), ['m-b']);
    assert.equal((await request('a', '/missions/m-a')).body.computedData, undefined);
    assert.equal((await request('a', '/missions/scenario/s2')).status, 403);
    assert.equal((await request('inactive', '/missions/scenario/s1')).status, 404);
    assert.equal((await request('unmapped', '/missions/scenario/s1')).status, 404);
  });

  await t.test('foreign and missing IDs cannot be read or mutated; denied requests cause no writes or events', async () => {
    const writeCount = fixture.writes.length;
    const eventCount = fixture.events.length;
    for (const id of ['m-b', 'm-conflict', 'm-unowned', 'missing']) {
      for (const [path, method, body] of [
        [`/missions/${id}`, 'GET'], [`/missions/${id}/cff`, 'PUT', { cff: { observerId: 'o1' } }],
        [`/missions/${id}/rounds`, 'POST', { corrections: {} }],
        [`/missions/${id}/status`, 'PUT', { status: 'END_OF_MISSION' }],
      ]) assert.equal((await request('a', path, method, body)).status, 404, `${method} ${path}`);
    }
    assert.equal((await request('a', '/missions/rounds/r-b', 'PUT', { corrections: {} })).status, 404);
    assert.equal((await request('a', '/missions/rounds/r-b', 'DELETE')).status, 403);
    assert.equal(fixture.writes.length, writeCount);
    assert.equal(fixture.events.length, eventCount);
  });

  await t.test('reports, aggregate endpoints and computed routes are denied', async () => {
    for (const path of ['/missions/m-a/firing-sheets', '/missions/m-a/m17-adjust-firing', '/missions/m-a/tpq36-adjust-firing',
      '/missions/m-a/special-corrections', '/scenarios/s1/met-records', '/scenarios/s1/registration-corrections',
      '/scenarios/s1/mission-firing-point-setups', '/scenarios/s1/safety-block-executions',
      '/gunline/status?scenarioId=s1&firingUnitId=u1', '/firing-tables']) {
      assert.equal((await request('a', path)).status, 403, path);
    }
    assert.equal((await request('a', '/compute/chart-data', 'POST', {})).status, 403);
  });

  await t.test('OWN create and edit work while record deletion remains staff-only', async () => {
    assert.equal((await request('a', '/missions/cff', 'POST', { scenarioId: 's1', cff: { observerId: 'o2' } })).status, 403);
    assert.equal((await request('a', '/missions/cff', 'POST', { scenarioId: 's1', cff: { observerId: 'o1', observer: { id: 'o2' } } })).status, 403);
    const created = await request('a', '/missions/cff', 'POST', { scenarioId: 's1', cff: {} });
    assert.equal(created.status, 201);
    assert.equal(created.body.cff.observerId, 'o1');
    const gridCreated = await request('a', '/missions/cff', 'POST', {
      scenarioId: 's1',
      cff: {
        observerId: 'o1',
        locMethod: 'grid',
        gridEasting: '1000',
        gridNorthing: '3000',
        firingUnitId: 'legacy-unit',
        firingUnit: { id: 'legacy-unit' },
      },
    });
    assert.equal(gridCreated.status, 201);
    assert.equal(gridCreated.body.cff.observerTargetDirection, 0);
    assert.equal(gridCreated.body.cff.firingUnit, undefined);
    assert.equal(gridCreated.body.cff.firingUnitId, undefined);
    const edited = await request('a2', '/missions/m-a/cff', 'PUT', { cff: { observerId: 'o1', warningOrder: 'ADJUST FIRE' } });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.fireOrder, undefined);
    const fireEvent = fixture.fireEvents.get('fire-a-2');
    fixture.fireEvents.set('fire-a-1', { ...fireEvent, id: 'fire-a-1', shotNumber: 1 });
    const alertWritesBeforeObservation = fixture.writes.filter((item) => item === 'observer-alert:create').length;
    const savedObservation = await request('a', '/missions/m-a/observer-records/2', 'PUT', {
      observation: {
        corrections: {
          recordKind: 'observation',
          observedShotNumber: 1,
          observedDeflectionSide: 'ขวา',
          observedDeflection: 7,
        },
        ammo: { count: 0, shell: 'รบ.', fuze: 'Q' },
      },
    });
    assert.equal(savedObservation.status, 200);
    assert.equal(
      fixture.writes.filter((item) => item === 'observer-alert:create').length,
      alertWritesBeforeObservation,
      'observation-only results must not create an FDO alert',
    );
    const observationBeforeCorrection = [...fixture.rounds.values()].find((round) => (
      round.corrections?.recordKind === 'observation' && round.corrections?.observedShotNumber === 1
    ));
    const amendedRecord = await request('a', '/missions/m-a/observer-records/2', 'PUT', {
      correction: {
        corrections: {
          recordKind: 'correction',
          fireType: 'ยิงซ้ำ',
          correctionDeflection: 'ซ้าย 10',
          correctionRangeSide: 'เพิ่ม',
          correctionRange: 25,
          correctionBurst: 'สูงขึ้น 5',
          correctionBurstDirection: 'สูงขึ้น',
        },
        ammo: { count: 2, shell: 'ควัน', fuze: 'TIME' },
      },
    });
    assert.equal(amendedRecord.status, 200);
    assert.equal(
      fixture.writes.filter((item) => item === 'observer-alert:create').length,
      alertWritesBeforeObservation + 1,
      'a correction still creates one destination-FDC alert',
    );
    assert.equal(amendedRecord.body.amendedAfterFire, true);
    assert.equal(amendedRecord.body.worksheetSyncRequired, true);
    assert.equal(fixture.rounds.get('r-a').corrections.fireType, 'ยิงซ้ำ');
    assert.equal(fixture.rounds.get('r-a').corrections.roundLabel, '2 - 3');
    assert.deepEqual(fixture.rounds.get('r-a').corrections.shotSpan, { start: 2, end: 3, count: 2 });
    assert.equal(fixture.rounds.get('r-a').ammo.count, 2);
    assert.equal(fixture.rounds.get('r-a').ammo.shell, 'ควัน');
    assert.equal(fixture.rounds.get('r-a').ammo.fuze, 'TIME');
    const observationAfterCorrection = fixture.rounds.get(observationBeforeCorrection.id);
    assert.equal(observationAfterCorrection.corrections.observedDeflectionSide, 'ขวา');
    assert.equal(observationAfterCorrection.corrections.observedDeflection, 7);
    assert.equal(fixture.rounds.get('r-a').corrections.postFireAmendment.previous.ammo.count, 1);
    Object.assign(fixture.rounds.get('r-a'), {
      corrections: { fireType: 'ปรับการยิง' },
      ammo: { count: 1, shell: 'รบ.', fuze: 'Q' },
    });
    fixture.fireEvents.delete('fire-a-1');
    fixture.fireEvents.delete('fire-a-2');
    const waiting = await request('a', '/missions/m-a/rounds', 'POST', { corrections: {}, ammo: {} });
    assert.equal(waiting.status, 409);
    assert.equal(waiting.body.code, 'WAITING_FOR_FIRE');
    const updated = await request('a', '/missions/rounds/r-a', 'PUT', { corrections: {}, computed: { injected: true } });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.computed, undefined);
    assert.deepEqual(fixture.rounds.get('r-a').computed, { confidential: 'REPORT-ONLY' });
    fixture.fireEvents.set('fire-a-2', fireEvent);
    const observed = await request('a', '/missions/m-a/rounds', 'POST', {
      corrections: { recordKind: 'observation', observedShotNumber: 2, roundLabel: '2' },
      ammo: { count: 0, roundLabel: '2' },
    });
    assert.equal(observed.status, 201);
    const added = await request('a', '/missions/m-a/rounds', 'POST', {
      corrections: { recordKind: 'correction' },
      ammo: { count: 1 },
      computed: { injected: true },
    });
    assert.equal(added.status, 201);
    assert.equal(added.body.computed, undefined);
    assert.equal((await request('a', `/missions/rounds/${added.body.id}`, 'DELETE')).status, 403);
    assert.equal((await request('a', '/missions/m-a/status', 'PUT', { status: 'OTHER' })).status, 403);
    fixture.fireEvents.set('fire-a-3', { ...fireEvent, id: 'fire-a-3', shotNumber: 3 });
    const observedLastShot = await request('a', '/missions/m-a/observer-records/4', 'PUT', {
      observation: {
        corrections: { recordKind: 'observation', observedShotNumber: 3, observedDeflection: 0 },
        ammo: { count: 0, shell: 'รบ.', fuze: 'Q' },
      },
    });
    assert.equal(observedLastShot.status, 200);
    const ended = await request('a', '/missions/m-a/status', 'PUT', { status: 'END_OF_MISSION' });
    assert.equal(ended.status, 200);
    assert.equal(ended.body.status, 'END_OF_MISSION');
    assert.equal(ended.body.computedData, undefined);
    assert.equal((await request(
      'a',
      '/missions/m-a/end-of-mission?firingPointId=fp-a&firingUnitId=fu-a',
      'DELETE',
    )).status, 403);
  });

  await t.test('staff visibility remains complete; live remapping and session revocation take effect', async () => {
    const staff = await request('staff', '/missions/scenario/s1');
    assert.equal(staff.status, 200);
    assert.ok(staff.body.some((m) => m.id === 'm-b' && m.fireOrder));
    fixture.mappings.get('a').observerId = 'o2';
    assert.equal((await request('a', '/missions/m-a')).status, 404);
    assert.equal((await request('a', '/missions/m-b')).status, 200);
    fixture.mappings.get('a').active = false;
    assert.equal((await request('a', '/missions/m-b')).status, 404);
    fixture.revoked.add('a2');
    assert.equal((await request('a2', '/missions/m-a')).status, 401);
  });
});

test('Observer can end a suppression mission after its FIRE is confirmed', async (t) => {
  delete require.cache[require.resolve('../src/routes/missions')];
  const fixture = createObserverFixture();
  const origin = await fixture.start();
  t.after(() => fixture.close());
  const mission = fixture.missions.get('m-a');
  mission.status = 'FIRE_ORDER_ISSUED';
  mission.cff = { ...mission.cff, warningOrder: 'SUPPRESSION' };
  mission.fireOrder = { ...mission.fireOrder, methodOfFireEffect: '1' };
  mission.firingPointSetups[0].controls.issuedFireOrder = structuredClone(mission.fireOrder);
  fixture.rounds.delete('r-a');
  const fireTemplate = fixture.fireEvents.get('fire-a-2');
  fixture.fireEvents.delete('fire-a-2');
  fixture.fireEvents.set('fire-a-1', { ...fireTemplate, id: 'fire-a-1', shotNumber: 1 });

  const response = await fetch(`${origin}/api/missions/m-a/status`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${fixture.token('a')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      status: 'END_OF_MISSION',
      firingUnitId: 'u1',
      firingPointId: 'fp1',
    }),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.status, 'END_OF_MISSION');
  assert.equal(fixture.missions.get('m-a').status, 'END_OF_MISSION');
  assert.equal(
    [...fixture.rounds.values()].some((round) => round.corrections?.fireType === 'จบภารกิจ'),
    true,
  );
});

test('Observer Fire For Effect records every fired shot before repeat fire and rejects adjustment actions', async (t) => {
  delete require.cache[require.resolve('../src/routes/missions')];
  const fixture = createObserverFixture();
  const origin = await fixture.start();
  t.after(() => fixture.close());
  const mission = fixture.missions.get('m-a');
  mission.cff = { ...mission.cff, warningOrder: 'FIRE FOR EFFECT', fuze: 'Q' };
  mission.fireOrder = { ...mission.fireOrder, methodOfFireEffect: '2', fuzeEffect: 'Q' };
  mission.firingPointSetups[0].controls.issuedFireOrder = structuredClone(mission.fireOrder);
  fixture.rounds.delete('r-a');
  const fireTemplate = fixture.fireEvents.get('fire-a-2');
  fixture.fireEvents.set('fire-a-1', { ...fireTemplate, id: 'fire-a-1', shotNumber: 1 });
  fixture.fireEvents.set('fire-a-2', { ...fireTemplate, id: 'fire-a-2', shotNumber: 2 });

  async function put(path, body) {
    const response = await fetch(`${origin}/api${path}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${fixture.token('a')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  for (const shotNumber of [1, 2]) {
    const observed = await put(`/missions/m-a/observer-records/${shotNumber + 1}`, {
      observation: {
        corrections: { recordKind: 'observation', observedShotNumber: shotNumber, observedDeflection: 0 },
        ammo: { count: 0, shell: 'รบ.', fuze: 'Q' },
      },
    });
    assert.equal(observed.status, 200);
  }

  const forbidden = await put('/missions/m-a/observer-records/3', {
    correction: {
      corrections: { recordKind: 'correction', fireType: 'ปรับการยิง', correctionRange: 25 },
      ammo: { count: 1, shell: 'รบ.', fuze: 'Q' },
    },
  });
  assert.equal(forbidden.status, 409);
  assert.equal(forbidden.body.code, 'FFE_ACTION_NOT_ALLOWED');

  const legacyWriteResponse = await fetch(`${origin}/api/missions/m-a/rounds`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${fixture.token('a')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      corrections: { recordKind: 'correction', fireType: 'ยิงซ้ำ' },
      ammo: { count: 1, shell: 'รบ.', fuze: 'Q' },
    }),
  });
  assert.equal(legacyWriteResponse.status, 409);
  assert.equal((await legacyWriteResponse.json()).code, 'FFE_SEQUENTIAL_RECORD_REQUIRED');

  const repeated = await put('/missions/m-a/observer-records/3', {
    correction: {
      corrections: { recordKind: 'correction', fireType: 'ยิงซ้ำ' },
      ammo: { count: 2, shell: 'รบ.', fuze: 'Q' },
    },
  });
  assert.equal(repeated.status, 200, JSON.stringify(repeated.body));
  assert.equal(repeated.body.correctionRound.corrections.roundLabel, '3 - 4');
  assert.deepEqual(repeated.body.correctionRound.corrections.shotSpan, { start: 3, end: 4, count: 2 });
});

test('Observer record evidence can finish the mission atomically with one EOM record', async (t) => {
  delete require.cache[require.resolve('../src/routes/missions')];
  const fixture = createObserverFixture();
  const origin = await fixture.start();
  t.after(() => fixture.close());
  const existingFire = fixture.fireEvents.get('fire-a-2');
  fixture.fireEvents.set('fire-a-1', { ...existingFire, id: 'fire-a-1', shotNumber: 1 });
  fixture.fireEvents.delete('fire-a-2');
  fixture.rounds.delete('r-a');
  fixture.missions.get('m-a').cff = { ...fixture.missions.get('m-a').cff, fuze: 'Q' };

  const payload = {
    correction: {
      corrections: {
        recordKind: 'correction',
        fireType: 'บันทึกหลักฐานกะกำหนด',
        correctionDeflection: 'ซ้าย 10',
        correctionRangeSide: 'เพิ่ม',
        correctionRange: 25,
        correctionBurst: 'สูงขึ้น 5',
        correctionBurstDirection: 'สูงขึ้น',
      },
      ammo: { count: 1, shell: 'รบ.', fuze: 'TIME' },
    },
    endOfMission: true,
  };
  const savedObservation = await fetch(`${origin}/api/missions/m-a/observer-records/2`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${fixture.token('a')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      observation: {
        corrections: {
          recordKind: 'observation',
          observedShotNumber: 1,
          observedDeflectionSide: 'ขวา',
          observedDeflection: 6,
          observedRangeSide: 'หน้า',
          observedRange: 20,
        },
        ammo: { count: 0, shell: 'รบ.', fuze: 'TIME' },
      },
    }),
  });
  assert.equal(savedObservation.status, 200);
  const requestEndOfMission = () => fetch(`${origin}/api/missions/m-a/observer-records/2`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${fixture.token('a')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const response = await requestEndOfMission();
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.status, 'END_OF_MISSION');
  assert.equal(body.eomRound.corrections.fireType, 'จบภารกิจ');
  assert.equal(body.eomRound.ammo.count, 0);
  assert.equal(body.eomRound.corrections.evidenceFireType, 'บันทึกหลักฐานกะกำหนด จภ.');
  assert.equal(body.eomRound.corrections.correctionDeflection, 'ซ้าย 10');
  assert.equal(body.eomRound.corrections.correctionRangeSide, 'เพิ่ม');
  assert.equal(body.eomRound.corrections.correctionRange, 25);
  assert.equal(body.eomRound.corrections.correctionBurst, 'สูงขึ้น 5');
  assert.equal(body.eomRound.ammo.shell, 'รบ.');
  assert.equal(body.eomRound.ammo.fuze, 'TIME');
  assert.deepEqual(body.eomRound.corrections.recordEvidenceResult, {
    fireType: 'บันทึกหลักฐานกะกำหนด',
    sourceShotNumber: 2,
    observedShotNumber: 1,
    observedDeflection: 6,
    observedDeflectionSide: 'ขวา',
    observedRange: 20,
    observedRangeSide: 'หน้า',
    observedBurst: null,
    observedBurstDirection: null,
    correctionDeflection: 'ซ้าย 10',
    correctionRangeSide: 'เพิ่ม',
    correctionRange: 25,
    correctionBurst: 'สูงขึ้น 5',
    correctionBurstDirection: 'สูงขึ้น',
    shell: 'รบ.',
    fuze: 'TIME',
  });
  assert.equal(fixture.missions.get('m-a').status, 'END_OF_MISSION');
  assert.equal([...fixture.rounds.values()].filter((round) => round.corrections?.fireType === 'จบภารกิจ').length, 1);
  assert.equal([...fixture.rounds.values()].filter((round) => round.corrections?.fireType === 'บันทึกหลักฐานกะกำหนด').length, 0);
  assert.equal([...fixture.rounds.values()].find((round) => round.corrections?.fireType === 'จบภารกิจ')?.gunDispatchRequired, false);
  assert.ok(fixture.events.some((event) => event.name === 'mission:status'));
  assert.ok(fixture.events.some((event) => event.name === 'round:updated' && event.payload.worksheetSyncRequired));

  const retry = await requestEndOfMission();
  assert.equal(retry.status, 200);
  assert.equal([...fixture.rounds.values()].filter((round) => round.corrections?.fireType === 'จบภารกิจ').length, 1);
});

test('Observer EOM converts an existing fired correction to count zero and rewinds that shot', async (t) => {
  delete require.cache[require.resolve('../src/routes/missions')];
  const fixture = createObserverFixture();
  const origin = await fixture.start();
  t.after(() => fixture.close());
  const existingFire = fixture.fireEvents.get('fire-a-2');
  fixture.fireEvents.set('fire-a-1', { ...existingFire, id: 'fire-a-1', shotNumber: 1 });

  const response = await fetch(`${origin}/api/missions/m-a/observer-records/2`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${fixture.token('a')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      observation: {
        corrections: {
          recordKind: 'observation',
          observedShotNumber: 1,
          observedDeflectionSide: 'ขวา',
          observedDeflection: 6,
          observedRangeSide: 'หน้า',
          observedRange: 20,
          observedBurstDirection: 'สูง',
          observedBurst: 10,
        },
        ammo: { count: 0, shell: 'รบ.', fuze: 'Q' },
      },
      correction: {
        corrections: { fireType: 'บันทึกหลักฐานกะกำหนด', correctionDeflection: 'ซ้าย 10' },
        ammo: { count: 1, shell: 'รบ.', fuze: 'Q' },
      },
      endOfMission: true,
    }),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.status, 'END_OF_MISSION');
  assert.deepEqual(body.deletedRoundIds, ['r-a']);
  assert.deepEqual(body.deletedFireEventIds, ['fire-a-2']);
  assert.equal(fixture.missions.get('m-a').status, 'END_OF_MISSION');
  assert.equal(fixture.rounds.has('r-a'), false);
  assert.equal(fixture.fireEvents.has('fire-a-1'), true);
  assert.equal(fixture.fireEvents.has('fire-a-2'), false);
  const eomRound = [...fixture.rounds.values()].find((round) => round.corrections?.fireType === 'จบภารกิจ');
  assert.equal(eomRound?.ammo?.count, 0);
  assert.equal(eomRound?.corrections?.recordEvidenceResult?.sourceShotNumber, 2);
  assert.equal(eomRound?.corrections?.recordEvidenceResult?.observedDeflectionSide, 'ขวา');
  assert.equal(eomRound?.corrections?.recordEvidenceResult?.observedDeflection, 6);
  assert.equal(eomRound?.corrections?.recordEvidenceResult?.correctionDeflection, 'ซ้าย 10');
});

test('Observer EOM splits a grouped correction and keeps only shots before the selected EOM shot', async (t) => {
  delete require.cache[require.resolve('../src/routes/missions')];
  const fixture = createObserverFixture();
  const origin = await fixture.start();
  t.after(() => fixture.close());
  const existing = fixture.rounds.get('r-a');
  existing.corrections = {
    ...existing.corrections,
    fireType: 'บันทึกหลักฐานกะกำหนด',
    roundLabel: '2 - 4',
    shotSpan: { start: 2, end: 4, count: 3 },
  };
  existing.ammo = { ...existing.ammo, count: 3, roundLabel: '2 - 4' };
  const fireTemplate = fixture.fireEvents.get('fire-a-2');
  [1, 3, 4].forEach((shotNumber) => fixture.fireEvents.set(`fire-a-${shotNumber}`, {
    ...fireTemplate,
    id: `fire-a-${shotNumber}`,
    shotNumber,
  }));

  const response = await fetch(`${origin}/api/missions/m-a/observer-records/4`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${fixture.token('a')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      correction: {
        corrections: { fireType: 'บันทึกหลักฐานกะกำหนด', correctionRangeSide: 'ลด', correctionRange: 25 },
        ammo: { count: 1, shell: 'รบ.', fuze: 'Q' },
      },
      endOfMission: true,
    }),
  });

  assert.equal(response.status, 200);
  const retained = fixture.rounds.get('r-a');
  assert.equal(retained?.ammo?.count, 2);
  assert.equal(retained?.ammo?.roundLabel, '2 - 3');
  assert.deepEqual(retained?.corrections?.shotSpan, { start: 2, end: 3, count: 2 });
  assert.equal(fixture.fireEvents.has('fire-a-3'), true);
  assert.equal(fixture.fireEvents.has('fire-a-4'), false);
  const eomRound = [...fixture.rounds.values()].find((round) => round.corrections?.fireType === 'จบภารกิจ');
  assert.equal(eomRound?.corrections?.recordEvidenceResult?.sourceShotNumber, 4);
});

test('Observer cannot create the next correction until every fired shot in the group has an observation', async (t) => {
  delete require.cache[require.resolve('../src/routes/missions')];
  const fixture = createObserverFixture();
  const origin = await fixture.start();
  t.after(() => fixture.close());
  const groupedRound = fixture.rounds.get('r-a');
  groupedRound.corrections = {
    ...groupedRound.corrections,
    roundLabel: '2 - 4',
    shotSpan: { start: 2, end: 4, count: 3 },
  };
  groupedRound.ammo = { ...groupedRound.ammo, count: 3, roundLabel: '2 - 4' };
  const fireTemplate = fixture.fireEvents.get('fire-a-2');
  [3, 4].forEach((shotNumber) => fixture.fireEvents.set(`fire-a-${shotNumber}`, {
    ...fireTemplate,
    id: `fire-a-${shotNumber}`,
    shotNumber,
  }));
  const headers = {
    Authorization: `Bearer ${fixture.token('a')}`,
    'Content-Type': 'application/json',
  };
  const correctionPayload = {
    correction: {
      corrections: { fireType: 'ปรับการยิง', correctionDeflection: 'ซ้าย 10' },
      ammo: { count: 1, shell: 'รบ.', fuze: 'Q' },
    },
  };

  const blocked = await fetch(`${origin}/api/missions/m-a/observer-records/5`, {
    method: 'PUT', headers, body: JSON.stringify(correctionPayload),
  });
  assert.equal(blocked.status, 409);
  assert.equal((await blocked.json()).code, 'OBSERVATIONS_INCOMPLETE');

  for (const shotNumber of [2, 3, 4]) {
    const observed = await fetch(`${origin}/api/missions/m-a/observer-records/${shotNumber + 1}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        observation: {
          corrections: { recordKind: 'observation', observedShotNumber: shotNumber, observedDeflection: 0 },
          ammo: { count: 0, shell: 'รบ.', fuze: 'Q' },
        },
      }),
    });
    assert.equal(observed.status, 200);
  }

  const allowed = await fetch(`${origin}/api/missions/m-a/observer-records/5`, {
    method: 'PUT', headers, body: JSON.stringify(correctionPayload),
  });
  assert.equal(allowed.status, 200);
  assert.equal((await allowed.json()).correctionRound.corrections.roundLabel, '5');
});

test('Observer no-fire keeps calculations with count zero and leaves the mission active', async (t) => {
  delete require.cache[require.resolve('../src/routes/missions')];
  const fixture = createObserverFixture();
  const origin = await fixture.start();
  t.after(() => fixture.close());
  const fireTemplate = fixture.fireEvents.get('fire-a-2');
  fixture.fireEvents.set('fire-a-1', { ...fireTemplate, id: 'fire-a-1', shotNumber: 1 });

  const noFireResponse = await fetch(`${origin}/api/missions/m-a/observer-records/2`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${fixture.token('a')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      correction: {
        corrections: {
          fireType: 'บันทึกหลักฐานกะกำหนด',
          correctionDeflection: 'ซ้าย 8',
          correctionRangeSide: 'เพิ่ม',
          correctionRange: 25,
        },
        ammo: { count: 1, shell: 'รบ.', fuze: 'Q' },
      },
      noFire: true,
    }),
  });
  const noFireBody = await noFireResponse.json();

  assert.equal(noFireResponse.status, 200);
  assert.equal(noFireBody.status, 'PENDING');
  assert.equal(noFireBody.noFire, true);
  assert.equal(fixture.fireEvents.has('fire-a-2'), false);
  const noFireRound = [...fixture.rounds.values()].find((round) => round.corrections?.noFire === true);
  assert.equal(noFireRound?.ammo?.count, 0);
  assert.equal(noFireRound?.gunDispatchRequired, false);
  assert.equal(noFireRound?.corrections?.sourceShotNumber, 2);
  assert.equal(noFireRound?.corrections?.correctionDeflection, 'ซ้าย 8');
  assert.equal([...fixture.rounds.values()].some((round) => round.corrections?.fireType === 'จบภารกิจ'), false);

  const actualResponse = await fetch(`${origin}/api/missions/m-a/observer-records/2`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${fixture.token('a')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      correction: {
        corrections: { fireType: 'ปรับการยิง', correctionRangeSide: 'ลด', correctionRange: 50 },
        ammo: { count: 1, shell: 'รบ.', fuze: 'Q' },
      },
    }),
  });

  assert.equal(actualResponse.status, 200);
  const missionRounds = [...fixture.rounds.values()].filter((round) => round.missionId === 'm-a');
  assert.equal(missionRounds.filter((round) => round.corrections?.noFire === true).length, 1);
  assert.equal(missionRounds.filter((round) => Number(round.ammo?.count) === 1).length, 1);
});
