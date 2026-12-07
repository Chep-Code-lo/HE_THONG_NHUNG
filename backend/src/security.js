const crypto = require('crypto');
const nonceStore = new Map();
function signPayload(p, key) {
  return crypto.createHmac('sha256', key).update(`${p.cmd}:${p.state}:${p.device_id}:${p.nonce}:${p.ts}`).digest('hex');
}
function createSignedCommand(deviceId, cmd, state, key, floor = 0) {
  const nonce = Math.max(Date.now() * 1000, (nonceStore.get(deviceId) || 0) + 1, floor + 1);
  nonceStore.set(deviceId, nonce);
  const p = { cmd, state, device_id: deviceId, nonce, ts: Math.floor(Date.now() / 1000) };
  p.sig = signPayload(p, key);
  return p;
}
function verifySignedCommand(p, key, lastNonce = 0) {
  if (!p || typeof p.cmd !== 'string' || typeof p.state !== 'string' || typeof p.device_id !== 'string' ||
      !Number.isSafeInteger(p.nonce) || !Number.isInteger(p.ts) || typeof p.sig !== 'string' || !/^[a-f0-9]{64}$/i.test(p.sig))
    return { valid: false, reason: 'Malformed command' };
  if (Math.abs(Date.now() / 1000 - p.ts) > 30) return { valid: false, reason: 'Expired command' };
  if (p.nonce <= lastNonce) return { valid: false, reason: 'Replay rejected' };
  if (!crypto.timingSafeEqual(Buffer.from(p.sig, 'hex'), Buffer.from(signPayload(p, key), 'hex')))
    return { valid: false, reason: 'Signature mismatch' };
  return { valid: true };
}
module.exports = { signPayload, createSignedCommand, verifySignedCommand };
