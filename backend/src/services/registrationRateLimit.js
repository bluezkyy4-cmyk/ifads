const { createClient } = require('redis');
const net = require('node:net');

const memoryAttempts = new Map();
let redisClient = null;
let redisConnectPromise = null;

function settings() {
  const windowSeconds = Math.max(60, Number(process.env.REGISTRATION_RATE_LIMIT_WINDOW_SECONDS) || 900);
  const maxAttempts = Math.max(1, Number(process.env.REGISTRATION_RATE_LIMIT_MAX) || 30);
  const publicMode = process.env.REGISTRATION_PUBLIC_MODE === 'true';
  const mode = String(process.env.REGISTRATION_RATE_LIMIT_MODE || (publicMode ? 'redis' : 'memory')).toLowerCase();
  return { windowSeconds, maxAttempts, mode };
}

function normalizeIp(value) {
  const text = String(value || '').trim().replace(/^\[|\]$/g, '');
  if (text.toLowerCase().startsWith('::ffff:')) return text.slice(7);
  return text;
}

function isPrivateNetworkAddress(value) {
  const address = normalizeIp(value);
  const version = net.isIP(address);
  if (version === 4) {
    const octets = address.split('.').map(Number);
    if (octets[0] === 10 || octets[0] === 127) return true;
    if (octets[0] === 192 && octets[1] === 168) return true;
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true;
    return octets[0] === 169 && octets[1] === 254;
  }
  if (version === 6) {
    const lower = address.toLowerCase();
    if (lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    return /^fe[89ab]/.test(lower);
  }
  return false;
}

function isPrivateOrigin(origin) {
  if (!origin) return false;
  try {
    const hostname = new URL(String(origin)).hostname.replace(/^\[|\]$/g, '').toLowerCase();
    return hostname === 'localhost' || isPrivateNetworkAddress(hostname);
  } catch {
    return false;
  }
}

function isLanRegistrationRequest({ ip, origin }) {
  if (process.env.REGISTRATION_LAN_BYPASS === 'false') return false;
  return isPrivateNetworkAddress(ip) && isPrivateOrigin(origin);
}

async function getRedisClient() {
  if (redisClient?.isReady) return redisClient;
  if (!process.env.REDIS_URL) throw new Error('REDIS_URL is required for public registration rate limiting');
  if (!redisClient) {
    redisClient = createClient({ url: process.env.REDIS_URL });
    redisClient.on('error', (error) => console.error('registration rate limit redis error', error));
  }
  if (!redisConnectPromise) {
    redisConnectPromise = redisClient.connect().finally(() => { redisConnectPromise = null; });
  }
  await redisConnectPromise;
  return redisClient;
}

function consumeMemory(key, windowSeconds, maxAttempts) {
  const now = Date.now();
  const current = memoryAttempts.get(key);
  if (!current || current.resetAt <= now) {
    const resetAt = now + windowSeconds * 1000;
    memoryAttempts.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: maxAttempts - 1, retryAfter: windowSeconds };
  }
  current.count += 1;
  if (memoryAttempts.size > 5000) {
    for (const [entryKey, entry] of memoryAttempts.entries()) {
      if (entry.resetAt <= now) memoryAttempts.delete(entryKey);
    }
  }
  return {
    allowed: current.count <= maxAttempts,
    remaining: Math.max(0, maxAttempts - current.count),
    retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}

async function consumeRegistrationAttempt(ip) {
  const { windowSeconds, maxAttempts, mode } = settings();
  const keyPart = String(ip || 'unknown').replace(/[^A-Za-z0-9:._-]/g, '_').slice(0, 160);
  if (mode !== 'redis') return consumeMemory(keyPart, windowSeconds, maxAttempts);

  const client = await getRedisClient();
  const key = `fdc:auth:register:v2:${keyPart}`;
  const count = Number(await client.eval(
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n",
    { keys: [key], arguments: [String(windowSeconds)] },
  ));
  const ttl = Math.max(1, Number(await client.ttl(key)) || windowSeconds);
  return { allowed: count <= maxAttempts, remaining: Math.max(0, maxAttempts - count), retryAfter: ttl };
}

async function closeRegistrationRateLimit() {
  if (!redisClient) return;
  const client = redisClient;
  redisClient = null;
  await client.quit().catch(() => client.disconnect());
}

module.exports = {
  closeRegistrationRateLimit,
  consumeRegistrationAttempt,
  isLanRegistrationRequest,
  isPrivateNetworkAddress,
  isPrivateOrigin,
};
