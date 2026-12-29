#!/usr/bin/env node
/**
 * qa_supabase_migration_gate.mjs
 * Deterministic L1 contract & security gate (< 2s, exit 1 on any violation)
 * verifying frontend <-> backend <-> migration <-> local backup parity.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const errors = [];
const passes = [];

function pass(check, msg) {
  passes.push({ check, msg });
  console.log(`  [PASS] [${check}] ${msg}`);
}

function fail(check, msg) {
  errors.push({ check, msg });
  console.error(`  [FAIL] [${check}] ${msg}`);
}

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function extractStringArray(src, regex, label) {
  const m = src.match(regex);
  if (!m) {
    throw new Error(`Could not locate ${label}`);
  }
  const items = [];
  const itemRe = /['"]([^'"]+)['"]/g;
  let im;
  while ((im = itemRe.exec(m[1])) !== null) {
    items.push(im[1]);
  }
  return items;
}

// Check 1: Frontend <-> Backend unitAllowlist parity + thresholds
try {
  const feSrc = readText('hoinhap/app.js');
  const beSrc = readText('api/quiz-result.js');
  const feUnits = extractStringArray(feSrc, /unitAllowlist\s*:\s*\[([\s\S]*?)\]/, 'hoinhap/app.js unitAllowlist');
  const beUnits = extractStringArray(beSrc, /const APPROVED_UNITS\s*=\s*\[([\s\S]*?)\]/, 'api/quiz-result.js APPROVED_UNITS');

  const missingInBe = feUnits.filter((u) => !beUnits.includes(u));
  if (feUnits.length === 0) {
    fail('UNIT_PARITY', 'Empty unitAllowlist parsed from hoinhap/app.js');
  } else if (missingInBe.length > 0) {
    fail('UNIT_PARITY', `Units in hoinhap/app.js missing from api/quiz-result.js: ${missingInBe.join(', ')}`);
  } else {
    pass('UNIT_PARITY', `All ${feUnits.length} frontend units accepted by api/quiz-result.js (${beUnits.length} approved)`);
  }

  const hasMhf = beSrc.includes("unit === 'Nhà máy MHF'");
  const hasKv = beSrc.includes("unit === 'Phòng Kho vận'");
  const has20 = /return\s+20\s*;/.test(beSrc);
  const has25 = /return\s+25\s*;/.test(beSrc);
  if (hasMhf && hasKv && has20 && has25) {
    pass('UNIT_THRESHOLD', 'Threshold policy locked: Nhà máy MHF & Phòng Kho vận = 20, others = 25');
  } else {
    fail('UNIT_THRESHOLD', 'Threshold logic mismatch in api/quiz-result.js');
  }
} catch (err) {
  fail('UNIT_PARITY', err.message);
}

// Check 2: Prompt categories parity (prompt/data/prompts.json <-> api/prompt/feedback.js)
try {
  const prompts = JSON.parse(readText('prompt/data/prompts.json'));
  const feCats = [...new Set(prompts.map((p) => String(p.category || '').trim()).filter(Boolean))];
  const beSrc = readText('api/prompt/feedback.js');
  const beCats = extractStringArray(beSrc, /const allowedCategories\s*=\s*\[([\s\S]*?)\]/, 'api/prompt/feedback.js allowedCategories');
  const missingCats = feCats.filter((c) => !beCats.includes(c));
  if (feCats.length === 0) {
    fail('PROMPT_CAT_PARITY', 'No categories parsed from prompt/data/prompts.json');
  } else if (missingCats.length > 0) {
    fail('PROMPT_CAT_PARITY', `Categories missing from api/prompt/feedback.js: ${missingCats.join(', ')}`);
  } else {
    pass('PROMPT_CAT_PARITY', `All ${feCats.length} prompt categories match api/prompt/feedback.js (${feCats.join(', ')})`);
  }
} catch (err) {
  fail('PROMPT_CAT_PARITY', err.message);
}

// Check 3: Frontend /api/... route existence & trailingSlash parity
try {
  const vercelCfg = JSON.parse(readText('vercel.json'));
  const requireTrailingSlash = Boolean(vercelCfg.trailingSlash);
  const scanFiles = [
    'hoinhap/app.js',
    'kynangsale/app.js',
    'nhuongquyen/app.js',
    'prompt/assets/app.js',
    'prompt/assets/config.js',
  ];
  const seen = new Set();
  const routeErrors = [];
  for (const rel of scanFiles) {
    const src = readText(rel);
    const re = /['"`](\/api\/[a-zA-Z0-9/_-]*)(?:\?[^'"`]*)?['"`]/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      const route = m[1];
      seen.add(route);
      if (requireTrailingSlash && !route.endsWith('/')) {
        routeErrors.push(`${rel}: '${route}' missing trailing slash (vercel.json trailingSlash=true)`);
      }
      const clean = route.replace(/^\/api\//, '').replace(/\/+$/, '');
      const candidate = path.join(ROOT, 'api', `${clean}.js`);
      if (!fs.existsSync(candidate)) {
        routeErrors.push(`${rel}: '${route}' -> missing handler file api/${clean}.js`);
      }
    }
  }
  if (routeErrors.length > 0) {
    for (const e of routeErrors) fail('API_ROUTE_PARITY', e);
  } else {
    pass('API_ROUTE_PARITY', `All ${seen.size} frontend /api/ routes exist and match trailingSlash=${requireTrailingSlash}`);
  }
} catch (err) {
  fail('API_ROUTE_PARITY', err.message);
}

// Check 4: Zero legacy Notion runtime dependency in api/ and frontend apps
try {
  const runtimeFiles = [
    ...fs.readdirSync(path.join(ROOT, 'api')).filter((f) => f.endsWith('.js')).map((f) => `api/${f}`),
    ...fs.readdirSync(path.join(ROOT, 'api/prompt')).filter((f) => f.endsWith('.js')).map((f) => `api/prompt/${f}`),
    'hoinhap/app.js',
    'kynangsale/app.js',
    'nhuongquyen/app.js',
    'prompt/assets/app.js',
    'prompt/assets/config.js',
  ];
  const hits = [];
  for (const rel of runtimeFiles) {
    const lines = readText(rel).split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (/notion/i.test(line)) {
        hits.push(`${rel}:${idx + 1}`);
      }
    });
  }
  if (hits.length > 0) {
    fail('ZERO_NOTION_RUNTIME', `Found legacy Notion references: ${hits.join(', ')}`);
  } else {
    pass('ZERO_NOTION_RUNTIME', `0 Notion references across ${runtimeFiles.length} runtime API & frontend files`);
  }
} catch (err) {
  fail('ZERO_NOTION_RUNTIME', err.message);
}

// Check 5: Migration SQL RLS & least-privilege static gate (ALL 5 tables across both migrations)
try {
  const migrationFiles = [
    {
      rel: 'supabase/migrations/20261227000000_franchise_training_progress.sql',
      tables: ['franchise_learner_progress', 'franchise_exam_attempts'],
    },
    {
      rel: 'supabase/migrations/20261229000000_edu_unified_supabase_migration.sql',
      tables: ['edu_quiz_attempts', 'edu_question_feedbacks', 'edu_prompt_feedbacks'],
    },
  ];
  const rlsIssues = [];
  for (const mig of migrationFiles) {
    const sql = readText(mig.rel).toLowerCase();
    for (const tbl of mig.tables) {
      if (!sql.includes(`alter table public.${tbl} enable row level security;`)) {
        rlsIssues.push(`${mig.rel} (${tbl}): missing ENABLE ROW LEVEL SECURITY`);
      }
      if (!sql.includes(`alter table public.${tbl} force row level security;`)) {
        rlsIssues.push(`${mig.rel} (${tbl}): missing FORCE ROW LEVEL SECURITY`);
      }
      if (!sql.includes(`revoke all on table public.${tbl} from public, anon, authenticated;`)) {
        rlsIssues.push(`${mig.rel} (${tbl}): missing REVOKE ALL FROM public, anon, authenticated`);
      }
      if (!sql.includes(`grant select, insert, update, delete on table public.${tbl} to service_role;`)) {
        rlsIssues.push(`${mig.rel} (${tbl}): missing explicit service_role grant`);
      }
    }
    const badGrants = sql.match(/grant\s+[^;]*\bto\s+[^;]*\b(anon|authenticated|public)\b/g) || [];
    if (badGrants.length > 0) {
      rlsIssues.push(`${mig.rel}: Forbidden non-service_role grant detected: ${badGrants.join(' | ')}`);
    }
  }
  if (rlsIssues.length > 0) {
    for (const issue of rlsIssues) fail('MIGRATION_RLS', issue);
  } else {
    pass('MIGRATION_RLS', 'All 5 tables across both migrations enforce ENABLE + FORCE RLS and service_role-only grants');
  }
} catch (err) {
  fail('MIGRATION_RLS', err.message);
}

// Check 6: Verify latest local backup snapshot if present on this PC
try {
  const backupBase = process.env.EDU_BACKUP_DIR || 'D:\\TRILONG-backup\\edu-banhmimahai-web';
  const latestPath = path.join(backupBase, 'LATEST.json');
  if (fs.existsSync(latestPath)) {
    const latest = JSON.parse(fs.readFileSync(latestPath, 'utf8'));
    const snapDir = latest.snapshot_dir;
    if (!snapDir || !fs.existsSync(snapDir)) {
      fail('LOCAL_BACKUP', `LATEST.json points to missing snapshot_dir: ${snapDir}`);
    } else {
      const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/backup_supabase_local.mjs'), '--verify', snapDir], {
        encoding: 'utf8',
      });
      const res = JSON.parse(out);
      if (res.ok) {
        pass('LOCAL_BACKUP', `Latest local snapshot verified: ${snapDir} (${JSON.stringify(res.counts)})`);
      } else {
        fail('LOCAL_BACKUP', `Snapshot verification failed: ${JSON.stringify(res.errors)}`);
      }
    }
  } else {
    pass('LOCAL_BACKUP', `Skipped (no local LATEST.json at ${latestPath})`);
  }
} catch (err) {
  fail('LOCAL_BACKUP', err.message);
}

// Check 7: Origin allowlist & CORS hygiene gate (incl. api/prompt/feedback.js & missing Origin/Referer rejection)
try {
  const hygieneIssues = [];
  for (const rel of ['api/_supabase-edu.js', 'api/_supabase-franchise.js', 'api/prompt/feedback.js']) {
    const src = readText(rel);
    const lines = src.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (/\.endsWith\(['"]\.vercel\.app['"]\)/.test(line) && !line.includes('-nguyenlong5238-s-projects.vercel.app')) {
        hygieneIssues.push(`${rel}:${idx + 1}: overly broad .vercel.app allowlist (must pin -nguyenlong5238-s-projects.vercel.app)`);
      }
    });
  }
  const supaEduSrc = readText('api/_supabase-edu.js');
  if (!supaEduSrc.includes("requireOriginForPost && req.method === 'POST' && !originHeader")) {
    hygieneIssues.push('api/_supabase-edu.js: missing non-local POST Origin/Referer requirement');
  }
  const promptFbSrc = readText('api/prompt/feedback.js');
  if (!promptFbSrc.includes('isOriginLocal') || !promptFbSrc.includes('Boolean(isLocalReq &&')) {
    hygieneIssues.push('api/prompt/feedback.js: localhost origin must be gated by isLocalReq');
  }
  for (const rel of [
    'api/question-feedback.js',
    'api/franchise-question-feedback.js',
    'api/kynangsale-question-feedback.js',
  ]) {
    const src = readText(rel);
    if (/originHeader\s*\|\|\s*['"]\*['"]/.test(src)) {
      hygieneIssues.push(`${rel}: forbidden wildcard CORS fallback (originHeader || '*')`);
    }
  }
  if (hygieneIssues.length > 0) {
    for (const issue of hygieneIssues) fail('ORIGIN_ALLOWLIST_HYGIENE', issue);
  } else {
    pass('ORIGIN_ALLOWLIST_HYGIENE', 'Strict team-scoped Vercel allowlist, no prod localhost bypass, missing Origin rejected on POST, no wildcard CORS');
  }
} catch (err) {
  fail('ORIGIN_ALLOWLIST_HYGIENE', err.message);
}

// Check 8: DATASET_VERSION parity across ALL 3 portals (hoinhap, kynangsale, nhuongquyen)
try {
  const checks = [
    { name: 'hoinhap', fe: 'hoinhap/app.js', be: 'api/quiz-result.js', re: /const\s+DATASET_VERSION\s*=\s*['"]([^'"]+)['"]/ },
    { name: 'kynangsale', fe: 'kynangsale/app.js', be: 'api/kynangsale-quiz-result.js', re: /const\s+DATASET_VERSION\s*=\s*['"]([^'"]+)['"]/ },
    { name: 'nhuongquyen', fe: 'nhuongquyen/app.js', be: 'api/_supabase-franchise.js', re: /const\s+DATASET_VERSION\s*=\s*['"]([^'"]+)['"]/ },
  ];
  const dvIssues = [];
  for (const c of checks) {
    const feMatch = readText(c.fe).match(c.re);
    const beMatch = readText(c.be).match(c.re);
    if (!feMatch || !beMatch) {
      dvIssues.push(`${c.name}: could not parse DATASET_VERSION in ${c.fe} or ${c.be}`);
    } else if (feMatch[1] !== beMatch[1]) {
      dvIssues.push(`${c.name}: mismatch ${c.fe}=${feMatch[1]} vs ${c.be}=${beMatch[1]}`);
    }
  }
  if (dvIssues.length > 0) {
    for (const issue of dvIssues) fail('DATASET_VERSION_PARITY', issue);
  } else {
    pass('DATASET_VERSION_PARITY', 'DATASET_VERSION locked across all 3 portals (hoinhap, kynangsale, nhuongquyen)');
  }
} catch (err) {
  fail('DATASET_VERSION_PARITY', err.message);
}

console.log(`\nQA SUPABASE MIGRATION GATE: ${passes.length} passed, ${errors.length} failed.`);
if (errors.length > 0) {
  process.exit(1);
}
