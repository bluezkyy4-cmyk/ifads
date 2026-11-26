const test = require('node:test');
const assert = require('node:assert/strict');

const {
  ADMIN_EDITABLE_ROLES,
  REQUESTABLE_ROLES,
  canTransitionAccountStatus,
  cleanReviewNote,
  observerIdentityForUser,
  requiresApprovalMapping,
  validateAdminUserUpdate,
  validateRegistration,
} = require('../src/services/accountPolicy');
const {
  consumeRegistrationAttempt,
  isLanRegistrationRequest,
  isPrivateNetworkAddress,
  isPrivateOrigin,
} = require('../src/services/registrationRateLimit');
const { requestIp } = require('../src/services/auditLog');

test('registration accepts requestable non-admin roles', () => {
  for (const role of REQUESTABLE_ROLES) {
    const result = validateRegistration({
      username: `user.${role.toLowerCase()}`,
      displayName: `User ${role}`,
      password: 'password123',
      requestedRole: role,
    });
    assert.equal(result.error, undefined);
    assert.equal(result.value.requestedRole, role);
  }
  assert.equal(REQUESTABLE_ROLES.includes('ADMIN'), false);
  assert.equal(REQUESTABLE_ROLES.includes('COMMANDER'), true);
});

test('registration rejects malformed input and admin requests', () => {
  assert.equal(validateRegistration({ username: 'x', displayName: 'OK', password: 'password123', requestedRole: 'FDO' }).code, 'INVALID_USERNAME');
  assert.equal(validateRegistration({ username: 'valid-user', displayName: 'X', password: 'password123', requestedRole: 'FDO' }).code, 'INVALID_DISPLAY_NAME');
  assert.equal(validateRegistration({ username: 'valid-user', displayName: 'Valid User', password: 'short', requestedRole: 'FDO' }).code, 'INVALID_PASSWORD');
  assert.equal(validateRegistration({ username: 'valid-user', displayName: 'Valid User', password: 'password123', requestedRole: 'ADMIN' }).code, 'INVALID_REQUESTED_ROLE');
});

test('admin user editing validates every editable account field without exposing stored credentials', () => {
  const result = validateAdminUserUpdate({
    username: 'member.01',
    displayName: 'Member One',
    password: 'new-password',
    role: 'ADMIN',
    requestedRole: 'FDO',
    status: 'APPROVED',
    reviewNote: ' updated ',
  });
  assert.equal(result.error, undefined);
  assert.deepEqual(result.value, {
    username: 'member.01',
    displayName: 'Member One',
    password: 'new-password',
    role: 'ADMIN',
    requestedRole: 'FDO',
    status: 'APPROVED',
    reviewNote: 'updated',
  });
  assert.equal(ADMIN_EDITABLE_ROLES.includes('ADMIN'), true);
});

test('admin user editing accepts an empty password but rejects invalid account fields', () => {
  const valid = validateAdminUserUpdate({
    username: 'member.02',
    displayName: 'Member Two',
    password: '',
    role: 'FDO',
    requestedRole: '',
    status: 'SUSPENDED',
  });
  assert.equal(valid.error, undefined);
  assert.equal(valid.value.requestedRole, null);
  assert.equal(validateAdminUserUpdate({ ...valid.value, username: 'x' }).code, 'INVALID_USERNAME');
  assert.equal(validateAdminUserUpdate({ ...valid.value, displayName: 'x' }).code, 'INVALID_DISPLAY_NAME');
  assert.equal(validateAdminUserUpdate({ ...valid.value, password: 'short' }).code, 'INVALID_PASSWORD');
  assert.equal(validateAdminUserUpdate({ ...valid.value, role: 'ROOT' }).code, 'INVALID_ASSIGNED_ROLE');
  assert.equal(validateAdminUserUpdate({ ...valid.value, status: 'DELETED' }).code, 'INVALID_ACCOUNT_STATUS');
});

test('account status transitions follow approval lifecycle', () => {
  assert.equal(canTransitionAccountStatus('PENDING', 'APPROVED'), true);
  assert.equal(canTransitionAccountStatus('PENDING', 'REJECTED'), true);
  assert.equal(canTransitionAccountStatus('REJECTED', 'APPROVED'), true);
  assert.equal(canTransitionAccountStatus('APPROVED', 'SUSPENDED'), true);
  assert.equal(canTransitionAccountStatus('SUSPENDED', 'APPROVED'), true);
  assert.equal(canTransitionAccountStatus('APPROVED', 'REJECTED'), false);
  assert.equal(canTransitionAccountStatus('PENDING', 'SUSPENDED'), false);
});

test('GUN approval does not require a Unit or Gun Number mapping', () => {
  assert.equal(requiresApprovalMapping('GUN'), false);
  assert.equal(requiresApprovalMapping('XO'), true);
  assert.equal(requiresApprovalMapping('OBSERVER'), true);
  assert.equal(requiresApprovalMapping('FDO'), false);
});

test('review notes are optional and bounded', () => {
  assert.equal(cleanReviewNote('  '), null);
  assert.equal(cleanReviewNote('  verify identity  '), 'verify identity');
  assert.equal(cleanReviewNote('x'.repeat(700)).length, 500);
});

test('observer approval creates an identity from the account instead of matching another observer', () => {
  assert.deepEqual(
    observerIdentityForUser({ username: ' observer1 ', displayName: ' ผู้ตรวจการณ์ ' }),
    { callSign: 'observer1', name: 'ผู้ตรวจการณ์', shortName: 'observer1' },
  );
  assert.deepEqual(
    observerIdentityForUser({ username: 'observer2', displayName: ' ' }),
    { callSign: 'observer2', name: 'observer2', shortName: 'observer2' },
  );
});

test('memory registration limiter enforces configured request count', async () => {
  const previousMode = process.env.REGISTRATION_RATE_LIMIT_MODE;
  const previousMax = process.env.REGISTRATION_RATE_LIMIT_MAX;
  process.env.REGISTRATION_RATE_LIMIT_MODE = 'memory';
  process.env.REGISTRATION_RATE_LIMIT_MAX = '2';
  const ip = `test-${Date.now()}-${Math.random()}`;
  try {
    assert.equal((await consumeRegistrationAttempt(ip)).allowed, true);
    assert.equal((await consumeRegistrationAttempt(ip)).allowed, true);
    assert.equal((await consumeRegistrationAttempt(ip)).allowed, false);
  } finally {
    if (previousMode === undefined) delete process.env.REGISTRATION_RATE_LIMIT_MODE;
    else process.env.REGISTRATION_RATE_LIMIT_MODE = previousMode;
    if (previousMax === undefined) delete process.env.REGISTRATION_RATE_LIMIT_MAX;
    else process.env.REGISTRATION_RATE_LIMIT_MAX = previousMax;
  }
});

test('public registration limiter allows 30 valid requests before rejecting request 31', async () => {
  const previousMode = process.env.REGISTRATION_RATE_LIMIT_MODE;
  const previousMax = process.env.REGISTRATION_RATE_LIMIT_MAX;
  process.env.REGISTRATION_RATE_LIMIT_MODE = 'memory';
  process.env.REGISTRATION_RATE_LIMIT_MAX = '30';
  const ip = `public-quota-${Date.now()}-${Math.random()}`;
  try {
    for (let attempt = 1; attempt <= 30; attempt += 1) {
      const result = await consumeRegistrationAttempt(ip);
      assert.equal(result.allowed, true, `request ${attempt} should be allowed`);
      assert.equal(result.remaining, 30 - attempt);
    }
    const blocked = await consumeRegistrationAttempt(ip);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remaining, 0);
    assert.ok(blocked.retryAfter > 0);
  } finally {
    if (previousMode === undefined) delete process.env.REGISTRATION_RATE_LIMIT_MODE;
    else process.env.REGISTRATION_RATE_LIMIT_MODE = previousMode;
    if (previousMax === undefined) delete process.env.REGISTRATION_RATE_LIMIT_MAX;
    else process.env.REGISTRATION_RATE_LIMIT_MAX = previousMax;
  }
});

test('public registration limiter fails closed when Redis is unavailable', async () => {
  const previousMode = process.env.REGISTRATION_RATE_LIMIT_MODE;
  const previousPublicMode = process.env.REGISTRATION_PUBLIC_MODE;
  const previousRedisUrl = process.env.REDIS_URL;
  process.env.REGISTRATION_RATE_LIMIT_MODE = 'redis';
  process.env.REGISTRATION_PUBLIC_MODE = 'true';
  delete process.env.REDIS_URL;
  try {
    await assert.rejects(
      () => consumeRegistrationAttempt(`public-test-${Date.now()}`),
      /REDIS_URL is required/,
    );
  } finally {
    if (previousMode === undefined) delete process.env.REGISTRATION_RATE_LIMIT_MODE;
    else process.env.REGISTRATION_RATE_LIMIT_MODE = previousMode;
    if (previousPublicMode === undefined) delete process.env.REGISTRATION_PUBLIC_MODE;
    else process.env.REGISTRATION_PUBLIC_MODE = previousPublicMode;
    if (previousRedisUrl === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = previousRedisUrl;
  }
});

test('LAN registration bypass requires both a private client IP and private origin', () => {
  assert.equal(isLanRegistrationRequest({ ip: '192.168.1.22', origin: 'http://192.168.1.4:4702' }), true);
  assert.equal(isLanRegistrationRequest({ ip: '::1', origin: 'http://localhost:4702' }), true);
  assert.equal(isLanRegistrationRequest({ ip: 'fc00::5', origin: 'http://[fc00::1]:4702' }), true);
  assert.equal(isLanRegistrationRequest({ ip: '192.168.1.22', origin: 'https://example.ngrok-free.app' }), false);
  assert.equal(isLanRegistrationRequest({ ip: '203.0.113.5', origin: 'http://192.168.1.4:4702' }), false);
  assert.equal(isLanRegistrationRequest({ ip: '192.168.1.22', origin: '' }), false);
});

test('private network detection supports mapped IPv4 and rejects public addresses', () => {
  assert.equal(isPrivateNetworkAddress('::ffff:10.1.2.3'), true);
  assert.equal(isPrivateNetworkAddress('172.31.255.4'), true);
  assert.equal(isPrivateNetworkAddress('172.32.0.1'), false);
  assert.equal(isPrivateNetworkAddress('8.8.8.8'), false);
  assert.equal(isPrivateOrigin('http://127.0.0.1:4702'), true);
  assert.equal(isPrivateOrigin('https://public.example'), false);
});

test('audit IP uses Express trusted-proxy result instead of raw forwarded headers', () => {
  const req = {
    ip: '192.168.1.50',
    headers: { 'x-forwarded-for': '203.0.113.99' },
    socket: { remoteAddress: '::1' },
  };
  assert.equal(requestIp(req), '192.168.1.50');
});
