import {createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';
import {promisify} from 'node:util';
import {db, readSetting, writeSetting} from './db.mjs';
import {email, fail} from './validate.mjs';

const derive = promisify(scrypt);
const production = process.env.NODE_ENV === 'production';
const digest = value => createHash('sha256').update(value).digest('hex');
const equal = (left, right) => left.length === right.length && timingSafeEqual(left, right);
const minute = 60_000;
export const SESSION_IDLE_MS = 30 * minute;
const absoluteLifetime = 12 * 60 * minute;

export function origins(port) {
  const configured = (process.env.APP_ORIGIN || 'http://localhost:' + port).split(',')
    .map(x => x.trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '')).filter(Boolean);
  const allowed = new Set();
  for (const value of configured) {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
        (url.protocol !== 'https:' && (production || url.protocol !== 'http:'))) {
      throw Error('Set APP_ORIGIN to a list of exact origins. HTTPS is required in production.');
    }
    allowed.add(url.origin);
  }
  if (!allowed.size) throw Error('Set APP_ORIGIN before starting the server.');
  // Never derive an allowed origin from Host or forwarded request headers.
  const aliases = ['https://srrejvi.com', 'https://www.srrejvi.com', 'https://rejvi-portfolio-admin-complete.onrender.com'];
  if (production && aliases.some(alias => allowed.has(alias))) aliases.forEach(alias => allowed.add(alias));
  if (!production && !process.env.APP_ORIGIN) allowed.add('http://127.0.0.1:' + port);
  return allowed;
}

export function clientAddress(req) {
  // Only opt in when a trusted edge appends or overwrites this value.
  if (process.env.TRUST_PROXY === '1') {
    const last = String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim();
    if (isIP(last)) return last;
  }
  return req.socket.remoteAddress || 'unknown';
}

// Limit process memory before parsing bodies, scrypt, or cloning a storage draft.
const buckets = new Map();
let sweepAt = 0;
export function throttle(key, max, interval) {
  const now = Date.now();
  if (now >= sweepAt) {
    for (const [label, entry] of buckets) if (entry.until <= now) buckets.delete(label);
    sweepAt = now + 15_000;
  }
  let entry = buckets.get(key);
  if (!entry || entry.until <= now) {
    if (!entry && buckets.size >= 8192) fail(429, 'Too many requests. Please retry shortly.');
    entry = {count:0, until:now + interval};
    buckets.set(key, entry);
  }
  if (++entry.count > max) {
    const error = Object.assign(Error('Too many attempts. Please try again later.'), {
      status:429, retryAfter:Math.max(1, Math.ceil((entry.until - now) / 1000))
    });
    throw error;
  }
}

const slots = {read:0, write:0, metrics:0, admin:0, login:0, verify:0, translate:0};
const capacity = {read:96, write:12, metrics:8, admin:18, login:2, verify:1, translate:2};
export function reserve(path, mutation, ip, token) {
  if (path === '/api/health' && !mutation) return () => {};
  const admin = path.startsWith('/api/admin/');
  const login = path === '/api/login';
  const sensitive = admin && mutation && /^\/api\/admin\/(?:password|account|security)(?:\/|$)/.test(path);
  const metrics = path === '/api/visit' || path === '/api/metrics';
  // A busy public page behind a shared proxy should not lock out its owner.
  // Admin sessions have already passed server-side token and CSRF validation.
  if (admin) {
    throttle('session:' + digest(token), 240, minute);
  } else if (login && mutation) {
    throttle('login:' + ip, 10, 15 * minute);
    throttle('logins', 35, minute);
  } else if (metrics) {
    throttle('metrics:' + ip, 100, minute);
    throttle('metrics', 2400, minute);
  } else if (path.startsWith('/api/')) {
    throttle('api:' + ip, 180, minute);
    if (mutation) {
      throttle('public:' + ip, 50, minute);
      throttle('writes', 250, minute);
    }
  }
  const group = login && mutation ? 'login' : sensitive ? 'verify' : admin ? 'admin' :
    metrics ? 'metrics' : path === '/api/translate' ? 'translate' : mutation ? 'write' : 'read';
  if (slots[group] >= capacity[group]) fail(503, 'The server is busy. Please retry shortly.');
  slots[group]++;
  return () => { slots[group]--; };
}

export function getSession(token) {
  if (!token) return null;
  // Legacy random tokens continue to work until their original idle expiry.
  if (!/^[a-f0-9]{64}$/.test(token)) {
    if (!/^v2\.\d{13}\.[a-f0-9]{64}$/.test(token) || Date.now() >= Number(token.split('.')[1]) + absoluteLifetime) return null;
  }
  return db.prepare('SELECT * FROM sessions WHERE token=? AND expires>?').get(digest(token), Date.now());
}
export function verifySession(session, req, mutation) {
  if (!session || (mutation && req.headers['x-csrf-token'] !== session.csrf)) {
    throttle('rejected:' + clientAddress(req), 90, minute);
    if (!session) fail(401, 'Please sign in.');
    fail(403, 'Session verification failed. Reload and retry.');
  }
}
export function sessionCookie(res, token = '') {
  res.setHeader('Set-Cookie', 'session=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
    (token ? 1800 : 0) + (production ? '; Secure' : ''));
}

function device(headers) {
  const ua = String(headers['user-agent'] || '');
  const platform = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' :
    /Windows/i.test(ua) ? 'Windows' : /Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : '';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' :
    /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return platform ? browser + ' on ' + platform : browser;
}
const rejected = [];
const eventEntry = (req, event) => ({at:new Date().toISOString(), event, device:device(req.headers)});
function record(req, event) {
  const history = readSetting('security.log', []);
  writeSetting('security.log', [eventEntry(req, event), ...history].slice(0, 30));
}
function reject(req, login, message) {
  // An unauthenticated request must not trigger a cloud write.
  rejected.unshift(eventEntry(req, login ? 'Sign-in rejected' : 'Verification rejected'));
  rejected.length = Math.min(10, rejected.length);
  fail(login ? 401 : 400, message);
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function encodeSecret(bytes) {
  let value = 0, bits = 0, result = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) result += alphabet[(value >>> (bits -= 5)) & 31];
  }
  if (bits) result += alphabet[(value << (5 - bits)) & 31];
  return result;
}
// RFC 6238, SHA-1 / 6 digits / 30 seconds, allowing one step of clock drift.
function verifyOTP(secret, input, previous = -1) {
  if (typeof input !== 'string' || !/^\d{6}$/.test(input.trim())) return -1;
  const step = Math.floor(Date.now() / 30_000);
  for (const index of [step, step - 1, step + 1]) {
    if (index <= previous) continue;
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(index));
    const h = createHmac('sha1', secret).update(counter).digest();
    const number = (h.readUInt32BE(h.at(-1) & 15) & 0x7fffffff) % 1_000_000;
    if (equal(Buffer.from(String(number).padStart(6, '0')), Buffer.from(input.trim()))) return index;
  }
  return -1;
}
function seal(secret, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([iv, cipher.update(secret), cipher.final(), cipher.getAuthTag()]).toString('base64');
}
function open(sealed, key) {
  const bytes = Buffer.from(sealed, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  cipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]);
}
function mfaState() {
  const value = readSetting('security.mfa', null);
  if (value !== null && !(value?.sealed && Number.isSafeInteger(value.step) && Array.isArray(value.hashes))) {
    fail(503, 'Verification unavailable. Please check account settings on the server.');
  }
  return value;
}
function consume(mfa, input, key, req, login) {
  const code = typeof input === 'string' ? input.replace(/[\s-]/g, '').toUpperCase() : '';
  if (!code) fail(login ? 401 : 400, 'Enter your authenticator or recovery code.');
  if (/^[A-F0-9]{24}$/.test(code)) {
    const hash = digest(code);
    if (mfa.hashes.includes(hash)) return {...mfa, hashes:mfa.hashes.filter(x => x !== hash)};
  } else if (/^\d{6}$/.test(code)) {
    const step = verifyOTP(open(mfa.sealed, key), code, mfa.step);
    if (step >= 0) return {...mfa, step};
  }
  reject(req, login, 'Code invalid or already used. Enter a fresh code.');
}
const pending = new Map();
function revokeOthers(session) {
  db.exec('DELETE FROM sessions');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(session.token, session.csrf, session.expires);
  pending.clear();
}
const owner = () => db.prepare('SELECT * FROM admin WHERE id=1').get();
const passwordValid = value => typeof value === 'string' && value.length > 0 && value.length <= 200;

// All changes after scrypt run synchronously in one SQLite transaction or the
// existing private cloud draft. The route only emits a cookie after persistence.
function atomic(operation) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export async function handleSecurity({path, req, res, readBody, send, auth, session, token, ip, limit}) {
  const login = path === '/api/login' && req.method === 'POST';
  const account = path === '/api/admin/account' && req.method === 'PUT';
  const password = path === '/api/admin/password' && req.method === 'PUT';
  const logout = path === '/api/admin/logout' && req.method === 'POST';
  const status = path === '/api/admin/security' && req.method === 'GET';
  const action = req.method === 'POST' && path.match(/^\/api\/admin\/security\/(enroll|confirm|disable|revoke)$/)?.[1];
  if (!login && !account && !password && !logout && !status && !action) return false;
  if (!login) auth();
  if (status) {
    const mfa = mfaState();
    const history = [...rejected, ...readSetting('security.log', [])].sort((a,b) => b.at.localeCompare(a.at)).slice(0, 30);
    send(200, {mfa:Boolean(mfa), remaining:mfa?.hashes.length || 0, history});
    return true;
  }
  if (logout) {
    atomic(() => {
      db.prepare('DELETE FROM sessions WHERE token=?').run(session.token);
      pending.delete(session.token);
      record(req, 'Signed out');
    });
    sessionCookie(res);
    send(200, {ok:true});
    return true;
  }
  if (login) {
    limit('login:' + digest(ip), 10, 15 * minute);
    limit('login:global', 200, 15 * minute);
  } else {
    throttle('verify:' + ip, 15, 15 * minute);
    limit('verify:' + digest(ip), 15, 15 * minute);
  }
  const body = await readBody(req);
  const admin = owner();
  if (!admin) fail(503, 'Administrator setup is incomplete.');
  const current = password ? body.current : body.password;
  if (!passwordValid(current) || (login && typeof body.email !== 'string')) fail(400, 'Invalid credentials.');
  if (account && !email(body.email)) fail(400, 'Enter a valid email address.');
  if (password && (!passwordValid(body.password) || body.password.length < 12)) fail(400, 'Use a new password of 12–200 characters.');
  // scrypt output is prefix-compatible with the original 64-byte password
  // verifier. The additional 32 bytes used to encrypt MFA are never persisted.
  const material = await derive(current, admin.salt, 96);
  if (!equal(material.subarray(0, 64), Buffer.from(admin.hash, 'hex')) ||
      (login && body.email.trim().toLowerCase() !== admin.email)) {
    reject(req, login, login ? 'Email or password is incorrect.' : 'Current password is incorrect.');
  }
  const key = material.subarray(64);
  const salt = password ? randomBytes(24).toString('hex') : null;
  const next = password ? await derive(body.password, salt, 96) : null;
  const result = atomic(() => {
    // SQLite requests can overlap while hashing. Recheck credentials and
    // session after every await, then verify and consume codes atomically.
    const latest = owner();
    if (latest?.hash !== admin.hash || latest.email !== admin.email) fail(409, 'Account changed. Please sign in again.');
    if (!login) verifySession(getSession(token), req, true);
    const mfa = mfaState();
    if (action === 'revoke') {
      revokeOthers(session);
      record(req, 'Other sessions signed out');
      return {ok:true};
    }
    if (action === 'enroll' || action === 'confirm') {
      if (mfa) fail(409, 'Two-step verification is already enabled.');
      for (const [id, entry] of pending) if (entry.until <= Date.now()) pending.delete(id);
      if (action === 'enroll') {
        if (pending.size >= 16 && !pending.has(session.token)) fail(429, 'Please retry enrollment later.');
        const bytes = randomBytes(20), secret = encodeSecret(bytes), until = Date.now() + 10 * minute;
        pending.set(session.token, {sealed:seal(bytes, key), until});
        const uri = 'otpauth://totp/Portfolio%20Studio:' + encodeURIComponent(admin.email) +
          '?secret=' + secret + '&issuer=Portfolio%20Studio&algorithm=SHA1&digits=6&period=30';
        return {secret, uri, expiresAt:new Date(until).toISOString()};
      }
      const entry = pending.get(session.token);
      if (!entry) fail(400, 'Start setup again to get a new key.');
      const step = verifyOTP(open(entry.sealed, key), body.code);
      if (step < 0) reject(req, false, 'Enter a fresh six-digit code to finish setup.');
      const codes = Array.from({length:8}, () => randomBytes(12).toString('hex').toUpperCase().match(/.{4}/g).join('-'));
      writeSetting('security.mfa', {sealed:entry.sealed, step, hashes:codes.map(code => digest(code.replaceAll('-', '')))});
      revokeOthers(session);
      record(req, 'Two-step verification enabled');
      return {codes};
    }
    if (action === 'disable' && !mfa) fail(409, 'Two-step verification is already off.');
    if (mfa) {
      const updated = consume(mfa, body.code, key, req, login);
      if (next) updated.sealed = seal(open(mfa.sealed, key), next.subarray(64));
      writeSetting('security.mfa', action === 'disable' ? null : updated);
      if (updated.hashes.length < mfa.hashes.length) record(req, 'Recovery code used');
    }
    if (login) {
      const value = 'v2.' + Date.now() + '.' + randomBytes(32).toString('hex');
      const csrf = randomBytes(24).toString('hex');
      db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(value), csrf, Date.now() + SESSION_IDLE_MS);
      record(req, 'Signed in');
      sessionCookie(res, value);
      return {csrf, email:admin.email, timeoutMinutes:30};
    }
    if (password) {
      db.prepare('UPDATE admin SET salt=?,hash=?').run(salt, next.subarray(0, 64).toString('hex'));
      db.exec('DELETE FROM sessions');
      pending.clear();
      sessionCookie(res);
      record(req, 'Password changed');
    } else {
      if (account) db.prepare('UPDATE admin SET email=? WHERE id=1').run(body.email.trim().toLowerCase());
      revokeOthers(session);
      record(req, account ? 'Login email changed' : 'Two-step verification disabled');
    }
    return {ok:true};
  });
  send(200, result);
  return true;
}
