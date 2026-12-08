/**
 * Phase 5 security middleware (SRS section 10).
 *  - requestId:     every request gets an X-Request-Id (kept from the proxy if present) for traceable logs.
 *  - forceHttps:    behind a reverse proxy in production, redirect http -> https.
 *  - loginLimiter:  brute-force protection for POST /api/auth/login.
 */
import crypto from 'node:crypto';
import env from '../config/env.js';

export const requestId = (req, res, next) => {
  const incoming = req.get('X-Request-Id');
  req.id = incoming && /^[\w.-]{8,100}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.set('X-Request-Id', req.id);
  next();
};

export const forceHttps = (req, res, next) => {
  if (!env.security.forceHttps || req.secure || req.path === '/api/health') return next();
  return res.redirect(308, `https://${req.get('host')}${req.originalUrl}`);
};

// ------------------------------------------------------------ login limiter

/**
 * In-memory sliding window, keyed by IP + email and by IP alone.
 * Failed logins (401) count; a successful login clears the email key.
 * With several API instances, put the same limit on the reverse proxy too.
 */
const attempts = new Map(); // key -> [timestamps]

const prune = (list, windowMs) => {
  const cutoff = Date.now() - windowMs;
  while (list.length && list[0] < cutoff) list.shift();
  return list;
};

const keysFor = (req) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  return { pair: `pair:${req.ip}:${email}`, ip: `ip:${req.ip}` };
};

export const loginLimiter = (req, res, next) => {
  const windowMs = env.security.loginWindowMinutes * 60000;
  const max = env.security.loginMaxAttempts;
  const ipMax = max * 4; // many different emails from one address
  const { pair, ip } = keysFor(req);

  const pairList = prune(attempts.get(pair) || [], windowMs);
  const ipList = prune(attempts.get(ip) || [], windowMs);
  if (pairList.length >= max || ipList.length >= ipMax) {
    const oldest = (pairList.length >= max ? pairList : ipList)[0];
    const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - Date.now()) / 1000));
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({
      success: false,
      message: `Too many failed login attempts. Try again in ${Math.ceil(retryAfter / 60)} minute(s).`,
    });
  }

  res.on('finish', () => {
    if (res.statusCode === 401) {
      attempts.set(pair, [...pairList, Date.now()]);
      attempts.set(ip, [...ipList, Date.now()]);
    } else if (res.statusCode < 300) {
      attempts.delete(pair);
    }
  });
  return next();
};

// Keep memory bounded.
setInterval(() => {
  const windowMs = env.security.loginWindowMinutes * 60000;
  for (const [k, list] of attempts) if (!prune(list, windowMs).length) attempts.delete(k);
}, 60000).unref();

/** For tests. */
export const _resetLoginLimiter = () => attempts.clear();
