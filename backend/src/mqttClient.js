const mqtt = require('mqtt');
const db = require('./db');
const { createSignedCommand } = require('./security');
const { validateThresholds } = require('./thresholds');
const { formatEventMessage, formatEventType, getEventSeverity } = require('./eventPresentation');

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TELEMETRY_RETENTION_DAYS = 3650;

function getTelemetryRetentionDays(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+$/.test(text)) return 0;
  const days = Number(text);
  return Number.isSafeInteger(days) && days > 0 && days <= MAX_TELEMETRY_RETENTION_DAYS
    ? days
    : 0;
}

const telemetryRetentionDays = getTelemetryRetentionDays(process.env.TELEMETRY_RETENTION_DAYS);

class MqttEngine {
  constructor(url, broadcast) {
    this.brokerUrl = url;
    this.broadcast = broadcast || (() => {});
  }

  connect() {
    this.client = mqtt.connect(this.brokerUrl, {
      clientId: `guardian-backend-${process.pid}`,
      clean: true,
      reconnectPeriod: 3000,
      ...(process.env.MQTT_USERNAME ? { username: process.env.MQTT_USERNAME, password: process.env.MQTT_PASSWORD } : {})
    });
    this.client.on('connect', () => {
      this.client.subscribe([
        'dev/+/telemetry',
        'dev/+/event',
        'dev/+/state',
        'dev/+/status',
        'dev/+/cmd/ack',
        'dev/+/config/request'
      ], { qos: 1 });
    });
    this.client.on('error', (error) => console.error('[MQTT]', error.message));
    this.client.on('message', (topic, bytes) => {
      try {
        const data = JSON.parse(bytes.toString());
        this.handleMessage(topic, data).catch((error) => {
          console.error('[MQTT] Message handling failed:', error.message);
        });
      } catch (error) {
        console.error('[MQTT] Invalid message:', error.message);
      }
    });

    this.maintenanceTimer = setInterval(() => {
      this.runMaintenance().catch((error) => console.error('[MQTT] Maintenance failed:', error.message));
    }, 3000);
    this.maintenanceTimer.unref();

    if (telemetryRetentionDays > 0) {
      const prune = () => this.pruneTelemetry().catch((error) => {
        console.error('[Retention] Telemetry cleanup failed:', error.message);
      });
      prune();
      this.retentionTimer = setInterval(prune, DAY_MS);
      this.retentionTimer.unref();
    }
  }

  async runMaintenance() {
    const stale = await db.many(
      "SELECT id FROM devices WHERE status = 'online' AND last_seen_at < $1",
      [Date.now() - 15000]
    );
    for (const device of stale) {
      await db.query("UPDATE devices SET status = 'offline' WHERE id = $1", [device.id]);
      this.broadcast({ type: 'DEVICE_STATUS', deviceId: device.id, status: 'offline' });
    }

    const expired = await db.many(
      "SELECT * FROM commands WHERE result = 'PENDING' AND issued_at < $1",
      [Date.now() - 30000]
    );
    for (const command of expired) {
      await db.query("UPDATE commands SET result = 'TIMEOUT' WHERE id = $1", [command.id]);
      this.broadcast({
        type: 'CMD_ACK',
        deviceId: command.device_id,
        data: { cmd: command.cmd.split(':')[0], nonce: command.nonce, status: 'TIMEOUT' }
      });
    }
  }

  async pruneTelemetry() {
    const removed = await db.pruneTelemetryBefore(Date.now() - telemetryRetentionDays * DAY_MS);
    if (removed > 0) console.log(`[Retention] Removed ${removed} expired telemetry rows`);
  }

  async sendCommand(device, cmd, state) {
    if (!this.client?.connected) throw new Error('MQTT chưa kết nối');
    if (device.status !== 'online' || Date.now() - Number(device.last_seen_at || 0) > 15000) {
      throw new Error('Thiết bị đang offline');
    }

    const command = await db.transaction(async (tx) => {
      // Commands for a device need strictly increasing nonces. A transaction-
      // scoped advisory lock avoids a race between simultaneous HTTP requests.
      await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [device.id]);
      const priorRow = await tx.one('SELECT COALESCE(MAX(nonce), 0) AS n FROM commands WHERE device_id = $1', [device.id]);
      const prior = Number(priorRow?.n || 0);
      const payload = createSignedCommand(device.id, cmd, state, device.secret_key, prior);
      const id = `cmd_${payload.nonce}`;
      await tx.query(
        'INSERT INTO commands (id, device_id, cmd, nonce, issued_at, result) VALUES ($1, $2, $3, $4, $5, $6)',
        [id, device.id, `${cmd}:${state}`, payload.nonce, Date.now(), 'PENDING']
      );
      return { id, payload };
    });

    try {
      await new Promise((resolve, reject) => {
        this.client.publish(`dev/${device.id}/cmd`, JSON.stringify(command.payload), { qos: 1, retain: false }, (error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    } catch (error) {
      await db.query("UPDATE commands SET result = 'SEND_FAILED' WHERE id = $1", [command.id]);
      throw error;
    }

    await db.query(
      'INSERT INTO audit_log (ts, actor_id, action, target, metadata) VALUES ($1, $2, $3, $4, $5)',
      [Date.now(), 'system', cmd, device.id, JSON.stringify({ nonce: command.payload.nonce, state })]
    );
    return {
      id: command.id,
      nonce: command.payload.nonce,
      cmd,
      ts: command.payload.ts
    };
  }

  async handleMessage(topic, data) {
    const match = /^dev\/([^/]+)\/(telemetry|event|state|status|cmd\/ack|config\/request)$/.exec(topic);
    if (!match || !data || typeof data !== 'object' || Array.isArray(data)) return;

    const [, id, type] = match;
    const device = await db.one('SELECT * FROM devices WHERE id = $1', [id]);
    if (!device) return;

    const now = Date.now();
    const sourceTs = Number(data.ts);
    const ts = sourceTs > 1e10 ? sourceTs : sourceTs * 1000;
    const timestamp = Number.isFinite(ts) && Math.abs(ts - now) < 60000 ? ts : now;

    if (type === 'config/request') {
      const thresholds = await db.one('SELECT * FROM thresholds WHERE device_id = $1', [id]);
      if (thresholds) {
        const config = validateThresholds({
          under_voltage_v: thresholds.under_voltage_v,
          over_voltage_v: thresholds.over_voltage_v,
          over_current_a: thresholds.over_current_a,
          over_power_w: thresholds.over_power_w,
          trip_delay_ms: thresholds.trip_delay_ms
        });
        this.sendCommand(device, 'thresholds.set', JSON.stringify(config)).catch((error) => {
          console.error('[Config]', error.message);
        });
      }
      return;
    }

    if (type === 'telemetry') {
      if (!['v', 'i', 'p', 'rssi'].every((key) => typeof data[key] === 'number' && Number.isFinite(data[key]))) return;
      if (data.e !== undefined && (typeof data.e !== 'number' || !Number.isFinite(data.e) || data.e < 0)) return;

      const { v_shunt, ...visible } = data;
      const telemetry = await db.transaction(async (tx) => {
        const prior = await tx.one(
          'SELECT energy_kwh FROM telemetry WHERE device_id = $1 ORDER BY ts DESC, id DESC LIMIT 1',
          [id]
        );
        const energyOffset = Number(device.energy_offset_kwh ?? 0);
        const energy = data.e === undefined
          ? prior?.energy_kwh ?? 0
          : data.e + (Number.isFinite(energyOffset) ? energyOffset : 0);
        const row = {
          ...visible,
          ts: timestamp,
          voltage: data.v,
          current: data.i,
          power: data.p,
          e: energy,
          energy_kwh: energy
        };
        await tx.query(`
          INSERT INTO telemetry (device_id, ts, voltage, v_shunt, current, power, pf, freq, energy_kwh, temp, leak, relay, rssi)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        `, [id, timestamp, row.v, 0, row.i, row.p, 1, 0, row.e, 0, 0, row.relay, row.rssi]);
        await tx.query(
          "UPDATE devices SET status = 'online', relay_state = $1, last_seen_at = $2 WHERE id = $3",
          [row.relay, now, id]
        );
        return row;
      });
      this.broadcast({ type: 'TELEMETRY', deviceId: id, data: telemetry });
      return;
    }

    if (type === 'status') {
      if (!['online', 'offline'].includes(data.status)) return;
      await db.query('UPDATE devices SET status = $1, last_seen_at = $2 WHERE id = $3', [data.status, now, id]);
      this.broadcast({ type: 'DEVICE_STATUS', deviceId: id, status: data.status });
      return;
    }

    if (type === 'state') {
      if (!['on', 'off'].includes(data.relay)) return;
      await db.query('UPDATE devices SET relay_state = $1, last_seen_at = $2 WHERE id = $3', [data.relay, now, id]);
      this.broadcast({ type: 'STATE_CHANGE', deviceId: id, relayState: data.relay });
      return;
    }

    if (type === 'event') {
      const eventType = String(data.type || 'TRIP');
      const severity = getEventSeverity(data.severity || 'CRITICAL', eventType);
      const message = formatEventMessage(data.message || 'Thiết bị đã ngắt bảo vệ', eventType);
      const event = {
        ts: timestamp,
        type: eventType,
        severity,
        message,
        display_type: formatEventType(eventType),
        display_message: message,
        display_severity: severity
      };
      await db.query(
        'INSERT INTO events (device_id, ts, type, severity, message, payload) VALUES ($1, $2, $3, $4, $5, $6)',
        [id, event.ts, event.type, event.severity, event.message, JSON.stringify(data)]
      );
      this.broadcast({ type: 'EVENT', deviceId: id, data: event });
      return;
    }

    if (type !== 'cmd/ack' || !Number.isSafeInteger(data.nonce) || typeof data.status !== 'string') return;

    const update = await db.transaction(async (tx) => {
      const command = await tx.one(
        "SELECT * FROM commands WHERE device_id = $1 AND nonce = $2 AND result = 'PENDING' FOR UPDATE",
        [id, data.nonce]
      );
      if (!command || data.cmd !== command.cmd.split(':')[0]) return null;

      let thresholds;
      if (data.status === 'OK' && command.cmd.startsWith('thresholds.set:')) {
        const newer = await tx.one(`
          SELECT 1 FROM commands
          WHERE device_id = $1 AND nonce > $2 AND cmd LIKE 'thresholds.set:%' AND result = 'OK'
          LIMIT 1
        `, [id, data.nonce]);
        if (!newer) {
          const config = validateThresholds(JSON.parse(command.cmd.slice('thresholds.set:'.length)));
          await tx.query(`
            UPDATE thresholds
            SET under_voltage_v = $1, over_voltage_v = $2, over_current_a = $3,
                over_power_w = $4, trip_delay_ms = $5, updated_at = $6
            WHERE device_id = $7
          `, [
            config.under_voltage_v,
            config.over_voltage_v,
            config.over_current_a,
            config.over_power_w,
            config.trip_delay_ms,
            now,
            id
          ]);
          thresholds = await tx.one('SELECT * FROM thresholds WHERE device_id = $1', [id]);
        }
      }

      await tx.query('UPDATE commands SET acked_at = $1, result = $2 WHERE id = $3', [now, data.status.slice(0, 80), command.id]);
      return { thresholds };
    });

    if (!update) return;
    if (update.thresholds) {
      this.broadcast({ type: 'THRESHOLDS_UPDATED', deviceId: id, thresholds: update.thresholds });
    }
    this.broadcast({ type: 'CMD_ACK', deviceId: id, data });
  }
}

module.exports = MqttEngine;
