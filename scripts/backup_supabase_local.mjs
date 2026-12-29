#!/usr/bin/env node
/**
 * backup_supabase_local.mjs
 * Zero-dependency local PC backup & integrity verifier for all 5 edu-banhmimahai Supabase tables.
 *
 * Modes:
 *   node scripts/backup_supabase_local.mjs [--out-dir <dir>] [--keep 30]
 *   node scripts/backup_supabase_local.mjs --from-json-dir <dir> [--out-dir <dir>] [--keep 30]
 *   node scripts/backup_supabase_local.mjs --verify <snapshot_dir>
 *   node scripts/backup_supabase_local.mjs --self-test
 *
 * Default output: D:\TRILONG-backup\edu-banhmimahai-web\supabase_snapshots\<YYYYMMDD_HHMMSS>\
 * Updates:        D:\TRILONG-backup\edu-banhmimahai-web\LATEST.json
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const DEFAULT_BACKUP_BASE = 'D:\\TRILONG-backup\\edu-banhmimahai-web';
const TABLES = [
  'franchise_learner_progress',
  'franchise_exam_attempts',
  'edu_quiz_attempts',
  'edu_question_feedbacks',
  'edu_prompt_feedbacks',
];
const PAGE_SIZE = 1000;

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function readEnvFileValue(filePath, key) {
  try {
    if (!fs.existsSync(filePath)) return '';
    for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const idx = line.indexOf('=');
      if (line.slice(0, idx).trim() !== key) continue;
      return line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    }
  } catch {}
  return '';
}

function getSupabaseCreds() {
  const cwd = process.cwd();
  const url = (
    String(process.env.SUPABASE_URL || '').trim() ||
    readEnvFileValue(path.join(cwd, '.env.local'), 'SUPABASE_URL') ||
    readEnvFileValue(path.join(cwd, '.env.production.local'), 'SUPABASE_URL')
  ).replace(/\/+$/, '');
  const key =
    String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() ||
    readEnvFileValue(path.join(cwd, '.env.local'), 'SUPABASE_SERVICE_ROLE_KEY') ||
    readEnvFileValue(path.join(cwd, '.env.production.local'), 'SUPABASE_SERVICE_ROLE_KEY');
  return { url, key };
}

function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toUtf8BomCsv(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return '\uFEFF';
  }
  const colSet = new Set();
  for (const r of rows) {
    if (r && typeof r === 'object') {
      for (const k of Object.keys(r)) colSet.add(k);
    }
  }
  const columns = Array.from(colSet);
  const header = columns.map(escapeCsvCell).join(',');
  const lines = rows.map((row) => columns.map((col) => escapeCsvCell(row?.[col])).join(','));
  return '\uFEFF' + [header, ...lines].join('\r\n') + '\r\n';
}

function parseContentRangeTotal(headerVal) {
  if (!headerVal) return null;
  const m = String(headerVal).match(/\/(\d+)$/);
  return m ? parseInt(m[1], 10) : null;
}

async function fetchTableAll(baseUrl, serviceKey, table, fetchImpl = fetch) {
  const isLegacyJwt = !serviceKey.startsWith('sb_secret_') && serviceKey.split('.').length === 3;
  const rows = [];
  let offset = 0;

  while (true) {
    const end = offset + PAGE_SIZE - 1;
    const res = await fetchImpl(`${baseUrl}/rest/v1/${table}?select=*&order=id.asc`, {
      method: 'GET',
      headers: {
        apikey: serviceKey,
        ...(isLegacyJwt ? { Authorization: `Bearer ${serviceKey}` } : {}),
        Range: `${offset}-${end}`,
        'Range-Unit': 'items',
        Prefer: 'count=exact',
      },
    });
    if (!res.ok && res.status !== 206) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Backup query failed for ${table}: HTTP ${res.status} ${txt.slice(0, 200)}`);
    }
    const batch = await res.json();
    if (!Array.isArray(batch)) {
      throw new Error(`Unexpected non-array response for ${table}`);
    }
    rows.push(...batch);
    const total = parseContentRangeTotal(res.headers?.get?.('content-range'));
    if (batch.length < PAGE_SIZE || (total !== null && rows.length >= total)) {
      break;
    }
    offset += batch.length;
  }

  return rows;
}

function pruneOldSnapshots(snapshotsRoot, keepCount) {
  if (!Number.isFinite(keepCount) || keepCount <= 0) return [];
  const entries = fs
    .readdirSync(snapshotsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{8}_\d{6}$/.test(d.name))
    .map((d) => d.name)
    .sort()
    .reverse();
  const removed = [];
  for (const oldName of entries.slice(keepCount)) {
    fs.rmSync(path.join(snapshotsRoot, oldName), { recursive: true, force: true });
    removed.push(oldName);
  }
  return removed;
}

function writeSnapshot(tableDataMap, outBase, supabaseHost, keepCount, sourceMode) {
  const snapshotsRoot = path.join(outBase, 'supabase_snapshots');
  fs.mkdirSync(snapshotsRoot, { recursive: true });
  const stamp = formatTimestamp();
  const snapDir = path.join(snapshotsRoot, stamp);
  fs.mkdirSync(snapDir, { recursive: true });

  const tablesManifest = {};
  let totalRows = 0;

  for (const table of TABLES) {
    const rows = Array.isArray(tableDataMap[table]) ? tableDataMap[table] : [];
    totalRows += rows.length;

    const jsonBuf = Buffer.from(JSON.stringify(rows, null, 2), 'utf8');
    const csvBuf = Buffer.from(toUtf8BomCsv(rows), 'utf8');

    const jsonFile = `${table}.json`;
    const csvFile = `${table}.csv`;
    fs.writeFileSync(path.join(snapDir, jsonFile), jsonBuf);
    fs.writeFileSync(path.join(snapDir, csvFile), csvBuf);

    tablesManifest[table] = {
      row_count: rows.length,
      json_file: jsonFile,
      json_bytes: jsonBuf.length,
      json_sha256: sha256(jsonBuf),
      csv_file: csvFile,
      csv_bytes: csvBuf.length,
      csv_sha256: sha256(csvBuf),
    };
  }

  const manifest = {
    schema_version: '1.0',
    created_at: new Date().toISOString(),
    source_mode: sourceMode,
    supabase_host: supabaseHost,
    snapshot_dir: snapDir,
    total_rows: totalRows,
    tables: tablesManifest,
  };
  fs.writeFileSync(path.join(snapDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  const latest = {
    updated_at: manifest.created_at,
    snapshot_dir: snapDir,
    source_mode: sourceMode,
    total_rows: totalRows,
    row_counts: Object.fromEntries(TABLES.map((t) => [t, tablesManifest[t].row_count])),
  };
  fs.writeFileSync(path.join(outBase, 'LATEST.json'), JSON.stringify(latest, null, 2), 'utf8');

  const pruned = pruneOldSnapshots(snapshotsRoot, keepCount);
  return { manifest, latest, pruned };
}

function verifySnapshot(snapDir) {
  const manifestPath = path.join(snapDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, errors: [`Missing manifest.json in ${snapDir}`] };
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const errors = [];
  const counts = {};

  for (const table of TABLES) {
    const info = manifest.tables?.[table];
    if (!info) {
      errors.push(`Missing table entry in manifest: ${table}`);
      continue;
    }
    const jsonPath = path.join(snapDir, info.json_file);
    const csvPath = path.join(snapDir, info.csv_file);
    if (!fs.existsSync(jsonPath)) {
      errors.push(`Missing JSON file: ${info.json_file}`);
      continue;
    }
    if (!fs.existsSync(csvPath)) {
      errors.push(`Missing CSV file: ${info.csv_file}`);
      continue;
    }
    const jsonBuf = fs.readFileSync(jsonPath);
    const csvBuf = fs.readFileSync(csvPath);
    if (sha256(jsonBuf) !== info.json_sha256) {
      errors.push(`SHA-256 mismatch on ${info.json_file}`);
    }
    if (sha256(csvBuf) !== info.csv_sha256) {
      errors.push(`SHA-256 mismatch on ${info.csv_file}`);
    }
    if (csvBuf.length < 3 || csvBuf[0] !== 0xef || csvBuf[1] !== 0xbb || csvBuf[2] !== 0xbf) {
      errors.push(`Missing UTF-8 BOM on ${info.csv_file}`);
    }
    const parsed = JSON.parse(jsonBuf.toString('utf8'));
    if (!Array.isArray(parsed) || parsed.length !== info.row_count) {
      errors.push(`Row count mismatch on ${table}: manifest=${info.row_count}, actual=${Array.isArray(parsed) ? parsed.length : 'non-array'}`);
    }
    counts[table] = Array.isArray(parsed) ? parsed.length : -1;
  }

  return { ok: errors.length === 0, snapshot_dir: snapDir, counts, errors };
}

async function runSelfTest() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'edu-supa-backup-test-'));
  try {
    // 1. Multi-page pagination test (> 1000 rows) + sb_secret_ header check
    const mockRows = Array.from({ length: 1205 }, (_, i) => ({
      id: i + 1,
      learner_name: `Học viên "Test", #${i + 1}`,
      note: 'Có dấu tiếng Việt\nxuống dòng',
      meta: { idx: i + 1 },
    }));
    const seenAuthHeaders = [];
    const mockFetch = async (url, opts) => {
      seenAuthHeaders.push('Authorization' in (opts.headers || {}));
      const range = String(opts.headers?.Range || '0-999');
      const [s, e] = range.split('-').map((x) => parseInt(x, 10));
      const isBig = url.includes('/edu_quiz_attempts?');
      const source = isBig ? mockRows : [{ id: 1, label: 'ok' }];
      const slice = source.slice(s, e + 1);
      const endIdx = s + Math.max(0, slice.length - 1);
      return {
        ok: true,
        status: slice.length < source.length ? 206 : 200,
        headers: { get: (k) => (k.toLowerCase() === 'content-range' ? `${s}-${endIdx}/${source.length}` : null) },
        json: async () => slice,
        text: async () => JSON.stringify(slice),
      };
    };

    const dataMap = {};
    for (const table of TABLES) {
      dataMap[table] = await fetchTableAll('https://mock.supabase.co', 'sb_secret_test_key_123456', table, mockFetch);
    }
    assert.equal(dataMap.edu_quiz_attempts.length, 1205, 'Pagination must fetch all 1205 rows');
    assert.equal(seenAuthHeaders.every((v) => v === false), true, 'sb_secret_ must omit Authorization Bearer');

    const { manifest } = writeSnapshot(dataMap, tmpRoot, 'mock.supabase.co', 2, 'self-test');
    const ver = verifySnapshot(manifest.snapshot_dir);
    assert.equal(ver.ok, true, `Expected verify PASS, got ${JSON.stringify(ver.errors)}`);

    const latest = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'LATEST.json'), 'utf8'));
    assert.equal(latest.row_counts.edu_quiz_attempts, 1205);

    const csvText = fs.readFileSync(path.join(manifest.snapshot_dir, 'edu_quiz_attempts.csv'), 'utf8');
    assert.ok(csvText.startsWith('\uFEFF'), 'CSV must include UTF-8 BOM');
    assert.ok(csvText.includes('"Học viên ""Test"", #1"'), 'CSV must RFC-4180 escape quotes and commas');

    // 2. Tamper detection MUST fail verify
    fs.appendFileSync(path.join(manifest.snapshot_dir, 'edu_prompt_feedbacks.json'), ' ');
    const badVer = verifySnapshot(manifest.snapshot_dir);
    assert.equal(badVer.ok, false, 'Tampered snapshot must fail SHA-256 verification');

    console.log(JSON.stringify({ ok: true, selfTest: 'backup_supabase_local', paginatedRows: 1205, tamperDetected: true }, null, 2));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args['self-test']) {
    await runSelfTest();
    return;
  }

  if (args.verify) {
    const result = verifySnapshot(String(args.verify));
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exit(1);
    return;
  }

  const outBase = String(args['out-dir'] || process.env.EDU_BACKUP_DIR || DEFAULT_BACKUP_BASE);
  const keepCount = parseInt(String(args.keep || '30'), 10) || 30;

  if (args['from-json-dir']) {
    const srcDir = String(args['from-json-dir']);
    if (!fs.existsSync(srcDir)) {
      console.error(`ERR: --from-json-dir does not exist: ${srcDir}`);
      process.exit(1);
    }
    const tableDataMap = {};
    for (const table of TABLES) {
      const fp = path.join(srcDir, `${table}.json`);
      if (!fs.existsSync(fp)) {
        console.error(`ERR: Missing table JSON file in ${srcDir}: ${table}.json`);
        process.exit(1);
      }
      tableDataMap[table] = JSON.parse(fs.readFileSync(fp, 'utf8'));
    }
    const host = String(args.host || 'gbvetyusaaxrvyzzbygj.supabase.co');
    const result = writeSnapshot(tableDataMap, outBase, host, keepCount, 'from-json-dir');
    console.log(JSON.stringify({ ok: true, mode: 'from-json-dir', ...result }, null, 2));
    return;
  }

  const { url, key } = getSupabaseCreds();
  if (!url || !key) {
    console.error(
      'ERR: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. ' +
        'Set them in environment or .env.local (gitignored) before running backup:supabase.'
    );
    process.exit(1);
  }

  const host = new URL(url).hostname;
  const tableDataMap = {};
  for (const table of TABLES) {
    tableDataMap[table] = await fetchTableAll(url, key, table);
  }
  const result = writeSnapshot(tableDataMap, outBase, host, keepCount, 'supabase-rest');
  console.log(JSON.stringify({ ok: true, mode: 'supabase-rest', ...result }, null, 2));
}

main().catch((err) => {
  console.error('ERR:', err.message);
  process.exit(1);
});
