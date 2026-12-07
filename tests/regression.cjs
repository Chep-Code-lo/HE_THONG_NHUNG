const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { createSignedCommand, verifySignedCommand } = require('../backend/src/security');
const { validateThresholds } = require('../backend/src/thresholds');
const { presentEvent } = require('../backend/src/eventPresentation');
const { calculateEvnBill } = require('../backend/src/evnBilling');

const PROJECT_ROOT = path.join(__dirname, '..');
const FIXTURE_DEVICE_ID = 'test_dev_8842';
const FIXTURE_SECRET = 'test-fixture-secret-not-for-production';

function readPostgresTestConfig() {
  const url = String(process.env.TEST_DATABASE_URL || '').trim();
  if (!url) {
    return {
      url: null,
      error: null,
      skip: 'Chưa đặt TEST_DATABASE_URL; chỉ chạy các kiểm thử không cần cơ sở dữ liệu.'
    };
  }

  try {
    const parsed = new URL(url);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
      return { url: null, error: 'TEST_DATABASE_URL phải là URL PostgreSQL.', skip: 'Cấu hình PostgreSQL test không hợp lệ.' };
    }

    const databaseName = decodeURIComponent(parsed.pathname.replace(/^\/+/, '')).toLowerCase();
    // The tests TRUNCATE their target, so a deliberately named test database
    // is mandatory. This rejects a production DATABASE_URL by default.
    if (!/(?:^|[_-])tests?(?:[_-]|$)/.test(databaseName)) {
      return {
        url: null,
        error: 'Tên cơ sở dữ liệu trong TEST_DATABASE_URL phải chứa "test" hoặc "tests" (ví dụ powerguardian_test).',
        skip: 'Từ chối chạy thao tác xoá dữ liệu trên cơ sở dữ liệu không được đánh dấu là test.'
      };
    }

    return { url, error: null, skip: false };
  } catch {
    return { url: null, error: 'TEST_DATABASE_URL không phải URL hợp lệ.', skip: 'Cấu hình PostgreSQL test không hợp lệ.' };
  }
}

const configuredTestDatabaseUrl = String(process.env.TEST_DATABASE_URL || '').trim();
const postgresTest = readPostgresTestConfig();

async function resetPostgresFixture(db) {
  await db.query('TRUNCATE TABLE audit_log, commands, events, telemetry, thresholds, devices RESTART IDENTITY CASCADE');

  const now = Date.now();
  await db.query(`
    INSERT INTO devices (id, name, serial, room, secret_key, fw_version, status, relay_state, last_seen_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  `, [
    FIXTURE_DEVICE_ID,
    'Thiết bị kiểm thử PostgreSQL',
    'TEST-SN-ESP32-INA219',
    'Môi trường kiểm thử',
    FIXTURE_SECRET,
    'test',
    'online',
    'on',
    now
  ]);
  await db.query(`
    INSERT INTO thresholds (
      device_id, over_current_a, over_voltage_v, under_voltage_v,
      over_power_w, leak_ma, trip_delay_ms, updated_at, updated_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  `, [FIXTURE_DEVICE_ID, 0.04, 5.5, 4.5, 0.2, 0, 200, now, 'test']);
}

async function fixtureDevice(db) {
  const device = await db.one('SELECT * FROM devices WHERE id = $1', [FIXTURE_DEVICE_ID]);
  assert.ok(device, 'Thiết bị fixture phải tồn tại');
  return device;
}

async function scalar(db, sql, params = []) {
  const row = await db.one(sql, params);
  return row && Object.values(row)[0];
}

test('HMAC malformed, tampered, expired, replayed and uint64', () => {
  const payload = createSignedCommand(FIXTURE_DEVICE_ID, 'relay.set', 'off', 'key');
  assert.ok(payload.nonce > 0xffffffff);
  assert.ok(verifySignedCommand(payload, 'key').valid);
  for (const invalid of [
    { ...payload, sig: 'ab' },
    { ...payload, state: 'on' },
    { ...payload, ts: 1 },
    null
  ]) {
    assert.equal(verifySignedCommand(invalid, 'key').valid, false);
  }
  assert.equal(verifySignedCommand(payload, 'key', payload.nonce).valid, false);
});

test('threshold validation requires the full five-field firmware contract', () => {
  const valid = {
    under_voltage_v: 4.5,
    over_voltage_v: 5.5,
    over_current_a: 1.5,
    over_power_w: 18,
    trip_delay_ms: 200
  };
  assert.deepEqual(validateThresholds(valid), valid);
  assert.deepEqual(validateThresholds({
    under_voltage_v: 0.01,
    over_voltage_v: 16,
    over_current_a: 0.00001,
    over_power_w: 0.00001,
    trip_delay_ms: 0
  }), {
    under_voltage_v: 0.01,
    over_voltage_v: 16,
    over_current_a: 0.00001,
    over_power_w: 0.00001,
    trip_delay_ms: 0
  });
  for (const invalid of [
    {},
    { ...valid, over_current_a: -1 },
    { ...valid, extra: true },
    { ...valid, under_voltage_v: 5.5, over_voltage_v: 4.5 }
  ]) {
    assert.throws(() => validateThresholds(invalid));
  }
});

test('event presentation translates firmware status text to Vietnamese with diacritics', () => {
  const event = presentEvent({ type: 'UNDERVOLTAGE_WARNING', severity: 'CRITICAL', message: 'SUT AP' });
  assert.equal(event.display_type, 'Cảnh báo sụt áp');
  assert.equal(event.display_message, 'Sụt áp');
  assert.equal(event.display_severity, 'WARNING');

  const recovered = presentEvent({ type: 'UNDERVOLTAGE_RECOVERED', severity: 'INFO', message: 'DIEN AP DA PHUC HOI' });
  assert.equal(recovered.display_message, 'Điện áp đã phục hồi');
  assert.equal(recovered.display_severity, 'INFO');

  const legacyRecovered = presentEvent({ type: 'UNDER_VOLTAGE_RECOVERED', severity: 'WARNING', message: 'DIEN AP DA PHUC HOI' });
  assert.equal(legacyRecovered.display_type, 'Điện áp đã phục hồi');
  assert.equal(legacyRecovered.display_severity, 'INFO');
});

test('sample billing handles zero, fractional energy and tier boundaries', () => {
  assert.equal(calculateEvnBill(0).total, 0);
  assert.equal(calculateEvnBill(-1).totalKwh, 0);
  assert.equal(calculateEvnBill(NaN).total, 0);
  const bill = calculateEvnBill(51);
  assert.equal(bill.subtotal, 50 * 1893 + 1956);
  assert.equal(bill.breakdown[0].kwh, 50);
  assert.equal(bill.breakdown[1].kwh, 1);
  assert.equal(bill.total, bill.subtotal + Math.round(bill.subtotal * 0.08));
  assert.ok(calculateEvnBill(0.001).total > 0);
});

test('PostgreSQL regression environment is explicitly test-only', {
  skip: !configuredTestDatabaseUrl && postgresTest.skip
}, () => {
  assert.equal(postgresTest.error, null, postgresTest.error || 'Cấu hình PostgreSQL test không hợp lệ.');
});

test('PostgreSQL persistence, telemetry, retention, and command acknowledgement', {
  skip: postgresTest.skip
}, async (t) => {
  // db.js reads DATABASE_URL when it is first required. Do not let normal
  // developer/production settings select the test target implicitly.
  const previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = postgresTest.url;
  const db = require('../backend/src/db');
  const MqttEngine = require('../backend/src/mqttClient');

  try {
    await db.initialize({ seed: false });

    await t.test('threshold data persists across a fresh backend process', async () => {
      await resetPostgresFixture(db);
      await db.query('UPDATE thresholds SET over_current_a = $1 WHERE device_id = $2', [1.2, FIXTURE_DEVICE_ID]);
      const childProgram = `
        (async () => {
          const db = require('./backend/src/db');
          await db.initialize({ seed: false });
          const row = await db.one('SELECT over_current_a AS value FROM thresholds WHERE device_id = $1', ['${FIXTURE_DEVICE_ID}']);
          await db.close();
          process.stdout.write(String(row.value));
        })().catch((error) => {
          console.error(error.stack || error.message);
          process.exit(1);
        });
      `;
      const output = execFileSync(process.execPath, ['-e', childProgram], {
        cwd: PROJECT_ROOT,
        env: { ...process.env, DATABASE_URL: postgresTest.url },
        encoding: 'utf8'
      });
      assert.equal(output.trim(), '1.2');
    });

    await t.test('telemetry accepts zero values, hides shunt voltage, and rejects malformed input', async () => {
      await resetPostgresFixture(db);
      const broadcasts = [];
      const engine = new MqttEngine('', (message) => broadcasts.push(message));

      await engine.handleMessage(`dev/${FIXTURE_DEVICE_ID}/telemetry`, {
        v: 5,
        i: 0,
        p: 0,
        rssi: 0,
        relay: 'off',
        ts: 10
      });
      const first = await db.one('SELECT * FROM telemetry ORDER BY id DESC LIMIT 1');
      assert.equal(first.rssi, 0);
      assert.equal(first.relay, 'off');
      assert.ok(Number(first.ts) > 1700000000000);
      assert.equal(broadcasts.at(-1).data.v, 5);
      assert.equal(broadcasts.at(-1).data.i, 0);
      assert.equal(Object.hasOwn(broadcasts.at(-1).data, 'v_shunt'), false);

      await engine.handleMessage(`dev/${FIXTURE_DEVICE_ID}/telemetry`, {
        v: 5,
        i: 0,
        p: 0,
        e: 4,
        v_shunt: 12,
        rssi: -60,
        relay: 'off'
      });
      assert.equal(Object.hasOwn(broadcasts.at(-1).data, 'v_shunt'), false);
      assert.equal(broadcasts.at(-1).data.e, 4);
      assert.equal(await scalar(db, 'SELECT energy_kwh FROM telemetry ORDER BY id DESC LIMIT 1'), 4);

      await engine.handleMessage(`dev/${FIXTURE_DEVICE_ID}/telemetry`, {
        v: 5,
        i: 0,
        p: 0,
        rssi: -60,
        relay: 'off'
      });
      assert.equal(broadcasts.at(-1).data.e, 4);

      const beforeInvalid = Number(await scalar(db, 'SELECT count(*) FROM telemetry'));
      for (const energy of [-1, NaN, '4']) {
        await engine.handleMessage(`dev/${FIXTURE_DEVICE_ID}/telemetry`, {
          v: 5,
          i: 0,
          p: 0,
          e: energy,
          rssi: -60,
          relay: 'off'
        });
      }
      await engine.handleMessage(`dev/${FIXTURE_DEVICE_ID}/telemetry`, { v: 'invalid' });
      await engine.handleMessage('dev/unknown-device/telemetry', {
        v: 5,
        i: 0,
        p: 0,
        e: 0,
        rssi: 0,
        relay: 'off'
      });
      assert.equal(Number(await scalar(db, 'SELECT count(*) FROM telemetry')), beforeInvalid);

      await db.query(
        'UPDATE devices SET energy_offset_kwh = $1 WHERE id = $2',
        [3.24982736, FIXTURE_DEVICE_ID]
      );
      await engine.handleMessage(`dev/${FIXTURE_DEVICE_ID}/telemetry`, {
        v: 5,
        i: 0,
        p: 0,
        e: 0.00017264,
        rssi: -60,
        relay: 'off'
      });
      assert.equal(
        Number(await scalar(db, 'SELECT energy_kwh FROM telemetry ORDER BY id DESC LIMIT 1')),
        3.25
      );
    });

    await t.test('retention deletes only an expired bounded telemetry batch', async () => {
      await resetPostgresFixture(db);
      const cutoff = Date.now() - 10_000;
      const oldestTs = cutoff - 20_000;
      const oldTs = cutoff - 10_000;
      const freshTs = Date.now();
      const insertTelemetry = `
        INSERT INTO telemetry (device_id, ts, voltage, current, power, energy_kwh, relay, rssi)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `;
      for (const ts of [oldestTs, oldTs, freshTs]) {
        await db.query(insertTelemetry, [FIXTURE_DEVICE_ID, ts, 5, 0, 0, 0, 'off', -60]);
      }
      await db.query(
        'INSERT INTO events (device_id, ts, type, severity, message) VALUES ($1, $2, $3, $4, $5)',
        [FIXTURE_DEVICE_ID, oldestTs, 'UNDERVOLTAGE_WARNING', 'WARNING', 'Sụt áp']
      );
      await db.query(
        'INSERT INTO audit_log (ts, actor_id, action, target) VALUES ($1, $2, $3, $4)',
        [oldestTs, 'admin', 'TEST', FIXTURE_DEVICE_ID]
      );

      assert.equal(await db.pruneTelemetryBefore(cutoff, 1), 1);
      assert.equal(Number(await scalar(db, 'SELECT count(*) FROM telemetry WHERE ts < $1', [cutoff])), 1);
      assert.equal(Number(await scalar(db, 'SELECT count(*) FROM telemetry WHERE ts = $1', [freshTs])), 1);
      assert.equal(Number(await scalar(db, 'SELECT count(*) FROM events WHERE ts = $1', [oldestTs])), 1);
      assert.equal(Number(await scalar(db, 'SELECT count(*) FROM audit_log WHERE ts = $1', [oldestTs])), 1);
    });

    await t.test('threshold changes wait for a matching successful acknowledgement', async () => {
      await resetPostgresFixture(db);
      await db.query('UPDATE thresholds SET over_current_a = $1 WHERE device_id = $2', [1.2, FIXTURE_DEVICE_ID]);
      const broadcasts = [];
      const engine = new MqttEngine('', (message) => broadcasts.push(message));
      let published;
      engine.client = {
        connected: true,
        publish: (topic, payload, options, done) => {
          published = { topic, data: JSON.parse(payload), options };
          done();
        }
      };
      const device = await fixtureDevice(db);
      const config = {
        under_voltage_v: 4.5,
        over_voltage_v: 5.5,
        over_current_a: 1.4,
        over_power_w: 16,
        trip_delay_ms: 100
      };

      const command = await engine.sendCommand(device, 'thresholds.set', JSON.stringify(config));
      assert.equal(published.topic, `dev/${FIXTURE_DEVICE_ID}/cmd`);
      assert.equal(published.options.retain, false);
      assert.ok(verifySignedCommand(published.data, FIXTURE_SECRET).valid);
      assert.equal(await scalar(db, 'SELECT over_current_a FROM thresholds WHERE device_id = $1', [FIXTURE_DEVICE_ID]), 1.2);

      await engine.handleMessage(`dev/${FIXTURE_DEVICE_ID}/cmd/ack`, {
        cmd: 'relay.set',
        nonce: command.nonce,
        status: 'OK'
      });
      assert.equal(await scalar(db, 'SELECT over_current_a FROM thresholds WHERE device_id = $1', [FIXTURE_DEVICE_ID]), 1.2);

      await engine.handleMessage(`dev/${FIXTURE_DEVICE_ID}/cmd/ack`, {
        cmd: 'thresholds.set',
        nonce: command.nonce,
        status: 'OK'
      });
      assert.equal(await scalar(db, 'SELECT over_current_a FROM thresholds WHERE device_id = $1', [FIXTURE_DEVICE_ID]), 1.4);
      assert.ok(broadcasts.some((message) => message.type === 'THRESHOLDS_UPDATED'));

      const rejected = await engine.sendCommand(device, 'thresholds.set', JSON.stringify({ ...config, over_current_a: 2 }));
      await engine.handleMessage(`dev/${FIXTURE_DEVICE_ID}/cmd/ack`, {
        cmd: 'thresholds.set',
        nonce: rejected.nonce,
        status: 'ERROR_STORAGE'
      });
      assert.equal(await scalar(db, 'SELECT over_current_a FROM thresholds WHERE device_id = $1', [FIXTURE_DEVICE_ID]), 1.4);
      await assert.rejects(engine.sendCommand({ ...device, status: 'offline' }, 'relay.set', 'on'));
    });
  } finally {
    await db.close();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});
