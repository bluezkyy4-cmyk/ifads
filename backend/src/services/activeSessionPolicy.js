function sessionDeviceLabel(session) {
  const explicit = String(session?.deviceName || '').trim();
  if (explicit) return explicit;
  const agent = String(session?.userAgent || '');
  if (/iPhone/i.test(agent)) return 'iPhone';
  if (/iPad/i.test(agent)) return 'iPad';
  if (/Android/i.test(agent)) return 'Android';
  if (/Edg\//i.test(agent)) return 'Microsoft Edge';
  if (/Chrome\//i.test(agent)) return 'Google Chrome';
  if (/Safari\//i.test(agent)) return 'Safari';
  if (/Firefox\//i.test(agent)) return 'Firefox';
  return 'อุปกรณ์อื่น';
}

function requiresSessionTakeover(activeSession, replaceActiveSession) {
  return Boolean(activeSession && replaceActiveSession !== true);
}

module.exports = { requiresSessionTakeover, sessionDeviceLabel };
