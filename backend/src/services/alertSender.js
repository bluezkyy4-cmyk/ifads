function clean(value) {
  return String(value ?? '').trim();
}

function buildAlertSender(callSign, unitName) {
  const sender = {
    callSign: clean(callSign),
    unitName: clean(unitName),
  };
  return sender.callSign || sender.unitName ? sender : null;
}

function observerAlertSender(cff) {
  const observer = cff && typeof cff === 'object' && !Array.isArray(cff)
    ? cff.observer || {}
    : {};
  return buildAlertSender(observer.callSign, observer.name || observer.shortName);
}

function observerEntityAlertParty(observer) {
  return buildAlertSender(observer?.callSign, observer?.name || observer?.shortName);
}

function fireStationAlertSender(station, snapshot = {}) {
  return buildAlertSender(
    station?.callSign || snapshot?.callSign,
    station?.unitName || snapshot?.unitName,
  );
}

function firingUnitAlertSender(unit) {
  return buildAlertSender(unit?.callSign, unit?.unitName);
}

function alertSenderFromPayload(payload) {
  return buildAlertSender(payload?.sender?.callSign, payload?.sender?.unitName);
}

function alertRecipientFromPayload(payload) {
  return buildAlertSender(payload?.recipient?.callSign, payload?.recipient?.unitName);
}

module.exports = {
  alertRecipientFromPayload,
  alertSenderFromPayload,
  buildAlertSender,
  fireStationAlertSender,
  firingUnitAlertSender,
  observerAlertSender,
  observerEntityAlertParty,
};
