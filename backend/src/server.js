const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const XLSX = require('xlsx');
const db = require('./db');
const { calculateEvnBill } = require('./evnBilling');
const MqttEngine = require('./mqttClient');
const { presentEvent } = require('./eventPresentation');

const auth = require('./auth');
const { isAllowedOrigin } = require('./origin');
const { validateThresholds } = require('./thresholds');

const publicDevice = ({ secret_key, ...device }) => device;
const app = express();

// Production traffic reaches this service through Caddy. Trust exactly that
// first proxy so login rate limits use the client address rather than 127.0.0.1.
app.set('trust proxy', 1);
app.use((req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isAllowedOrigin(req)) {
    return res.status(403).json({ error: 'Origin không hợp lệ' });
  }
  next();
});
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/ws' || !auth.session(req) || !isAllowedOrigin(req)) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.authRequest = req;
    wss.emit('connection', ws);
  });
});

const wsClients = new Set();

function serializeTelemetryRow(row) {
  if (!row) return null;
  const { v_shunt, ...visible } = row;
  return {
    ...visible,
    v: row.v ?? row.voltage ?? 0,
    i: row.i ?? row.current ?? 0,
    p: row.p ?? row.power ?? 0,
    e: row.e ?? row.energy_kwh ?? 0,
    pf: row.pf ?? 1,
    f: row.f ?? row.freq ?? 0,
    t: row.t ?? row.temp ?? 0,
    leak: row.leak ?? 0
  };
}

async function sendInitialState(ws) {
  try {
    const devices = await db.many('SELECT * FROM devices');
    const enriched = await Promise.all(devices.map(async (device) => {
      const latestTelemetry = await db.one(
        'SELECT * FROM telemetry WHERE device_id = $1 ORDER BY ts DESC, id DESC LIMIT 1',
        [device.id]
      );
      return {
        ...publicDevice(device),
        latest_telemetry: serializeTelemetryRow(latestTelemetry)
      };
    }));
    ws.send(JSON.stringify({ type: 'INIT_STATE', devices: enriched }));
  } catch (error) {
    console.error('[WS] Error sending initial state:', error.message);
  }
}

wss.on('connection', (ws) => {
  wsClients.add(ws);
  console.log(`[WS] Client connected. Total clients: ${wsClients.size}`);
  sendInitialState(ws);

  ws.on('close', () => wsClients.delete(ws));
  ws.on('error', (error) => console.error('[WS] Client error:', error.message));
});

function broadcastToWs(messageObj) {
  const serialized = JSON.stringify(messageObj);
  for (const client of wsClients) {
    if (!auth.session(client.authRequest)) {
      client.close(1008);
      continue;
    }
    if (client.readyState === 1) client.send(serialized);
  }
}

const mqttEngine = new MqttEngine(process.env.MQTT_URL || 'mqtt://127.0.0.1:1883', broadcastToWs);

// ---------------- AUTHENTICATION & HEALTH ----------------
app.post('/api/auth/login', auth.login);
app.post('/api/auth/logout', auth.logout);
app.get('/api/health', async (req, res) => {
  try {
    await db.healthcheck();
    res.json({ status: 'ok', timestamp: Date.now(), uptime: process.uptime(), wsClients: wsClients.size });
  } catch (error) {
    console.error('[Health] Database check failed:', error.message);
    res.status(503).json({ status: 'error' });
  }
});

app.use('/api', auth.requireAuth);
app.get('/api/auth/me', (req, res) => res.json(req.user));

// ---------------- DEVICE & MONITORING APIS ----------------
app.get('/api/devices', async (req, res) => {
  try {
    const devices = await db.many('SELECT * FROM devices');
    const result = await Promise.all(devices.map(async (device) => {
      const [latestTelemetry, thresholds] = await Promise.all([
        db.one('SELECT * FROM telemetry WHERE device_id = $1 ORDER BY ts DESC, id DESC LIMIT 1', [device.id]),
        db.one('SELECT * FROM thresholds WHERE device_id = $1', [device.id])
      ]);
      return {
        ...publicDevice(device),
        latest_telemetry: serializeTelemetryRow(latestTelemetry),
        thresholds: thresholds || null
      };
    }));
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/devices/:id', async (req, res) => {
  try {
    const device = await db.one('SELECT * FROM devices WHERE id = $1', [req.params.id]);
    if (!device) return res.status(404).json({ error: 'Không tìm thấy thiết bị' });

    const [thresholds, latest] = await Promise.all([
      db.one('SELECT * FROM thresholds WHERE device_id = $1', [req.params.id]),
      db.one('SELECT * FROM telemetry WHERE device_id = $1 ORDER BY ts DESC, id DESC LIMIT 1', [req.params.id])
    ]);
    res.json({
      ...publicDevice(device),
      thresholds: thresholds || {},
      latest_telemetry: serializeTelemetryRow(latest)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/devices/:id/telemetry/recent', async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(Math.trunc(Number(req.query.limit)) || 40, 300));
    const rows = await db.many(`
      SELECT * FROM telemetry
      WHERE device_id = $1
      ORDER BY ts DESC, id DESC
      LIMIT $2
    `, [req.params.id, limit]);
    res.json(rows.reverse().map(serializeTelemetryRow));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/devices/:id/billing', async (req, res) => {
  try {
    const latest = await db.one(
      'SELECT energy_kwh FROM telemetry WHERE device_id = $1 ORDER BY ts DESC, id DESC LIMIT 1',
      [req.params.id]
    );
    res.json(calculateEvnBill(latest?.energy_kwh ?? 0));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/devices/:id/events', async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(Math.trunc(Number(req.query.limit)) || 40, 100));
    const events = await db.many(`
      SELECT * FROM events
      WHERE device_id = $1
      ORDER BY ts DESC, id DESC
      LIMIT $2
    `, [req.params.id, limit]);
    res.json(events.map(presentEvent));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/devices/:id/audit', async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(Math.trunc(Number(req.query.limit)) || 40, 100));
    const logs = await db.many(`
      SELECT * FROM audit_log
      WHERE target = $1
      ORDER BY ts DESC, id DESC
      LIMIT $2
    `, [req.params.id, limit]);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/devices/:id/thresholds', async (req, res) => {
  let device;
  try {
    device = await db.one('SELECT * FROM devices WHERE id = $1', [req.params.id]);
  } catch (error) {
    return res.status(503).json({ error: error.message });
  }
  if (!device) return res.status(404).json({ error: 'Không tìm thấy thiết bị' });

  let config;
  try {
    config = validateThresholds(req.body);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  try {
    const command = await mqttEngine.sendCommand(device, 'thresholds.set', JSON.stringify(config));
    res.status(202).json({ success: true, pending: true, message: 'Đã gửi; chờ thiết bị xác nhận', command });
  } catch (error) {
    res.status(503).json({ error: error.message });
  }
});

app.post('/api/devices/:id/relay', async (req, res) => {
  try {
    const { state } = req.body;
    if (!['on', 'off'].includes(state)) {
      return res.status(400).json({ error: 'Trạng thái relay không hợp lệ. Chỉ chấp nhận on hoặc off.' });
    }

    const device = await db.one('SELECT * FROM devices WHERE id = $1', [req.params.id]);
    if (!device) return res.status(404).json({ error: 'Không tìm thấy thiết bị' });

    const command = await mqttEngine.sendCommand(device, 'relay.set', state);
    res.status(202).json({ success: true, pending: true, command });
  } catch (error) {
    console.error('[API] Relay control error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// ---------------- EXPORT EXCEL (.XLSX) ----------------
app.get('/api/devices/:id/export-excel', async (req, res) => {
  try {
    const { id } = req.params;
    const teleRows = await db.many(`
      SELECT ts, voltage, current, power, energy_kwh, relay, rssi
      FROM telemetry
      WHERE device_id = $1
      ORDER BY ts DESC, id DESC
      LIMIT 1000
    `, [id]);
    const teleData = teleRows.map((row, index) => ({
      STT: index + 1,
      'Thời Gian': new Date(row.ts).toLocaleString('vi-VN'),
      'Điện Áp Bus V_bus (V)': row.voltage,
      'Dòng Điện Tải (A)': row.current,
      'Công Suất Tiêu Thụ (W)': row.power,
      'Năng Lượng Tích Lũy (kWh)': row.energy_kwh,
      'Relay Đóng Cắt DC': row.relay === 'on' ? 'ĐANG CẤP' : 'ĐÃ NGẮT',
      'Wi-Fi RSSI (dBm)': row.rssi
    }));

    const eventRows = await db.many(`
      SELECT ts, type, severity, message
      FROM events
      WHERE device_id = $1
      ORDER BY ts DESC, id DESC
      LIMIT 100
    `, [id]);
    const eventData = eventRows.map((event, index) => {
      const display = presentEvent(event);
      return {
        STT: index + 1,
        'Thời Gian': new Date(event.ts).toLocaleString('vi-VN'),
        'Loại Sự Cố': display.display_type,
        'Mức Độ': display.display_severity,
        'Nội Dung Chi Tiết': display.display_message
      };
    });

    const latest = await db.one(
      'SELECT energy_kwh FROM telemetry WHERE device_id = $1 ORDER BY ts DESC, id DESC LIMIT 1',
      [id]
    );
    const bill = calculateEvnBill(latest?.energy_kwh ?? 0);
    const billingRows = bill.breakdown.map((tier) => ({
      Bậc: tier.tier,
      'Đơn giá mẫu (đ/kWh)': tier.price,
      kWh: tier.kwh,
      'Thành tiền (đ)': tier.amount
    }));
    billingRows.push({ Bậc: 'Tổng ước tính (VAT mẫu 8%)', kWh: bill.totalKwh, 'Thành tiền (đ)': bill.total });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(teleData.length > 0 ? teleData : [{ 'Thông báo': 'Chưa có dữ liệu' }]),
      'Lịch Sử Đo Lường'
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(eventData.length > 0 ? eventData : [{ 'Thông báo': 'Không có sự cố nào' }]),
      'Sự Cố & Cảnh Báo'
    );
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(billingRows), 'Ước Tính Tiền Điện');

    const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    const filename = `BaoCao_AnToanDien_${id}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(excelBuffer);
  } catch (error) {
    console.error('[Excel Export Error]', error.message);
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '127.0.0.1' : '0.0.0.0');

async function start() {
  try {
    await db.initialize();
    await db.healthcheck();
    mqttEngine.connect();
    server.listen(PORT, HOST, () => {
      console.log(`⚡ [Backend] Power Guardian API running on ${HOST}:${PORT}`);
    });
  } catch (error) {
    console.error('[Startup] PostgreSQL initialization failed:', error.message);
    await db.close().catch(() => {});
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`[Shutdown] Received ${signal}`);
  await db.close().catch((error) => console.error('[Shutdown] PostgreSQL close failed:', error.message));
  process.exit(0);
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

start();
