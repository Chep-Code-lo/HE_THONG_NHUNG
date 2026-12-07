#!/usr/bin/env node
'use strict';

/*
 * One-way, safety-first importer for an already initialized PostgreSQL schema.
 *
 * This script deliberately does not create or alter PostgreSQL tables.  It reads
 * the SQLite file in read-only mode, copies rows in dependency order, and checks
 * both row counts and a content fingerprint before reporting success.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_BATCH_SIZE = 500;
const MAX_BATCH_SIZE = 1000;
const DEFAULT_SQLITE_PATH = path.resolve(__dirname, '..', 'data', 'guardian.db');
const ADVISORY_LOCK_NAME = 'power-guardian-sqlite-to-postgres-v1';

const TABLES = [
  {
    name: 'devices',
    key: 'id',
    columns: [
      'id', 'name', 'serial', 'room', 'secret_key', 'fw_version', 'status',
      'relay_state', 'last_seen_at'
    ],
    numericColumns: new Set(['last_seen_at'])
  },
  {
    name: 'thresholds',
    key: 'device_id',
    columns: [
      'device_id', 'over_current_a', 'over_voltage_v', 'under_voltage_v',
      'over_power_w', 'leak_ma', 'trip_delay_ms', 'updated_at', 'updated_by'
    ],
    numericColumns: new Set([
      'over_current_a', 'over_voltage_v', 'under_voltage_v', 'over_power_w',
      'leak_ma', 'trip_delay_ms', 'updated_at'
    ])
  },
  {
    name: 'telemetry',
    key: 'id',
    sequenceKey: 'id',
    columns: [
      'id', 'device_id', 'ts', 'voltage', 'v_shunt', 'current', 'power', 'pf',
      'freq', 'temp', 'leak', 'energy_kwh', 'relay', 'rssi'
    ],
    numericColumns: new Set([
      'id', 'ts', 'voltage', 'v_shunt', 'current', 'power', 'pf', 'freq',
      'temp', 'leak', 'energy_kwh', 'rssi'
    ])
  },
  {
    name: 'events',
    key: 'id',
    sequenceKey: 'id',
    columns: ['id', 'device_id', 'ts', 'type', 'severity', 'message', 'payload'],
    numericColumns: new Set(['id', 'ts']),
    jsonColumns: new Set(['payload'])
  },
  {
    name: 'commands',
    key: 'id',
    columns: ['id', 'device_id', 'cmd', 'nonce', 'issued_at', 'acked_at', 'result'],
    numericColumns: new Set(['nonce', 'issued_at', 'acked_at'])
  },
  {
    name: 'audit_log',
    key: 'id',
    sequenceKey: 'id',
    columns: ['id', 'ts', 'actor_id', 'action', 'target', 'metadata'],
    numericColumns: new Set(['id', 'ts']),
    jsonColumns: new Set(['metadata'])
  }
];

class SafeMigrationError extends Error {}

function fail(message) {
  throw new SafeMigrationError(message);
}

function quoteIdentifier(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function qualifiedTable(schema, table) {
  return `${quoteIdentifier(schema)}.${quoteIdentifier(table)}`;
}

function usage() {
  console.log(`Usage: node scripts/migrate-sqlite-to-postgres.js [options]

Options:
  --sqlite <path>       Read this SQLite database (default: backend/data/guardian.db)
  --batch-size <1-1000> Rows written in each PostgreSQL transaction (default: ${DEFAULT_BATCH_SIZE})
  --allow-nonempty      Only for resuming a known interrupted import; verifies exact final content
  --help                Show this help

PostgreSQL connection environment:
  DATABASE_URL, or PGHOST + PGDATABASE + PGUSER (PGPORT/PGPASSWORD optional)
  PG_SCHEMA defaults to "public".

The PostgreSQL schema must already exist. Stop application/MQTT writers before running this importer.`);
}

function parsePositiveInteger(value, label) {
  if (!/^[1-9]\d*$/.test(String(value))) {
    fail(`${label} must be a whole number.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_BATCH_SIZE) {
    fail(`${label} must be between 1 and ${MAX_BATCH_SIZE}.`);
  }
  return parsed;
}

function parsePort(value) {
  if (!/^\d+$/.test(String(value))) fail('PGPORT must be a whole number.');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 65535) {
    fail('PGPORT must be between 1 and 65535.');
  }
  return parsed;
}

function parseArgs(argv) {
  const options = {
    sqlitePath: process.env.SQLITE_SOURCE_PATH || DEFAULT_SQLITE_PATH,
    batchSize: DEFAULT_BATCH_SIZE,
    allowNonempty: false,
    help: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--help') {
      options.help = true;
    } else if (argument === '--allow-nonempty') {
      options.allowNonempty = true;
    } else if (argument === '--sqlite') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) fail('--sqlite requires a path.');
      options.sqlitePath = value;
      index += 1;
    } else if (argument === '--batch-size') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) fail('--batch-size requires a value.');
      options.batchSize = parsePositiveInteger(value, '--batch-size');
      index += 1;
    } else {
      fail(`Unknown option: ${argument}`);
    }
  }

  return options;
}

function getSchemaName() {
  const schema = process.env.PG_SCHEMA || 'public';
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(schema)) {
    fail('PG_SCHEMA contains unsupported characters.');
  }
  return schema;
}

function getPostgresConfig() {
  if (process.env.DATABASE_URL) {
    return { connectionString: process.env.DATABASE_URL, max: 1 };
  }

  if (!process.env.PGHOST || !process.env.PGDATABASE || !process.env.PGUSER) {
    fail('Set DATABASE_URL, or set PGHOST, PGDATABASE, and PGUSER.');
  }

  const config = {
    host: process.env.PGHOST,
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    max: 1
  };

  if (process.env.PGPORT) config.port = parsePort(process.env.PGPORT);
  if (process.env.PGPASSWORD !== undefined) config.password = process.env.PGPASSWORD;
  return config;
}

function loadPool() {
  try {
    return require('pg').Pool;
  } catch {
    fail('The "pg" package is required before this importer can connect to PostgreSQL.');
  }
}

function resolveSourcePath(sourcePath) {
  const absolutePath = path.resolve(sourcePath);
  let stat;
  try {
    stat = fs.statSync(absolutePath);
  } catch {
    fail('The requested SQLite source file does not exist or cannot be read.');
  }
  if (!stat.isFile()) fail('The requested SQLite source path is not a file.');
  return fs.realpathSync(absolutePath);
}

function asCount(value, label) {
  try {
    const count = BigInt(value);
    if (count < 0n) fail(`${label} cannot be negative.`);
    return count;
  } catch (error) {
    if (error instanceof SafeMigrationError) throw error;
    fail(`${label} is not a valid integer.`);
  }
}

function sqliteTableColumns(source, tableName) {
  const rows = source.prepare(`PRAGMA table_info(${quoteIdentifier(tableName)})`).all();
  return new Set(rows.map((row) => row.name));
}

function assertSourceSchema(source) {
  const tableRows = source.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  const sourceTables = new Set(tableRows.map((row) => row.name));

  for (const table of TABLES) {
    if (!sourceTables.has(table.name)) {
      fail(`SQLite source is missing required table "${table.name}".`);
    }
    const columns = sqliteTableColumns(source, table.name);
    const missingColumns = table.columns.filter((column) => !columns.has(column));
    if (missingColumns.length > 0) {
      fail(`SQLite table "${table.name}" is missing required column(s): ${missingColumns.join(', ')}.`);
    }
  }
}

function assertSourceIntegrity(source) {
  const integrityRows = source.prepare('PRAGMA integrity_check').all();
  if (integrityRows.length !== 1 || integrityRows[0].integrity_check !== 'ok') {
    fail('SQLite integrity check failed; preserve the source and repair it before migration.');
  }

  const foreignKeyRows = source.prepare('PRAGMA foreign_key_check').all();
  if (foreignKeyRows.length > 0) {
    fail('SQLite foreign-key check failed; preserve the source and repair it before migration.');
  }
}

async function assertTargetSchema(client, schema) {
  for (const table of TABLES) {
    const result = await client.query(
      `SELECT column_name
         FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = $2`,
      [schema, table.name]
    );
    const targetColumns = new Set(result.rows.map((row) => row.column_name));
    const missingColumns = table.columns.filter((column) => !targetColumns.has(column));
    if (missingColumns.length > 0) {
      fail(`PostgreSQL table "${schema}.${table.name}" is missing required column(s): ${missingColumns.join(', ')}.`);
    }
  }
}

function countSqliteRows(source, table) {
  const row = source.prepare(`SELECT COUNT(*) AS count FROM ${quoteIdentifier(table.name)}`).get();
  return asCount(row.count, `SQLite count for ${table.name}`);
}

async function countPostgresRows(client, schema, table) {
  const result = await client.query(
    `SELECT COUNT(*)::bigint AS count FROM ${qualifiedTable(schema, table.name)}`
  );
  return asCount(result.rows[0].count, `PostgreSQL count for ${table.name}`);
}

function readSqliteBatch(source, table, lastKey, batchSize) {
  const columns = table.columns.map(quoteIdentifier).join(', ');
  const key = quoteIdentifier(table.key);
  const baseSql = `SELECT ${columns} FROM ${quoteIdentifier(table.name)}`;
  const sql = lastKey === undefined
    ? `${baseSql} ORDER BY ${key} ASC LIMIT ?`
    : `${baseSql} WHERE ${key} > ? ORDER BY ${key} ASC LIMIT ?`;
  const values = lastKey === undefined ? [batchSize] : [lastKey, batchSize];
  const rows = source.prepare(sql).all(...values);
  if (rows.some((row) => row[table.key] === null || row[table.key] === undefined)) {
    fail(`SQLite table "${table.name}" contains a row without its required key "${table.key}".`);
  }
  return rows;
}

async function readPostgresBatch(client, schema, table, lastKey, batchSize) {
  const columns = table.columns.map(quoteIdentifier).join(', ');
  const key = quoteIdentifier(table.key);
  const target = qualifiedTable(schema, table.name);
  const sql = lastKey === undefined
    ? `SELECT ${columns} FROM ${target} ORDER BY ${key} ASC LIMIT $1`
    : `SELECT ${columns} FROM ${target} WHERE ${key} > $1 ORDER BY ${key} ASC LIMIT $2`;
  const values = lastKey === undefined ? [batchSize] : [lastKey, batchSize];
  const result = await client.query(sql, values);
  return result.rows;
}

function makeInsertQuery(schema, table, rowCount) {
  const target = qualifiedTable(schema, table.name);
  const columns = table.columns.map(quoteIdentifier).join(', ');
  const values = [];
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const placeholders = table.columns.map((_, columnIndex) => {
      const parameterIndex = rowIndex * table.columns.length + columnIndex + 1;
      return `$${parameterIndex}`;
    });
    values.push(`(${placeholders.join(', ')})`);
  }
  return `INSERT INTO ${target} (${columns}) VALUES ${values.join(', ')}
          ON CONFLICT (${quoteIdentifier(table.key)}) DO NOTHING`;
}

async function writeBatch(client, schema, table, rows) {
  const query = makeInsertQuery(schema, table, rows.length);
  const values = rows.flatMap((row) => table.columns.map((column) => row[column]));
  await client.query('BEGIN');
  try {
    const result = await client.query(query, values);
    await client.query('COMMIT');
    return BigInt(result.rowCount || 0);
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original failure; never emit driver details that might include credentials.
    }
    throw error;
  }
}

function normalizeNumeric(value) {
  if (typeof value === 'bigint') return value.toString();
  const text = String(value);
  if (/^-?\d+$/.test(text)) {
    try {
      return BigInt(text).toString();
    } catch {
      return text;
    }
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? String(parsed) : text;
}

function stableJson(value) {
  if (Array.isArray(value)) return value.map(stableJson);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, stableJson(value[key])])
    );
  }
  return value;
}

function canonicalValue(value, isNumeric, isJson) {
  if (value === null || value === undefined) return ['null'];
  if (Buffer.isBuffer(value)) return ['buffer', value.toString('base64')];
  if (isJson) {
    try {
      const parsed = typeof value === 'string' ? JSON.parse(value) : value;
      return ['json', JSON.stringify(stableJson(parsed))];
    } catch {
      // A legacy TEXT payload can be non-JSON; preserve it verbatim for verification.
      return ['text', String(value)];
    }
  }
  if (isNumeric) return ['number', normalizeNumeric(value)];
  return ['text', String(value)];
}

function updateFingerprint(hash, table, row) {
  const canonicalRow = table.columns.map((column) => (
    canonicalValue(
      row[column],
      table.numericColumns.has(column),
      table.jsonColumns?.has(column) || false
    )
  ));
  hash.update(JSON.stringify(canonicalRow));
  hash.update('\n');
}

function fingerprintSqlite(source, table, batchSize) {
  const hash = crypto.createHash('sha256');
  let count = 0n;
  let lastKey;
  for (;;) {
    const rows = readSqliteBatch(source, table, lastKey, batchSize);
    if (rows.length === 0) break;
    for (const row of rows) updateFingerprint(hash, table, row);
    count += BigInt(rows.length);
    lastKey = rows[rows.length - 1][table.key];
  }
  return { count, digest: hash.digest('hex') };
}

async function fingerprintPostgres(client, schema, table, batchSize) {
  const hash = crypto.createHash('sha256');
  let count = 0n;
  let lastKey;
  for (;;) {
    const rows = await readPostgresBatch(client, schema, table, lastKey, batchSize);
    if (rows.length === 0) break;
    for (const row of rows) updateFingerprint(hash, table, row);
    count += BigInt(rows.length);
    lastKey = rows[rows.length - 1][table.key];
  }
  return { count, digest: hash.digest('hex') };
}

async function migrateTable(client, source, schema, table, sourceCount, batchSize) {
  let attempted = 0n;
  let inserted = 0n;
  let lastKey;
  for (;;) {
    const rows = readSqliteBatch(source, table, lastKey, batchSize);
    if (rows.length === 0) break;
    inserted += await writeBatch(client, schema, table, rows);
    attempted += BigInt(rows.length);
    lastKey = rows[rows.length - 1][table.key];
  }
  if (attempted !== sourceCount) {
    fail(`SQLite source changed while migrating "${table.name}". Stop writers and retry from a fresh target.`);
  }
  console.log(`Migrated ${table.name}: ${attempted.toString()} source row(s), ${inserted.toString()} inserted.`);
}

async function verifyTable(client, source, schema, table, sourceCount, batchSize) {
  const targetCount = await countPostgresRows(client, schema, table);
  if (targetCount !== sourceCount) {
    fail(`Row-count verification failed for "${table.name}".`);
  }

  const sourceFingerprint = fingerprintSqlite(source, table, batchSize);
  const targetFingerprint = await fingerprintPostgres(client, schema, table, batchSize);
  if (
    sourceFingerprint.count !== sourceCount ||
    targetFingerprint.count !== sourceCount ||
    sourceFingerprint.digest !== targetFingerprint.digest
  ) {
    fail(`Content verification failed for "${table.name}". PostgreSQL does not exactly match SQLite.`);
  }
  console.log(`Verified ${table.name}: ${sourceCount.toString()} row(s).`);
}

async function setPostgresSequences(client, schema) {
  for (const table of TABLES) {
    if (!table.sequenceKey) continue;
    const relationName = `${schema}.${table.name}`;
    const sequenceResult = await client.query(
      'SELECT pg_get_serial_sequence($1, $2) AS sequence_name',
      [relationName, table.sequenceKey]
    );
    const sequenceName = sequenceResult.rows[0].sequence_name;
    if (!sequenceName) {
      fail(`PostgreSQL sequence for "${relationName}.${table.sequenceKey}" was not found.`);
    }

    const result = await client.query(
      `SELECT MAX(${quoteIdentifier(table.sequenceKey)}) AS max_id,
              COUNT(*)::bigint AS row_count
         FROM ${qualifiedTable(schema, table.name)}`
    );
    const row = result.rows[0];
    const count = asCount(row.row_count, `PostgreSQL count for ${table.name}`);
    const sequenceValue = row.max_id === null ? '1' : String(row.max_id);
    await client.query(
      'SELECT setval($1::regclass, $2::bigint, $3::boolean)',
      [sequenceName, sequenceValue, count > 0n]
    );
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  const sourcePath = resolveSourcePath(options.sqlitePath);
  const schema = getSchemaName();
  const Pool = loadPool();
  const pool = new Pool(getPostgresConfig());
  let client;
  let source;
  let sourceTransactionOpen = false;
  let advisoryLockHeld = false;

  try {
    source = new DatabaseSync(sourcePath, { readOnly: true });
    source.exec('PRAGMA query_only = ON;');
    source.exec('BEGIN;');
    sourceTransactionOpen = true;
    assertSourceSchema(source);
    assertSourceIntegrity(source);

    const sourceCounts = new Map();
    for (const table of TABLES) {
      sourceCounts.set(table.name, countSqliteRows(source, table));
    }

    client = await pool.connect();
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [ADVISORY_LOCK_NAME]);
    advisoryLockHeld = true;
    await assertTargetSchema(client, schema);

    const targetCounts = new Map();
    for (const table of TABLES) {
      targetCounts.set(table.name, await countPostgresRows(client, schema, table));
    }

    const nonemptyTables = TABLES.filter((table) => targetCounts.get(table.name) > 0n);
    if (nonemptyTables.length > 0 && !options.allowNonempty) {
      fail(
        `PostgreSQL target is not empty (${nonemptyTables.map((table) => table.name).join(', ')}). ` +
        'Refusing to mix data; use --allow-nonempty only to resume a verified interrupted import.'
      );
    }
    if (options.allowNonempty) {
      for (const table of TABLES) {
        if (targetCounts.get(table.name) > sourceCounts.get(table.name)) {
          fail(`PostgreSQL has more "${table.name}" rows than SQLite; resume would be unsafe.`);
        }
      }
    }

    for (const table of TABLES) {
      await migrateTable(
        client,
        source,
        schema,
        table,
        sourceCounts.get(table.name),
        options.batchSize
      );
    }

    for (const table of TABLES) {
      await verifyTable(
        client,
        source,
        schema,
        table,
        sourceCounts.get(table.name),
        options.batchSize
      );
    }

    await setPostgresSequences(client, schema);
    console.log('Migration completed successfully. PostgreSQL row counts, content, and sequences were verified.');
  } finally {
    if (advisoryLockHeld && client) {
      try {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', [ADVISORY_LOCK_NAME]);
      } catch {
        // The session close releases the advisory lock; do not print driver details.
      }
    }
    if (client) client.release();
    if (sourceTransactionOpen && source) {
      try {
        source.exec('ROLLBACK;');
      } catch {
        // Source is read-only; cleanup failure cannot make it writable.
      }
    }
    if (source) {
      try {
        source.close();
      } catch {
        // Read-only source cleanup cannot alter the source database.
      }
    }
    try {
      await pool.end();
    } catch {
      // A failed connection cleanup must not reveal connection details.
    }
  }
}

main().catch((error) => {
  if (error instanceof SafeMigrationError) {
    console.error(`Migration stopped: ${error.message}`);
  } else {
    console.error('Migration stopped because of a database or file-system error. No credentials or connection details were printed.');
  }
  process.exitCode = 1;
});
