const REQUESTABLE_ROLES = Object.freeze(['FDO', 'COMMANDER', 'COMPUTER', 'HCO', 'GUN', 'XO', 'OBSERVER']);
const ADMIN_EDITABLE_ROLES = Object.freeze(['ADMIN', ...REQUESTABLE_ROLES]);
const ACCOUNT_STATUSES = Object.freeze(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']);

function normalizeRegistration(input = {}) {
  return {
    username: String(input.username || '').trim(),
    displayName: String(input.displayName || '').trim(),
    password: String(input.password || ''),
    requestedRole: String(input.requestedRole || '').trim().toUpperCase(),
  };
}

function validateRegistration(input = {}) {
  const value = normalizeRegistration(input);
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(value.username)) {
    return { error: 'Username must be 3-32 characters using letters, numbers, dot, underscore, or hyphen', code: 'INVALID_USERNAME' };
  }
  if (value.displayName.length < 2 || value.displayName.length > 120) {
    return { error: 'Display name must be 2-120 characters', code: 'INVALID_DISPLAY_NAME' };
  }
  if (value.password.length < 8 || value.password.length > 72) {
    return { error: 'Password must be 8-72 characters', code: 'INVALID_PASSWORD' };
  }
  if (!REQUESTABLE_ROLES.includes(value.requestedRole)) {
    return { error: 'Requested role is not allowed', code: 'INVALID_REQUESTED_ROLE' };
  }
  return { value };
}

function validateAdminUserUpdate(input = {}) {
  const value = {
    username: String(input.username || '').trim(),
    displayName: String(input.displayName || '').trim(),
    password: String(input.password || ''),
    role: String(input.role || '').trim().toUpperCase(),
    requestedRole: input.requestedRole == null || String(input.requestedRole).trim() === ''
      ? null
      : String(input.requestedRole).trim().toUpperCase(),
    status: String(input.status || '').trim().toUpperCase(),
    reviewNote: cleanReviewNote(input.reviewNote),
  };
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(value.username)) {
    return { error: 'Username must be 3-32 characters using letters, numbers, dot, underscore, or hyphen', code: 'INVALID_USERNAME' };
  }
  if (value.displayName.length < 2 || value.displayName.length > 120) {
    return { error: 'Display name must be 2-120 characters', code: 'INVALID_DISPLAY_NAME' };
  }
  if (value.password && (value.password.length < 8 || value.password.length > 72)) {
    return { error: 'Password must be 8-72 characters', code: 'INVALID_PASSWORD' };
  }
  if (!ADMIN_EDITABLE_ROLES.includes(value.role)) {
    return { error: 'Assigned role is not allowed', code: 'INVALID_ASSIGNED_ROLE' };
  }
  if (value.requestedRole && !REQUESTABLE_ROLES.includes(value.requestedRole)) {
    return { error: 'Requested role is not allowed', code: 'INVALID_REQUESTED_ROLE' };
  }
  if (!ACCOUNT_STATUSES.includes(value.status)) {
    return { error: 'Account status is not allowed', code: 'INVALID_ACCOUNT_STATUS' };
  }
  return { value };
}

function cleanReviewNote(value) {
  const note = String(value || '').trim();
  return note ? note.slice(0, 500) : null;
}

function observerIdentityForUser(user = {}) {
  const username = String(user.username || '').trim();
  const displayName = String(user.displayName || '').trim();
  return {
    callSign: username,
    name: displayName || username,
    shortName: username,
  };
}

function canTransitionAccountStatus(fromStatus, toStatus) {
  const allowed = {
    PENDING: new Set(['APPROVED', 'REJECTED']),
    REJECTED: new Set(['APPROVED']),
    APPROVED: new Set(['SUSPENDED']),
    SUSPENDED: new Set(['APPROVED']),
  };
  return Boolean(allowed[fromStatus]?.has(toStatus));
}

function requiresApprovalMapping(role) {
  return ['XO', 'OBSERVER'].includes(String(role || '').toUpperCase());
}

module.exports = {
  ACCOUNT_STATUSES,
  ADMIN_EDITABLE_ROLES,
  REQUESTABLE_ROLES,
  canTransitionAccountStatus,
  cleanReviewNote,
  normalizeRegistration,
  observerIdentityForUser,
  requiresApprovalMapping,
  validateAdminUserUpdate,
  validateRegistration,
};
