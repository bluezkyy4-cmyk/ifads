function clean(value) {
  return String(value ?? '').trim();
}

export function alertPartyText(alert, key, prefix) {
  const callSign = clean(alert?.[key]?.callSign);
  const unitName = clean(alert?.[key]?.unitName);
  return `${prefix} ${callSign || 'ไม่ระบุ'} - ${unitName || 'ไม่ระบุ'}`;
}

export function alertRecipientText(alert) {
  return alertPartyText(alert, 'recipient', 'ถึง');
}

export function alertSenderText(alert) {
  return alertPartyText(alert, 'sender', 'จาก');
}

