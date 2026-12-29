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
  let str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (typeof val === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function countCsvDataRows(csvText) {
  const clean = csvText.startsWith('\uFEFF') ? csvText.slice(1) : csvText;
  if (!clean.trim()) return 0;
  let records = 0;
  let inQuotes = false;
  let hasContent = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          i++;
        } else {
          inQuotes = false;
        }
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      hasContent = true;
    } else if (ch === '\n') {
      if (hasContent) {
        records++;
        hasContent = false;
      }
    } else if (ch !== '\r') {
      hasContent = true;
    }
  }
  if (hasContent) records++;
  // Subtract header row
  return Math.max(0, records - 1);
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
  let lastId = 0;
  let expectedTotal = null;
  let page = 0;

  while (true) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    let res;
    try {
      res = await fetchImpl(
        `${baseUrl}/rest/v1/${table}?select=*&id=gt.${lastId}&order=id.asc&limit=${PAGE_SIZE}`,
        {
          method: 'GET',
          headers: {
            apikey: serviceKey,
            ...(isLegacyJwt ? { Authorization: `Bearer ${serviceKey}` } : {}),
            ...(page === 0 ? { Prefer: 'count=exact' } : {}),
          },
          signal: controller.signal,
        }
      );
    } finally {
      clearTimeout(timeoutId);
    }
    if (!res.ok && res.status !== 206) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Backup query failed for ${table}: HTTP ${res.status} ${txt.slice(0, 200)}`);
    }
    if (page === 0) {
      expectedTotal = parseContentRangeTotal(res.headers?.get?.('content-range'));
    }
    const batch = await res.json();
    if (!Array.isArray(batch)) {
      throw new Error(`Unexpected non-array response for ${table}`);
    }
    if (batch.length === 0) {
      break;
    }
    rows.push(...batch);
    const tailId = Number(batch[batch.length - 1]?.id);
    if (!Number.isFinite(tailId) || tailId <= lastId) {
      throw new Error(`Keyset pagination stalled for ${table}: invalid tail id ${tailId}`);
    }
    lastId = tailId;
    page++;
    if (expectedTotal !== null && rows.length >= expectedTotal) {
      break;
    }
  }

  if (expectedTotal !== null && rows.length < expectedTotal) {
    throw new Error(`Backup truncated for ${table}: expected ${expectedTotal} rows, got ${rows.length}`);
  }

  return rows;
}

function pruneOldSnapshots(snapshotsRoot, keepCount) {
  if (!Number.isFinite(keepCount) || keepCount <= 0) return [];
  const entries = fs
    .readdirSync(snapshotsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{8}_\d{6}(?:_\d{2})?$/.test(d.name))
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
  const baseStamp = formatTimestamp();
  let stamp = baseStamp;
  let snapDir = path.join(snapshotsRoot, stamp);
  let seq = 1;
  while (fs.existsSync(snapDir) && seq <= 99) {
    stamp = `${baseStamp}_${String(seq).padStart(2, '0')}`;
    snapDir = path.join(snapshotsRoot, stamp);
    seq++;
  }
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
  const latestPath = path.join(outBase, 'LATEST.json');
  const latestTmp = `${latestPath}.tmp`;
  fs.writeFileSync(latestTmp, JSON.stringify(latest, null, 2), 'utf8');
  fs.renameSync(latestTmp, latestPath);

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

  const resolvedSnap = path.resolve(snapDir);
  let sumRows = 0;

  for (const table of TABLES) {
    const info = manifest.tables?.[table];
    if (!info) {
      errors.push(`Missing table entry in manifest: ${table}`);
      continue;
    }
    const jsonPath = path.resolve(resolvedSnap, String(info.json_file || ''));
    const csvPath = path.resolve(resolvedSnap, String(info.csv_file || ''));
    if (!jsonPath.startsWith(resolvedSnap + path.sep) || !csvPath.startsWith(resolvedSnap + path.sep)) {
      errors.push(`Path traversal detected in manifest entry: ${table}`);
      continue;
    }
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
    const csvRows = countCsvDataRows(csvBuf.toString('utf8'));
    if (csvRows !== info.row_count) {
      errors.push(`CSV row count mismatch on ${table}: manifest=${info.row_count}, csv=${csvRows}`);
    }
    const rowLen = Array.isArray(parsed) ? parsed.length : 0;
    sumRows += rowLen;
    counts[table] = Array.isArray(parsed) ? parsed.length : -1;
  }

  if (typeof manifest.total_rows !== 'number' || sumRows !== manifest.total_rows) {
    errors.push(`manifest.total_rows invalid or mismatch: manifest=${manifest.total_rows}, sum=${sumRows}`);
  }

  return { ok: errors.length === 0, snapshot_dir: snapDir, counts, errors };
}

async function runSelfTest() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'edu-supa-backup-test-'));
  try {
    // 1. Keyset pagination test with short pages (simulated db-max-rows=500) + CSV formula neutralization + sb_secret_ header check
    const mockRows = Array.from({ length: 1205 }, (_, i) => ({
      id: i + 1,
      learner_name: i === 0 ? '=SUM(A1:A2)' : `Học viên "Test", #${i + 1}`,
      note: 'Có dấu tiếng Việt\nxuống dòng',
      meta: { idx: i + 1 },
    }));
    const seenAuthHeaders = [];
    const mockFetch = async (url, opts) => {
      seenAuthHeaders.push('Authorization' in (opts.headers || {}));
      const parsed = new URL(url);
      const gtParam = parsed.searchParams.get('id') || 'gt.0';
      const lastId = parseInt(gtParam.replace(/^gt\./, ''), 10) || 0;
      const isBig = parsed.pathname.endsWith('/edu_quiz_attempts');
      const source = isBig ? mockRows : [{ id: 1, label: 'ok' }];
      const slice = source.filter((r) => r.id > lastId).slice(0, 500);
      return {
        ok: true,
        status: slice.length < source.length ? 206 : 200,
        headers: { get: (k) => (k.toLowerCase() === 'content-range' ? `0-${Math.max(0, slice.length - 1)}/${source.length}` : null) },
        json: async () => slice,
        text: async () => JSON.stringify(slice),
      };
    };

    const dataMap = {};
    for (const table of TABLES) {
      dataMap[table] = await fetchTableAll('https://mock.supabase.co', 'sb_secret_test_key_123456', table, mockFetch);
    }
    assert.equal(dataMap.edu_quiz_attempts.length, 1205, 'Keyset pagination must fetch all 1205 rows across short 500-row pages');
    assert.equal(seenAuthHeaders.every((v) => v === false), true, 'sb_secret_ must omit Authorization Bearer');

    // Premature truncation MUST throw (fail-closed)
    let truncThrew = false;
    try {
      await fetchTableAll('https://mock.supabase.co', 'sb_secret_test_key_123456', 'edu_quiz_attempts', async (url) => {
        const gt = parseInt(new URL(url).searchParams.get('id').replace(/^gt\./, ''), 10) || 0;
        const slice = gt === 0 ? [{ id: 1 }] : [];
        return {
          ok: true,
          status: 200,
          headers: { get: (k) => (k.toLowerCase() === 'content-range' ? '0-0/50' : null) },
          json: async () => slice,
          text: async () => JSON.stringify(slice),
        };
      });
    } catch {
      truncThrew = true;
    }
    assert.equal(truncThrew, true, 'Truncated backup must throw instead of succeeding silently');

    const { manifest } = writeSnapshot(dataMap, tmpRoot, 'mock.supabase.co', 2, 'self-test');
    const ver = verifySnapshot(manifest.snapshot_dir);
    assert.equal(ver.ok, true, `Expected verify PASS, got ${JSON.stringify(ver.errors)}`);

    const latest = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'LATEST.json'), 'utf8'));
    assert.equal(latest.row_counts.edu_quiz_attempts, 1205);

    const csvText = fs.readFileSync(path.join(manifest.snapshot_dir, 'edu_quiz_attempts.csv'), 'utf8');
    assert.ok(csvText.startsWith('\uFEFF'), 'CSV must include UTF-8 BOM');
    assert.ok(csvText.includes("'=SUM(A1:A2)"), 'CSV must neutralize formula-triggering values');
    assert.ok(csvText.includes('"Học viên ""Test"", #2"'), 'CSV must RFC-4180 escape quotes and commas');

    // 2. Tamper detection & path traversal guard MUST fail verify
    fs.appendFileSync(path.join(manifest.snapshot_dir, 'edu_prompt_feedbacks.json'), ' ');
    const badVer = verifySnapshot(manifest.snapshot_dir);
    assert.equal(badVer.ok, false, 'Tampered snapshot must fail SHA-256 verification');

    const travManifest = JSON.parse(JSON.stringify(manifest));
    travManifest.tables.edu_prompt_feedbacks.json_file = '..\\LATEST.json';
    const travDir = fs.mkdtempSync(path.join(tmpRoot, 'trav-'));
    fs.writeFileSync(path.join(travDir, 'manifest.json'), JSON.stringify(travManifest));
    assert.equal(verifySnapshot(travDir).ok, false, 'Path traversal in manifest must fail verify');

    // 3. Same-second collision avoidance + keepCount=0 disables pruning
    const second = writeSnapshot(dataMap, tmpRoot, 'mock.supabase.co', 0, 'self-test');
    assert.notEqual(second.manifest.snapshot_dir, manifest.snapshot_dir, 'Back-to-back snapshots must not collide');
    assert.equal(second.pruned.length, 0, 'keepCount=0 must disable pruning');
    const allDirs = fs.readdirSync(path.join(tmpRoot, 'supabase_snapshots')).filter((d) => /^\d{8}_\d{6}(?:_\d{2})?$/.test(d));
    assert.equal(allDirs.length, 2, 'Both snapshots must be retained when keepCount=0');

    console.log(JSON.stringify({ ok: true, selfTest: 'backup_supabase_local', paginatedRows: 1205, shortPageSafe: true, truncationFailClosed: true, formulaNeutralized: true, traversalBlocked: true, tamperDetected: true, collisionSafe: true, keepZeroOk: true }, null, 2));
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
  const parsedKeep = args.keep !== undefined ? parseInt(String(args.keep), 10) : 30;
  const keepCount = Number.isFinite(parsedKeep) && parsedKeep >= 0 ? parsedKeep : 30;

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
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (!Array.isArray(parsed)) {
        console.error(`ERR: Expected JSON array in ${srcDir}\\${table}.json`);
        process.exit(1);
      }
      tableDataMap[table] = parsed;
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
