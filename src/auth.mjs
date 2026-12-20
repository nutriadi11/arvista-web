import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
const COST = { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
export const INVITE_SECONDS = 24 * 60 * 60;
export const COOKIE = 'arvista_session';
export const normalizeEmail = email => typeof email === 'string' ? email.trim().toLowerCase() : '';
export const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const validPassword = password => typeof password === 'string' && password.length >= 12 && password.length <= 128;
const newToken = () => randomBytes(32).toString('base64url');
export const tokenHash = token => createHash('sha256').update(token).digest('hex');
export async function hashPassword(password) {
  if (!validPassword(password)) throw new Error('Password must be 12–128 characters.');
  const salt = randomBytes(16);
  const key = await derive(password, salt, 32, COST);
  return 'scrypt-v1:' + salt.toString('hex') + ':' + key.toString('hex');
}
export async function checkPassword(password, hash) {
  if (typeof password !== 'string' || password.length > 128) return false;
  // Unknown users incur the same KDF cost; password hashes are never returned to clients.
  const parts = typeof hash === 'string' ? hash.split(':') : [];
  const valid = parts[0] === 'scrypt-v1' && /^[a-f0-9]{32}$/.test(parts[1] || '') && /^[a-f0-9]{64}$/.test(parts[2] || '');
  const salt = valid ? Buffer.from(parts[1], 'hex') : Buffer.alloc(16);
  const expected = valid ? Buffer.from(parts[2], 'hex') : Buffer.alloc(32);
  const key = await derive(password, salt, 32, COST);
  return valid && timingSafeEqual(key, expected);
}
export function newSession(db, userId) {
  const token = newToken();
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(tokenHash(token), userId, Date.now() + SESSION_SECONDS * 1000);
  return token;
}
export function cookie(token, secure, seconds = SESSION_SECONDS) {
  return COOKIE + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + seconds + (secure ? '; Secure' : '');
}
export function readToken(req) {
  const value = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}
export function currentUser(db, req) {
  const token = readToken(req);
  if (!token) return null;
  return db.prepare(`
    SELECT u.id,u.email,u.name,u.role FROM sessions s JOIN users u ON s.user_id=u.id
    WHERE s.token_hash=? AND s.expires_at>? AND u.password_hash IS NOT NULL
  `).get(tokenHash(token), Date.now()) || null;
}
export function issueInvite(db, userId) {
  const token = newToken();
  db.prepare('DELETE FROM invites WHERE user_id=?').run(userId);
  db.prepare('INSERT INTO invites VALUES (?,?,?)').run(tokenHash(token), userId, Date.now() + INVITE_SECONDS * 1000);
  return token;
}
export function publicUser(user) {
  return { id:user.id, name:user.name, email:user.email, role:user.role };
}
export function createId(){ return randomUUID(); }
