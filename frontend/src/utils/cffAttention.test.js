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

test('FDO and Computer attention follows the destination and Higher chain only', () => {
  const mission = { ...pendingCff, destinationFireStationId: 'fdc-b' };
  const stations = [
    { id: 'fdc-a', matchedUserId: 'fdo-a' },
    { id: 'fdc-b', matchedUserId: 'computer-a' },
    { id: 'fdc-c', matchedUserId: 'fdo-b' },
    { id: 'fdc-d', matchedUserId: 'fdo-sibling' },
  ];
  const edges = [
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' },
    { parentFireStationId: 'fdc-b', childFireStationId: 'fdc-c' },
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-d' },
  ];
  assert.equal(canUserReceiveCffAttention({ id: 'fdo-a', role: 'FDO' }, mission, stations, edges), true);
  assert.equal(canUserReceiveCffAttention({ id: 'computer-a', role: 'COMPUTER' }, mission, stations, edges), true);
  assert.equal(canUserReceiveCffAttention({ id: 'fdo-b', role: 'FDO' }, mission, stations, edges), false);
  assert.equal(canUserReceiveCffAttention({ id: 'fdo-sibling', role: 'FDO' }, mission, stations, edges), false);
  assert.equal(shouldShowNewCffAttention(
    { id: 'computer-a', role: 'COMPUTER' },
    mission,
    stations,
    { hierarchyEdges: edges }
  ), true);
});

test('attention follows every owner on recipient stations without entering Lower stations', () => {
  const mission = { ...pendingCff, destinationFireStationId: 'fdc-b' };
  const stations = [
    { id: 'fdc-a', ownerUserIds: ['fdo-a', 'fdo-b'] },
    { id: 'fdc-b', ownerUserIds: ['computer-b'] },
    { id: 'fdc-c', ownerUserIds: ['computer-c'] },
  ];
  const edges = [
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' },
    { parentFireStationId: 'fdc-b', childFireStationId: 'fdc-c' },
  ];
  assert.equal(canUserReceiveCffAttention({ id: 'fdo-a', role: 'FDO' }, mission, stations, edges), true);
  assert.equal(canUserReceiveCffAttention({ id: 'computer-b', role: 'COMPUTER' }, mission, stations, edges), true);
  assert.equal(canUserReceiveCffAttention({ id: 'computer-c', role: 'COMPUTER' }, mission, stations, edges), false);
});

test('ADMIN and COMMANDER receive every new CFF while other roles do not', () => {
  assert.equal(canUserReceiveCffAttention({ id: 'admin', role: 'ADMIN' }, pendingCff, []), true);
  assert.equal(canUserReceiveCffAttention({ id: 'cmd', role: 'COMMANDER' }, pendingCff, []), true);
  assert.equal(canUserReceiveCffAttention({ id: 'hco', role: 'HCO' }, pendingCff, []), false);
});

test('DUAL attention uses the selected recipient station and verifies its owner', () => {
  const mission = { ...pendingCff, destinationFireStationId: 'fdc-mv1' };
  const stations = [
    { id: 'fdc-higher', ownerUserIds: ['higher-user'] },
    { id: 'fdc-mv1', ownerUserIds: ['mv1-user'] },
    { id: 'fdc-mv2', ownerUserIds: ['mv2-user'] },
  ];
  const hierarchyEdges = [
    { parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-mv1' },
    { parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-mv2' },
  ];
  assert.equal(shouldShowNewCffAttention(
    { id: 'mv1-user', role: 'FDO' }, mission, stations,
    { fireStationId: 'fdc-mv1', hierarchyEdges }
  ), true);
  assert.equal(shouldShowNewCffAttention(
    { id: 'higher-user', role: 'FDO' }, mission, stations,
    { fireStationId: 'fdc-higher', hierarchyEdges }
  ), true);
  assert.equal(shouldShowNewCffAttention(
    { id: 'mv2-user', role: 'FDO' }, mission, stations,
    { fireStationId: 'fdc-mv2', hierarchyEdges }
  ), false);
  assert.equal(shouldShowNewCffAttention(
    { id: 'mv2-user', role: 'FDO' }, mission, stations,
    { fireStationId: 'fdc-mv1', hierarchyEdges }
  ), false);
  assert.equal(shouldShowNewCffAttention(
    { id: 'admin', role: 'ADMIN' }, mission, stations,
    { fireStationId: 'fdc-mv1', hierarchyEdges }
  ), true);
});

test('a CFF sent to Higher does not mark either Lower owner as NEW CFF', () => {
  const mission = { ...pendingCff, destinationFireStationId: 'fdc-higher' };
  const stations = [
    { id: 'fdc-higher', ownerUserIds: ['btryfdc'] },
    { id: 'fdc-mv1', ownerUserIds: ['chet'] },
    { id: 'fdc-mv2', ownerUserIds: ['petch'] },
  ];
  const hierarchyEdges = [
    { parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-mv1' },
    { parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-mv2' },
  ];
  assert.equal(canUserReceiveCffAttention(
    { id: 'btryfdc', role: 'FDO' }, mission, stations, hierarchyEdges
  ), true);
  assert.equal(canUserReceiveCffAttention(
    { id: 'chet', role: 'COMPUTER' }, mission, stations, hierarchyEdges
  ), false);
  assert.equal(canUserReceiveCffAttention(
    { id: 'petch', role: 'FDO' }, mission, stations, hierarchyEdges
  ), false);
});
