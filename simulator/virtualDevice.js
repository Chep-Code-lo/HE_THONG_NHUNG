const mqtt = require('mqtt');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');

const DEVICE_ID = process.env.DEVICE_ID || 'dev_8842';
const BROKER_URL = process.env.MQTT_URL || 'mqtt://127.0.0.1:1883';
const SECRET_KEY = process.env.SECRET_KEY || 'super-secret-iot-hmac-key-2026';
const HTTP_PORT = process.env.HTTP_PORT || 5050;

// Device State
let relayState = 'on'; // 'on' | 'off' (Relay / MOSFET switch)
let lastNonce = 0;
let simulatedFault = null; // 'over_current' | 'over_voltage' | 'under_voltage' | null

// Default Hardware Protection Thresholds (Stored in ESP32 NVS for INA219)
let localThresholds = {
  over_current_a: 0.040,
  over_voltage_v: 5.50,
  under_voltage_v: 4.50,
  trip_delay_ms: 200,
  over_power_w: 0.200
};

console.log(`[Simulator] Initializing Virtual ESP32 + INA219 I2C Current Sensor: ${DEVICE_ID}`);

// Connect to MQTT Broker
const client = mqtt.connect(BROKER_URL, {
  clientId: DEVICE_ID,
  clean: true,
  ...(process.env.MQTT_USERNAME ? { username: process.env.MQTT_USERNAME, password: process.env.MQTT_PASSWORD } : {}),
  will: {
    topic: `dev/${DEVICE_ID}/status`,
    payload: JSON.stringify({ status: 'offline', ts: Math.floor(Date.now() / 1000) }),
    qos: 1,
    retain: true
  }
});

function signPayload(payload, secretKey) {
  const canonicalString = `${payload.cmd}:${payload.state}:${payload.device_id}:${payload.nonce}:${payload.ts}`;
  return crypto.createHmac('sha256', secretKey).update(canonicalString).digest('hex');
}

client.on('connect', () => {
  console.log(`[Simulator] ${DEVICE_ID} (INA219) connected to MQTT Broker.`);

  // 1. Online status
  client.publish(`dev/${DEVICE_ID}/status`, JSON.stringify({ status: 'online', ts: Math.floor(Date.now() / 1000) }), { qos: 1, retain: true });

  // 2. Initial state
  client.publish(`dev/${DEVICE_ID}/state`, JSON.stringify({ relay: relayState, ts: Math.floor(Date.now() / 1000) }), { qos: 1, retain: true });

  // 3. Subscribe to signed commands
  client.subscribe(`dev/${DEVICE_ID}/cmd`, { qos: 1 }, (err) => {
    if (!err) client.publish(`dev/${DEVICE_ID}/config/request`, '{}');
  });
});

client.on('message', (topic, messageBuffer) => {
  if (topic === `dev/${DEVICE_ID}/cmd`) {
    handleIncomingCommand(messageBuffer);
  }
});

function handleIncomingCommand(buffer) {
  try {
    const payload = JSON.parse(buffer.toString());
    if (payload.device_id !== DEVICE_ID || !Number.isSafeInteger(payload.nonce) || !Number.isInteger(payload.ts) || typeof payload.state !== 'string' || !/^[a-f0-9]{64}$/.test(payload.sig || '')) return;

    const now = Math.floor(Date.now() / 1000);

    // Verify 1: Expiration (< 30s)
    if (Math.abs(now - payload.ts) > 30) {
      console.warn(`[Simulator] REJECTED: Command expired (> 30s)`);
      sendAck(payload.cmd, payload.nonce, 'ERROR_EXPIRED');
      return;
    }

    // Verify 2: Nonce anti-replay
    if (payload.nonce <= lastNonce) {
      console.warn(`[Simulator] REJECTED: Replay attack detected! Nonce ${payload.nonce} <= ${lastNonce}`);
      sendAck(payload.cmd, payload.nonce, 'ERROR_REPLAY_NONCE');
      return;
    }

    // Verify 3: HMAC-SHA256 signature
    const expectedSig = signPayload(payload, SECRET_KEY);
    if (payload.sig !== expectedSig) {
      console.warn(`[Simulator] REJECTED: Invalid HMAC signature!`);
      sendAck(payload.cmd, payload.nonce, 'ERROR_INVALID_SIG');
      return;
    }

    // Accepted!
    lastNonce = payload.nonce;

    if (payload.cmd === 'relay.set') {
      if (!['on', 'off'].includes(payload.state)) return sendAck(payload.cmd, payload.nonce, 'ERROR_STATE');
      relayState = payload.state;
      console.log(`[Simulator] INA219 DC Power switch: ${relayState.toUpperCase()}`);

      client.publish(`dev/${DEVICE_ID}/state`, JSON.stringify({ relay: relayState, ts: now }), { qos: 1, retain: true });
      sendAck(payload.cmd, payload.nonce, 'OK');
    } else if (payload.cmd === 'thresholds.set') {
      const c = JSON.parse(payload.state);
      if (
        Object.keys(c).length !== 5 ||
        !Number.isFinite(c.under_voltage_v) || c.under_voltage_v < 0.01 || c.under_voltage_v > 15.99 ||
        !Number.isFinite(c.over_voltage_v) || c.over_voltage_v < 0.02 || c.over_voltage_v > 16.0 ||
        c.under_voltage_v >= c.over_voltage_v ||
        !Number.isFinite(c.over_current_a) || c.over_current_a < .00001 || c.over_current_a > 3.2 ||
        !Number.isFinite(c.over_power_w) || c.over_power_w < .00001 || c.over_power_w > 83.2 ||
        !Number.isInteger(c.trip_delay_ms) || c.trip_delay_ms < 0 || c.trip_delay_ms > 5000
      ) return sendAck(payload.cmd, payload.nonce, 'ERROR_CONFIG');
      localThresholds = { ...localThresholds, ...c };
      sendAck(payload.cmd, payload.nonce, 'OK');
    } else sendAck(payload.cmd, payload.nonce, 'ERROR_COMMAND');
  } catch (err) {
    console.error(`[Simulator] Error handling command:`, err.message);
  }
}

function sendAck(cmd, nonce, status) {
  const ackPayload = {
    cmd,
    nonce,
    status,
    ts: Math.floor(Date.now() / 1000)
  };
  client.publish(`dev/${DEVICE_ID}/cmd/ack`, JSON.stringify(ackPayload), { qos: 1 });
}

// Local Protection Trip Logic
function tripRelay(reason, message, details) {
  relayState = 'off';
  console.warn(`⚠️ [TRIP TRIGGERED - INA219] ${reason}: ${message}`);

  const now = Math.floor(Date.now() / 1000);

  client.publish(`dev/${DEVICE_ID}/event`, JSON.stringify({
    type: reason,
    severity: 'CRITICAL',
    message,
    details,
    ts: now
  }), { qos: 1 });

  client.publish(`dev/${DEVICE_ID}/state`, JSON.stringify({ relay: 'off', ts: now }), { qos: 1, retain: true });
}

let faultSince = null;
let underVoltageWarningActive = false;
let lastPublish = 0;
let accumulatedKwh = 0, energyPreviousPower = 0, energyTime = Date.now();
// Telemetry Generation Loop (Every 2.5 seconds - INA219 I2C measurement)
setInterval(() => {
  const now = Date.now();
  accumulatedKwh += energyPreviousPower * (now - energyTime) / 3600000000;
  energyTime = now;
  // Local protection continues while MQTT reconnects.

  // DC 5V Bus Voltage with slight noise
  let v_bus = 5.0 + (Math.random() * 0.08 - 0.04); // ~4.96 - 5.04V
  let i = 0.0;
  let p = 0.0;
  let rssi = -61 + Math.floor(Math.random() * 4 - 2);

  if (relayState === 'on') {
    // Normal small LED load: around 20 - 30 mA
    i = 0.025 + (Math.random() * 0.008 - 0.004);

    // Apply Simulated Faults if triggered
    if (simulatedFault === 'over_current') {
      i = 0.050 + (Math.random() * 0.010); // Over current (> 40 mA)
    } else if (simulatedFault === 'over_voltage') {
      v_bus = 5.80 + (Math.random() * 0.10); // Over voltage (> 5.50V)
    } else if (simulatedFault === 'under_voltage') {
      v_bus = 4.00 + (Math.random() * 0.10); // Sụt áp nguồn DC (< 4.50V)
    }

    p = Math.round(v_bus * i * 100) / 100;

    // Under-voltage is a warning only: preserve the actual relay state and
    // publish a single edge-triggered event for the reports timeline.
    const underVoltage = v_bus < localThresholds.under_voltage_v;
    if (underVoltage && !underVoltageWarningActive) {
      client.publish(`dev/${DEVICE_ID}/event`, JSON.stringify({
        type: 'UNDER_VOLTAGE_WARNING',
        severity: 'WARNING',
        message: 'Sụt áp nguồn DC — relay vẫn duy trì ON',
        details: {
          voltage_v: Number(v_bus.toFixed(2)),
          threshold_v: localThresholds.under_voltage_v
        },
        ts: Math.floor(Date.now() / 1000)
      }), { qos: 1 });
    }
    underVoltageWarningActive = underVoltage;

    // Only over-voltage, over-current, and over-power trip the relay.
    let reason = null;
    if (i > localThresholds.over_current_a) reason = 'OVER_CURRENT_TRIP';
    else if (p > localThresholds.over_power_w) reason = 'OVER_POWER_TRIP';
    else if (v_bus > localThresholds.over_voltage_v) reason = 'OVER_VOLTAGE_TRIP';
    if (reason) {
      if (faultSince === null) faultSince = Date.now();
      if (Date.now() - faultSince >= localThresholds.trip_delay_ms) { tripRelay(reason, 'Mô phỏng ngắt bảo vệ tải DC', { current: i, voltage: v_bus, power: p }); faultSince = null; i = 0; p = 0; }
    } else faultSince = null;
  } else {
    // Relay is OFF
    i = 0.0;
    p = 0.0;
    underVoltageWarningActive = false;
  }

  energyPreviousPower = p;
  const telemetryPayload = {
    e: accumulatedKwh,
    ts: Math.floor(Date.now() / 1000),
    v: Number(v_bus.toFixed(2)),       // Bus Voltage (V)
    i: Number(i.toFixed(4)),           // Current (A)
    p: Number(p.toFixed(4)),           // Power (W)
    relay: relayState,
    rssi: rssi
  };

  if (client.connected && Date.now() - lastPublish >= 1000) {
    lastPublish = Date.now();
    client.publish(`dev/${DEVICE_ID}/telemetry`, JSON.stringify({ ...telemetryPayload, mode: 'simulator' }), { qos: 0 });
  }
}, 50);

// HTTP Test API for Simulator Control
const app = express();
app.use(cors());
app.use(express.json());

app.get('/status', (req, res) => {
  res.json({
    sensor: 'INA219',
    deviceId: DEVICE_ID,
    relayState,
    simulatedFault,
    lastNonce
  });
});

app.post('/fault', (req, res) => {
  const { type } = req.body;
  if (type === 'clear') {
    simulatedFault = null;
  } else {
    simulatedFault = type;
  }
  res.json({ success: true, simulatedFault });
});

app.post('/relay-manual', (req, res) => {
  const { state } = req.body;
  relayState = state === 'on' ? 'on' : 'off';
  simulatedFault = null;
  const now = Math.floor(Date.now() / 1000);
  client.publish(`dev/${DEVICE_ID}/state`, JSON.stringify({ relay: relayState, ts: now }), { qos: 1, retain: true });
  res.json({ success: true, relayState });
});

app.listen(HTTP_PORT, process.env.SIMULATOR_BIND || '127.0.0.1', () => {
  console.log(`[Simulator] INA219 HTTP Control listener on port ${HTTP_PORT}`);
});
