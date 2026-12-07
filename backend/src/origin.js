// Explicit public origins support reverse proxies which rewrite the Host header.
// Never trust a client-supplied X-Forwarded-Host as authorization.
const configured = process.env.ALLOWED_ORIGINS || 'https://es.hackerlo.online';
const allowed = new Set(configured.split(',').map(s => s.trim()).filter(Boolean));
function isAllowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const url = new URL(origin);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) return false;
    return allowed.has(url.origin) || url.host === req.headers.host;
  } catch { return false; }
}
module.exports = { isAllowedOrigin };
