import { createHash, randomBytes, scrypt as callbackScrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(callbackScrypt);
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${Buffer.from(derivedKey).toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  const [algorithm, salt, expectedHex] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !salt || !/^[a-f0-9]{128}$/.test(expectedHex ?? '')) {
    return false;
  }

  const actual = Buffer.from(await scrypt(password, salt, 64));
  const expected = Buffer.from(expectedHex, 'hex');
  return timingSafeEqual(actual, expected);
}

export async function createSession(database, userId) {
  await database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  await database.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'
  ).run(tokenHash, userId, Date.now() + SESSION_TTL_SECONDS * 1000);
  return token;
}

export function sessionCookie(token) {
  const secure = process.env.NODE_ENV === 'production' || process.env.SESSION_COOKIE_SECURE === 'true';
  return [
    `ucc_session=${token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    ...(secure ? ['Secure'] : [])
  ].join('; ');
}

export function expiredSessionCookie() {
  const secure = process.env.NODE_ENV === 'production' || process.env.SESSION_COOKIE_SECURE === 'true';
  return [
    'ucc_session=',
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api',
    'Max-Age=0',
    ...(secure ? ['Secure'] : [])
  ].join('; ');
}

export function readSessionCookie(request) {
  const cookie = request.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith('ucc_session='));
  return cookie?.slice('ucc_session='.length) || null;
}
