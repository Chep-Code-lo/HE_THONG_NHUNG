const crypto = require('crypto');
const sessions = new Map();
const attempts = new Map();
const production = process.env.NODE_ENV === 'production';
const adminPassword = process.env.ADMIN_PASSWORD || (production ? null : 'admin123');

if (production && !adminPassword) {
  throw new Error('ADMIN_PASSWORD must be configured in production');
}

function safeEqual(a, b) { return crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest()); }
function session(req) {
  const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('pg_session='))?.slice(11);
  const entry = sessions.get(token);
  if (!entry || entry.expires < Date.now()) { sessions.delete(token); return null; }
  return entry.user;
}
function login(req, res) {
  const key = req.ip;
  const attempt = attempts.get(key) || { count: 0, until: Date.now() + 60000 };
  if (attempt.until < Date.now()) { attempt.count = 0; attempt.until = Date.now() + 60000; }
  attempts.set(key, attempt);
  if (++attempt.count > 15) return res.status(429).json({ error: 'Thử lại sau một phút' });
  const { username, password } = req.body;
  const admin = username === 'admin' && Boolean(adminPassword) && safeEqual(password, adminPassword);
  if (!admin) return res.status(401).json({ error: 'Sai tài khoản hoặc mật khẩu' });
  const user = { username: 'admin', name: 'Quản trị viên', role: 'admin' };
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { user, expires: Date.now() + 8 * 3600000 });
  res.cookie('pg_session', token, { httpOnly: true, sameSite: 'strict', secure: req.secure || req.headers['x-forwarded-proto'] === 'https', maxAge: 8 * 3600000, path: '/' });
  return res.json({ success: true, user });
}
function logout(req, res) {
  const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('pg_session='))?.slice(11);
  sessions.delete(token); res.clearCookie('pg_session', { path: '/' }); res.json({ success: true });
}
function requireAuth(req, res, next) {
  req.user = session(req);
  if (!req.user) return res.status(401).json({ error: 'Phiên đăng nhập hết hạn' });
  next();
}
setInterval(() => {
  for (const [key, entry] of sessions) if (entry.expires < Date.now()) sessions.delete(key);
  for (const [key, entry] of attempts) if (entry.until < Date.now()) attempts.delete(key);
}, 60000).unref();
module.exports = { login, logout, requireAuth, session };
