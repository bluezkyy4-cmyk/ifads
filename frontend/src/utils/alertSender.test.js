import test from 'node:test';
import assert from 'node:assert/strict';
import { alertRecipientText, alertSenderText } from './alertSender.js';

test('alert sender renders only Call sign and unit name', () => {
  assert.equal(alertSenderText({
    id: 'technical-id',
    displayName: 'Display Name',
    sender: { callSign: 'EAGLE', unitName: 'กองร้อย ป.1' },
  }), 'จาก EAGLE - กองร้อย ป.1');
});

test('alert sender uses a neutral placeholder for a missing sender field', () => {
  assert.equal(alertSenderText({ sender: { callSign: 'EAGLE' } }), 'จาก EAGLE - ไม่ระบุ');
  assert.equal(alertSenderText({ sender: { unitName: 'กองร้อย ป.1' } }), 'จาก ไม่ระบุ - กองร้อย ป.1');
});

test('alert sender never falls back to IDs or display names', () => {
  assert.equal(
    alertSenderText({ id: 'technical-id', observerLabel: 'Display Name' }),
    'จาก ไม่ระบุ - ไม่ระบุ',
  );
});

test('alert recipient uses the exact destination contract', () => {
  assert.equal(alertRecipientText({
    recipient: { callSign: 'FDC-1', unitName: 'ศปย.1' },
  }), 'ถึง FDC-1 - ศปย.1');
});

