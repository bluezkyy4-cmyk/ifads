import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUserReceiveCffAttention,
  isAwaitingFirstFireOrder,
  setupHasIssuedFireOrder,
  shouldShowNewCffAttention,
} from './cffAttention.js';

const pendingCff = {
  id: 'mission-1',
  status: 'PENDING',
  targetNumber: null,
  cff: { warningOrder: 'ADJUST FIRE' },
  fireOrder: null,
  firingPointSetups: [],
};

test('marks a pending CFF with no issued Fire Order as awaiting attention', () => {
  assert.equal(isAwaitingFirstFireOrder(pendingCff), true);
});

test('keeps edited pending CFF data eligible without relying on socket event names', () => {
  assert.equal(isAwaitingFirstFireOrder({
    ...pendingCff,
    cff: { ...pendingCff.cff, targetDescription: 'updated' },
  }), true);
});

test('clears attention when a legacy or latest Fire Order exists', () => {
  assert.equal(isAwaitingFirstFireOrder({
    ...pendingCff,
    status: 'FIRE_ORDER_ISSUED',
    fireOrder: { issuedAt: '2026-11-17T08:00:00.000Z' },
  }), false);
});

test('clears attention when any Unit and FP setup has an issued Fire Order', () => {
  const setup = { controls: { issuedFireOrder: { issuedAt: '2026-11-17T08:00:00.000Z' } } };
  assert.equal(setupHasIssuedFireOrder(setup), true);
  assert.equal(isAwaitingFirstFireOrder({
    ...pendingCff,
    firingPointSetups: [setup],
  }), false);
});

test('does not restore NEW CFF after cancellation when a target number was assigned', () => {
  assert.equal(isAwaitingFirstFireOrder({
    ...pendingCff,
    targetNumber: 'AA1025',
  }), false);
});

test('excludes non-CFF and non-pending records', () => {
  assert.equal(isAwaitingFirstFireOrder({ ...pendingCff, cff: null }), false);
  assert.equal(isAwaitingFirstFireOrder({ ...pendingCff, status: 'CANCELLED' }), false);
});

test('FDO and Computer attention follows the matched destination subtree', () => {
  const mission = { ...pendingCff, destinationFireStationId: 'fdc-a' };
  const stations = [
    { id: 'fdc-a', matchedUserId: 'fdo-a' },
    { id: 'fdc-b', matchedUserId: 'computer-a' },
    { id: 'fdc-c', matchedUserId: 'fdo-b' },
  ];
  const edges = [{ parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' }];
  assert.equal(canUserReceiveCffAttention({ id: 'fdo-a', role: 'FDO' }, mission, stations, edges), true);
  assert.equal(canUserReceiveCffAttention({ id: 'computer-a', role: 'COMPUTER' }, mission, stations, edges), true);
  assert.equal(canUserReceiveCffAttention({ id: 'fdo-b', role: 'FDO' }, mission, stations, edges), false);
  assert.equal(shouldShowNewCffAttention(
    { id: 'computer-a', role: 'COMPUTER' },
    mission,
    stations,
    { hierarchyEdges: edges }
  ), true);
});

test('attention follows the union of all FDC owner subtrees', () => {
  const mission = { ...pendingCff, destinationFireStationId: 'fdc-a' };
  const stations = [
    { id: 'fdc-a', ownerUserIds: ['fdo-a', 'fdo-b'] },
    { id: 'fdc-b', ownerUserIds: ['computer-b'] },
  ];
  const edges = [{ parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' }];
  assert.equal(canUserReceiveCffAttention({ id: 'fdo-a', role: 'FDO' }, mission, stations, edges), true);
  assert.equal(canUserReceiveCffAttention({ id: 'computer-b', role: 'COMPUTER' }, mission, stations, edges), true);
});

test('ADMIN and COMMANDER receive every new CFF while other roles do not', () => {
  assert.equal(canUserReceiveCffAttention({ id: 'admin', role: 'ADMIN' }, pendingCff, []), true);
  assert.equal(canUserReceiveCffAttention({ id: 'cmd', role: 'COMMANDER' }, pendingCff, []), true);
  assert.equal(canUserReceiveCffAttention({ id: 'hco', role: 'HCO' }, pendingCff, []), false);
});

test('DUAL attention is shown only in the side that selected the destination FDC', () => {
  const mission = { ...pendingCff, destinationFireStationId: 'fdc-471' };
  const stations = [{ id: 'fdc-471', matchedUserId: 'fdo-a' }];
  const user = { id: 'fdo-a', role: 'FDO' };
  assert.equal(shouldShowNewCffAttention(user, mission, stations, { fireStationId: 'fdc-471' }), true);
  assert.equal(shouldShowNewCffAttention(user, mission, stations, { fireStationId: 'fdc-475' }), false);
  assert.equal(shouldShowNewCffAttention(user, mission, stations, { fireStationId: '' }), false);
  assert.equal(shouldShowNewCffAttention({ id: 'fdo-b', role: 'FDO' }, mission, stations, { fireStationId: 'fdc-471' }), true);
  assert.equal(shouldShowNewCffAttention({ id: 'computer-1', role: 'COMPUTER' }, mission, stations, { fireStationId: 'fdc-471' }), true);
});
