#!/usr/bin/env node
/**
 * migrate_notion_to_supabase.mjs
 *
 * Exports 100% of historical rows from the 4 legacy edu-banhmimahai Notion databases
 * into a SHA-256 verified local PC archive (JSON + UTF-8 BOM CSV), generates idempotent
 * PostgreSQL backfill SQL batches, and optionally backfills via Supabase REST API.
 *
 * Modes:
 *   node scripts/migrate_notion_to_supabase.mjs --export-only [--out-dir <dir>]
 *   node scripts/migrate_notion_to_supabase.mjs --generate-sql --archive-dir <dir> [--batch-size 40]
 *   node scripts/migrate_notion_to_supabase.mjs --backfill --archive-dir <dir>
 *
 * Never prints any token or secret value.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const NOTION_VERSION = '2022-06-28';
const DEFAULT_BACKUP_ROOT = 'D:\\TRILONG-backup\\edu-banhmimahai-web';
const FALLBACK_NOTION_ENV = 'd:\\TRILONG-tools\\notion-ai\\.env';

const DEFAULT_DB_IDS = {
  quiz_hoinhap: process.env.NOTION_QUIZ_RESULT_DATA_SOURCE_ID || '3a6655b6-1eba-8173-a8d1-cb66b3a007eb',
  quiz_kynangsale: process.env.NOTION_KYNANGSALE_QUIZ_RESULT_DATA_SOURCE_ID || '3db655b6-1eba-81bb-8d79-e1377db471a7',
  question_feedback: process.env.NOTION_FEEDBACK_DATA_SOURCE_ID || '3a6655b6-1eba-811d-a53c-ca2e75d587cf',
  prompt_feedback: process.env.NOTION_PROMPT_FEEDBACK_DATA_SOURCE_ID || 'bba3d984-8b25-4ef1-8938-7f5a56430747',
};

const VALID_STATUSES = new Set(['Mới', 'Đang xử lý', 'Đã xử lý', 'Đóng']);
const VALID_PROMPT_CATEGORIES = new Set(['Hệ thống', 'Lõi', 'Tình huống']);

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
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const idx = line.indexOf('=');
      const k = line.slice(0, idx).trim();
      if (k !== key) continue;
      return line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    }
  } catch {}
  return '';
}

function getNotionToken() {
  return (
    String(process.env.NOTION_TOKEN || '').trim() ||
    readEnvFileValue(path.join(process.cwd(), '.env.local'), 'NOTION_TOKEN') ||
    readEnvFileValue(path.join(process.cwd(), '.env.production.local'), 'NOTION_TOKEN') ||
    readEnvFileValue(FALLBACK_NOTION_ENV, 'NOTION_TOKEN')
  );
}

function getSupabaseCreds() {
  const url = (
    String(process.env.SUPABASE_URL || '').trim() ||
    readEnvFileValue(path.join(process.cwd(), '.env.local'), 'SUPABASE_URL') ||
    readEnvFileValue(path.join(process.cwd(), '.env.production.local'), 'SUPABASE_URL')
  ).replace(/\/+$/, '');
  const key =
    String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() ||
    readEnvFileValue(path.join(process.cwd(), '.env.local'), 'SUPABASE_SERVICE_ROLE_KEY') ||
    readEnvFileValue(path.join(process.cwd(), '.env.production.local'), 'SUPABASE_SERVICE_ROLE_KEY');
  return { url, key };
}

function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

function sha256Buffer(buf) {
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

function toUtf8BomCsv(rows, columns) {
  const header = columns.map(escapeCsvCell).join(',');
  const lines = rows.map((row) => columns.map((col) => escapeCsvCell(row[col])).join(','));
  return '\uFEFF' + [header, ...lines].join('\r\n') + '\r\n';
}

function getTextProp(props, names) {
  const list = Array.isArray(names) ? names : [names];
  for (const name of list) {
    const p = props?.[name];
    if (!p) continue;
    if (p.type === 'title' && Array.isArray(p.title)) {
      return p.title.map((t) => t.plain_text || '').join('').trim();
    }
    if (p.type === 'rich_text' && Array.isArray(p.rich_text)) {
      return p.rich_text.map((t) => t.plain_text || '').join('').trim();
    }
    if (p.type === 'select' && p.select?.name) {
      return String(p.select.name).trim();
    }
    if (p.type === 'status' && p.status?.name) {
      return String(p.status.name).trim();
    }
    if (p.type === 'url' && p.url) {
      return String(p.url).trim();
    }
    if (p.type === 'email' && p.email) {
      return String(p.email).trim();
    }
    if (p.type === 'phone_number' && p.phone_number) {
      return String(p.phone_number).trim();
    }
  }
  return '';
}

function getNumberProp(props, names, fallback = 0) {
  const list = Array.isArray(names) ? names : [names];
  for (const name of list) {
    const p = props?.[name];
    if (p && p.type === 'number' && typeof p.number === 'number' && Number.isFinite(p.number)) {
      return p.number;
    }
  }
  return fallback;
}

function getDateProp(props, names) {
  const list = Array.isArray(names) ? names : [names];
  for (const name of list) {
    const p = props?.[name];
    if (p && p.type === 'date' && p.date?.start) {
      const s = String(p.date.start).trim();
      if (!Number.isNaN(Date.parse(s))) return s;
    }
  }
  return null;
}

function parseIsoSafe(val, fallback) {
  if (val && typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return new Date(val).toISOString();
  }
  return fallback;
}

async function queryNotionDatabaseAll(dbId, token, label) {
  const all = [];
  let cursor = null;
  let pageNo = 0;

  while (true) {
    pageNo++;
    const body = { page_size: 100 };
    if (cursor) body.start_cursor = cursor;

    let res = null;
    for (let attempt = 1; attempt <= 5; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        res = await fetch(`https://api.notion.com/v1/databases/${dbId}/query`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Notion-Version': NOTION_VERSION,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) break;
        if (res.status === 429 || res.status >= 500) {
          const waitMs = Math.min(5000, 400 * Math.pow(2, attempt - 1));
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        const errText = await res.text().catch(() => '');
        throw new Error(`Notion HTTP ${res.status} on ${label} (${dbId}): ${errText.slice(0, 200)}`);
      } catch (err) {
        clearTimeout(timer);
        if (attempt === 5) throw err;
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }

    if (!res || !res.ok) {
      throw new Error(`Failed querying Notion DB ${label} (${dbId})`);
    }
    const data = await res.json();
    const results = Array.isArray(data.results) ? data.results : [];
    all.push(...results);
    if (!data.has_more || !data.next_cursor) break;
    cursor = data.next_cursor;
  }

  return all;
}

function normalizeQuizRows(pages, sourceKey, report) {
  const rows = [];
  for (const page of pages) {
    const props = page.properties || {};
    const pageId = page.id;
    const rawAttemptId = getTextProp(props, ['Result ID']);
    const attemptId = rawAttemptId || `legacy_notion_${pageId}`;
    const pageUrl = getTextProp(props, ['URL']) || null;
    const unit = getTextProp(props, ['Đơn vị']);
    const learnerName = getTextProp(props, ['Họ tên']) || '(Không rõ)';
    const contact = getTextProp(props, ['SĐT / Email']);

    let portal = 'hoinhap';
    if (sourceKey === 'quiz_kynangsale') {
      portal = 'kynangsale';
    } else if (
      (pageUrl && pageUrl.toLowerCase().includes('nhuongquyen')) ||
      (unit === 'Bộ phận Phát triển nhượng quyền' && (!pageUrl || !pageUrl.toLowerCase().includes('hoinhap')))
    ) {
      portal = 'nhuongquyen';
    }

    const defaultTotal = portal === 'kynangsale' ? 60 : 30;
    const defaultThreshold =
      portal === 'kynangsale' ? 48 : portal === 'nhuongquyen' ? 20 : unit === 'Nhà máy MHF' || unit === 'Phòng Kho vận' ? 20 : 25;

    const totalRaw = Math.round(getNumberProp(props, ['Tổng số câu'], defaultTotal));
    const total = totalRaw > 0 ? totalRaw : defaultTotal;
    const thresholdRaw = Math.round(getNumberProp(props, ['Ngưỡng đạt'], defaultThreshold));
    const threshold = thresholdRaw >= 0 ? thresholdRaw : defaultThreshold;
    const scoreRaw = Math.round(getNumberProp(props, ['Điểm'], 0));
    const score = Math.max(0, scoreRaw);
    const wrong = Math.max(0, Math.round(getNumberProp(props, ['Số câu sai'], 0)));
    const unanswered = Math.max(0, Math.round(getNumberProp(props, ['Số câu chưa trả lời'], 0)));

    const statusText = getTextProp(props, ['Kết quả']);
    const passed = statusText ? statusText === 'Đạt' : score >= threshold;

    const createdIso = parseIsoSafe(page.created_time, new Date().toISOString());
    const startedRaw = getDateProp(props, ['Thời gian bắt đầu']);
    const startedAt = startedRaw ? parseIsoSafe(startedRaw, null) : null;
    const submittedAt = parseIsoSafe(getDateProp(props, ['Thời gian nộp']), createdIso);

    const durSecRaw = getNumberProp(props, ['Thời lượng (giây)'], 0);
    const durationSeconds = Math.max(0, Math.round(durSecRaw));
    const durMinRaw = getNumberProp(props, ['Thời lượng (phút)'], Math.round((durationSeconds / 60) * 100) / 100);
    const durationMinutes = Math.max(0, Math.round(durMinRaw * 100) / 100);

    const mode = getTextProp(props, ['Chế độ']) || 'Thi chính thức';
    const datasetVersion = getTextProp(props, ['Dataset version']) || '';

    let storeAddress = '';
    if (portal === 'nhuongquyen') {
      const m = learnerName.match(/\(([^)]+)\)\s*$/);
      if (m) storeAddress = m[1].trim().slice(0, 200);
    }

    rows.push({
      attempt_id: attemptId,
      portal,
      learner_name: learnerName.slice(0, 300),
      unit: unit.slice(0, 200),
      contact_identifier: contact.slice(0, 200),
      store_address: storeAddress,
      score,
      total,
      threshold,
      passed,
      wrong,
      unanswered,
      mode,
      dataset_version: datasetVersion,
      page_url: pageUrl,
      question_ids: [],
      answers: {},
      started_at: startedAt,
      submitted_at: submittedAt,
      duration_seconds: durationSeconds,
      duration_minutes: durationMinutes,
      legacy_notion_page_id: pageId,
      created_at: createdIso,
    });
  }

  return rows;
}

function deduplicateQuizAttempts(allRows, report) {
  const byAttempt = new Map();
  for (const row of allRows) {
    const existing = byAttempt.get(row.attempt_id);
    if (!existing) {
      byAttempt.set(row.attempt_id, row);
      continue;
    }
    const preferNew =
      row.score > existing.score ||
      (row.score === existing.score && row.submitted_at < existing.submitted_at);
    const dropped = preferNew ? existing : row;
    const kept = preferNew ? row : existing;
    byAttempt.set(row.attempt_id, kept);
    report.deduplicated_quiz_attempts.push({
      attempt_id: row.attempt_id,
      kept_page_id: kept.legacy_notion_page_id,
      dropped_page_id: dropped.legacy_notion_page_id,
      kept_score: kept.score,
      dropped_score: dropped.score,
    });
  }
  return Array.from(byAttempt.values());
}

function normalizeQuestionFeedbacks(pages, report) {
  const rows = [];
  for (const page of pages) {
    const props = page.properties || {};
    const pageId = page.id;
    const pageUrl = getTextProp(props, ['URL']) || null;
    const urlLow = (pageUrl || '').toLowerCase();

    let portal = 'hoinhap';
    if (urlLow.includes('kynangsale')) portal = 'kynangsale';
    else if (urlLow.includes('nhuongquyen')) portal = 'nhuongquyen';

    const rawStatus = getTextProp(props, ['Trạng thái']) || 'Mới';
    let status = rawStatus;
    if (!VALID_STATUSES.has(status)) {
      report.sanitized_rows.push({
        table: 'edu_question_feedbacks',
        legacy_notion_page_id: pageId,
        field: 'status',
        original: rawStatus,
        normalized: 'Mới',
      });
      status = 'Mới';
    }

    let feedbackText = getTextProp(props, ['Góp ý']);
    if (!feedbackText) {
      report.sanitized_rows.push({
        table: 'edu_question_feedbacks',
        legacy_notion_page_id: pageId,
        field: 'feedback_text',
        original: '',
        normalized: '(Trống)',
      });
      feedbackText = '(Trống)';
    } else if (feedbackText.length > 1000) {
      report.sanitized_rows.push({
        table: 'edu_question_feedbacks',
        legacy_notion_page_id: pageId,
        field: 'feedback_text',
        original_length: feedbackText.length,
        normalized_length: 1000,
      });
      feedbackText = feedbackText.slice(0, 1000);
    }

    const learnerRaw = getTextProp(props, ['Người học']) || '(Không rõ)';
    let learnerMeta = '';
    if (portal === 'kynangsale' || portal === 'nhuongquyen') {
      const m = learnerRaw.match(/\(([^)]+)\)\s*$/);
      if (m) learnerMeta = m[1].trim().slice(0, 200);
    }

    const rawMode = getTextProp(props, ['Chế độ']) || 'Luyện tập';
    const mode = rawMode === 'Thi' || rawMode.toLowerCase() === 'test' ? 'Thi' : 'Luyện tập';

    const createdIso = parseIsoSafe(page.created_time, new Date().toISOString());
    const submittedAt = parseIsoSafe(getDateProp(props, ['Thời gian gửi']), createdIso);

    rows.push({
      portal,
      status,
      feedback_text: feedbackText,
      learner_name: learnerRaw.slice(0, 300),
      learner_meta: learnerMeta,
      stable_id: getTextProp(props, ['Stable ID']) || `legacy_${pageId.slice(0, 8)}`,
      display_number: Math.round(getNumberProp(props, ['Số câu'], 0)),
      section_no: Math.round(getNumberProp(props, ['Phần số'], 0)),
      section_name: getTextProp(props, ['Tên phần']).slice(0, 200),
      question_text: getTextProp(props, ['Câu hỏi snapshot']) || '(Không có snapshot)',
      selected_answer: getTextProp(props, ['Đáp án đã chọn']),
      correct_answer: getTextProp(props, ['Đáp án đúng']),
      mode,
      page_url: pageUrl,
      submitted_at: submittedAt,
      legacy_notion_page_id: pageId,
      created_at: createdIso,
    });
  }
  return rows;
}

function normalizePromptFeedbacks(pages, report) {
  const rows = [];
  for (const page of pages) {
    const props = page.properties || {};
    const pageId = page.id;

    let promptId = getTextProp(props, ['Prompt ID']).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!promptId || !/^[a-zA-Z0-9_-]{1,40}$/.test(promptId)) {
      const orig = getTextProp(props, ['Prompt ID']);
      promptId = (promptId || 'legacy').slice(0, 40);
      report.sanitized_rows.push({
        table: 'edu_prompt_feedbacks',
        legacy_notion_page_id: pageId,
        field: 'prompt_id',
        original: orig,
        normalized: promptId,
      });
    }

    const rawCat = getTextProp(props, ['Nhóm']) || 'Hệ thống';
    let category = rawCat;
    if (!VALID_PROMPT_CATEGORIES.has(category)) {
      report.sanitized_rows.push({
        table: 'edu_prompt_feedbacks',
        legacy_notion_page_id: pageId,
        field: 'category',
        original: rawCat,
        normalized: 'Hệ thống',
      });
      category = 'Hệ thống';
    }

    const rawStatus = getTextProp(props, ['Trạng thái']) || 'Mới';
    let status = rawStatus;
    if (!VALID_STATUSES.has(status)) {
      report.sanitized_rows.push({
        table: 'edu_prompt_feedbacks',
        legacy_notion_page_id: pageId,
        field: 'status',
        original: rawStatus,
        normalized: 'Mới',
      });
      status = 'Mới';
    }

    let feedback = getTextProp(props, ['Nội dung góp ý']);
    if (feedback.length < 5) {
      report.sanitized_rows.push({
        table: 'edu_prompt_feedbacks',
        legacy_notion_page_id: pageId,
        field: 'feedback',
        original: feedback,
        normalized: `${feedback || '(Trống)'} [legacy]`.slice(0, 1500),
      });
      feedback = `${feedback || '(Trống)'} [legacy]`.slice(0, 1500);
    } else if (feedback.length > 1500) {
      report.sanitized_rows.push({
        table: 'edu_prompt_feedbacks',
        legacy_notion_page_id: pageId,
        field: 'feedback',
        original_length: feedback.length,
        normalized_length: 1500,
      });
      feedback = feedback.slice(0, 1500);
    }

    const promptTitle = getTextProp(props, ['Tên Prompt']) || promptId;
    const title = getTextProp(props, ['Tiêu đề']) || `Góp ý ${promptId} · ${promptTitle}`;
    const createdIso = parseIsoSafe(page.created_time, new Date().toISOString());
    const submittedAt = parseIsoSafe(getDateProp(props, ['Gửi lúc']), createdIso);

    rows.push({
      title: title.slice(0, 1900),
      prompt_id: promptId,
      prompt_title: promptTitle.slice(0, 300),
      category,
      feedback,
      contributor: (getTextProp(props, ['Người góp ý']) || 'Đồng nghiệp Nhà Má Hải').slice(0, 200),
      status,
      source_url: getTextProp(props, ['Nguồn']) || null,
      submitted_at: submittedAt,
      legacy_notion_page_id: pageId,
      created_at: createdIso,
    });
  }
  return rows;
}

function writeFileWithHash(filePath, content) {
  const buf = Buffer.from(content, 'utf8');
  fs.writeFileSync(filePath, buf);
  return {
    file: path.basename(filePath),
    bytes: buf.length,
    sha256: sha256Buffer(buf),
  };
}

async function runExportOnly(args) {
  const token = getNotionToken();
  if (!token) {
    console.error('ERR: NOTION_TOKEN not found in env or fallback .env file.');
    process.exit(1);
  }

  const outBase = String(args['out-dir'] || DEFAULT_BACKUP_ROOT);
  const archiveDir = path.join(outBase, `notion_final_archive_${formatTimestamp()}`);
  fs.mkdirSync(archiveDir, { recursive: true });

  const report = {
    generated_at: new Date().toISOString(),
    source_counts: {},
    deduplicated_quiz_attempts: [],
    sanitized_rows: [],
  };

  const rawFiles = {};
  for (const [key, dbId] of Object.entries(DEFAULT_DB_IDS)) {
    const pages = await queryNotionDatabaseAll(dbId, token, key);
    rawFiles[key] = pages;
    report.source_counts[key] = { database_id: dbId, rows: pages.length };
  }

  const quizCombined = [
    ...normalizeQuizRows(rawFiles.quiz_hoinhap, 'quiz_hoinhap', report),
    ...normalizeQuizRows(rawFiles.quiz_kynangsale, 'quiz_kynangsale', report),
  ];
  const eduQuizAttempts = deduplicateQuizAttempts(quizCombined, report);
  const eduQuestionFeedbacks = normalizeQuestionFeedbacks(rawFiles.question_feedback, report);
  const eduPromptFeedbacks = normalizePromptFeedbacks(rawFiles.prompt_feedback, report);

  const files = {};
  for (const [key, pages] of Object.entries(rawFiles)) {
    files[`raw_${key}.json`] = writeFileWithHash(
      path.join(archiveDir, `raw_${key}.json`),
      JSON.stringify(pages, null, 2)
    );
  }

  const quizCols = [
    'attempt_id', 'portal', 'learner_name', 'unit', 'contact_identifier', 'store_address',
    'score', 'total', 'threshold', 'passed', 'wrong', 'unanswered', 'mode',
    'dataset_version', 'page_url', 'question_ids', 'answers',
    'started_at', 'submitted_at', 'duration_seconds', 'duration_minutes',
    'legacy_notion_page_id', 'created_at',
  ];
  const qfbCols = [
    'portal', 'status', 'feedback_text', 'learner_name', 'learner_meta', 'stable_id',
    'display_number', 'section_no', 'section_name', 'question_text', 'selected_answer',
    'correct_answer', 'mode', 'page_url', 'submitted_at', 'legacy_notion_page_id', 'created_at',
  ];
  const pfbCols = [
    'title', 'prompt_id', 'prompt_title', 'category', 'feedback', 'contributor',
    'status', 'source_url', 'submitted_at', 'legacy_notion_page_id', 'created_at',
  ];

  files['normalized_edu_quiz_attempts.json'] = writeFileWithHash(
    path.join(archiveDir, 'normalized_edu_quiz_attempts.json'),
    JSON.stringify(eduQuizAttempts, null, 2)
  );
  files['normalized_edu_quiz_attempts.csv'] = writeFileWithHash(
    path.join(archiveDir, 'normalized_edu_quiz_attempts.csv'),
    toUtf8BomCsv(eduQuizAttempts, quizCols)
  );
  files['normalized_edu_question_feedbacks.json'] = writeFileWithHash(
    path.join(archiveDir, 'normalized_edu_question_feedbacks.json'),
    JSON.stringify(eduQuestionFeedbacks, null, 2)
  );
  files['normalized_edu_question_feedbacks.csv'] = writeFileWithHash(
    path.join(archiveDir, 'normalized_edu_question_feedbacks.csv'),
    toUtf8BomCsv(eduQuestionFeedbacks, qfbCols)
  );
  files['normalized_edu_prompt_feedbacks.json'] = writeFileWithHash(
    path.join(archiveDir, 'normalized_edu_prompt_feedbacks.json'),
    JSON.stringify(eduPromptFeedbacks, null, 2)
  );
  files['normalized_edu_prompt_feedbacks.csv'] = writeFileWithHash(
    path.join(archiveDir, 'normalized_edu_prompt_feedbacks.csv'),
    toUtf8BomCsv(eduPromptFeedbacks, pfbCols)
  );

  files['backfill_report.json'] = writeFileWithHash(
    path.join(archiveDir, 'backfill_report.json'),
    JSON.stringify(report, null, 2)
  );

  const byPortalQuiz = {};
  for (const r of eduQuizAttempts) byPortalQuiz[r.portal] = (byPortalQuiz[r.portal] || 0) + 1;
  const byPortalQfb = {};
  for (const r of eduQuestionFeedbacks) byPortalQfb[r.portal] = (byPortalQfb[r.portal] || 0) + 1;

  const manifest = {
    created_at: new Date().toISOString(),
    archive_dir: archiveDir,
    notion_counts: report.source_counts,
    normalized_counts: {
      edu_quiz_attempts: eduQuizAttempts.length,
      edu_quiz_attempts_by_portal: byPortalQuiz,
      edu_question_feedbacks: eduQuestionFeedbacks.length,
      edu_question_feedbacks_by_portal: byPortalQfb,
      edu_prompt_feedbacks: eduPromptFeedbacks.length,
      deduplicated_quiz_attempts: report.deduplicated_quiz_attempts.length,
      sanitized_rows: report.sanitized_rows.length,
    },
    files,
  };

  fs.writeFileSync(path.join(archiveDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(JSON.stringify({ ok: true, mode: 'export-only', ...manifest }, null, 2));
}

function chooseDollarTag(payloadStr, seed = 'edu_b1') {
  let tag = `$${seed}$`;
  let idx = 1;
  while (payloadStr.includes(tag)) {
    idx++;
    tag = `$${seed}_${idx}$`;
  }
  return tag;
}

function buildSqlForTable(tableName, rows, tagSeed) {
  const jsonStr = JSON.stringify(rows);
  const tag = chooseDollarTag(jsonStr, tagSeed);

  if (tableName === 'edu_quiz_attempts') {
    return `insert into public.edu_quiz_attempts (
  attempt_id, portal, learner_name, unit, contact_identifier, store_address,
  score, total, threshold, passed, wrong, unanswered, mode,
  dataset_version, page_url, question_ids, answers,
  started_at, submitted_at, duration_seconds, duration_minutes,
  legacy_notion_page_id, created_at
)
select
  r.attempt_id, r.portal, r.learner_name, r.unit, r.contact_identifier, r.store_address,
  r.score, r.total, r.threshold, r.passed, r.wrong, r.unanswered, r.mode,
  r.dataset_version, r.page_url, coalesce(r.question_ids, '[]'::jsonb), coalesce(r.answers, '{}'::jsonb),
  r.started_at, r.submitted_at, r.duration_seconds, r.duration_minutes,
  r.legacy_notion_page_id, r.created_at
from jsonb_to_recordset(${tag}${jsonStr}${tag}::jsonb) as r(
  attempt_id text, portal text, learner_name text, unit text, contact_identifier text, store_address text,
  score integer, total integer, threshold integer, passed boolean, wrong integer, unanswered integer, mode text,
  dataset_version text, page_url text, question_ids jsonb, answers jsonb,
  started_at timestamptz, submitted_at timestamptz, duration_seconds integer, duration_minutes numeric(8,2),
  legacy_notion_page_id text, created_at timestamptz
)
on conflict (attempt_id) do nothing;
`;
  }

  if (tableName === 'edu_question_feedbacks') {
    return `insert into public.edu_question_feedbacks (
  portal, status, feedback_text, learner_name, learner_meta, stable_id,
  display_number, section_no, section_name, question_text, selected_answer,
  correct_answer, mode, page_url, submitted_at, legacy_notion_page_id, created_at
)
select
  r.portal, r.status, r.feedback_text, r.learner_name, r.learner_meta, r.stable_id,
  r.display_number, r.section_no, r.section_name, r.question_text, r.selected_answer,
  r.correct_answer, r.mode, r.page_url, r.submitted_at, r.legacy_notion_page_id, r.created_at
from jsonb_to_recordset(${tag}${jsonStr}${tag}::jsonb) as r(
  portal text, status text, feedback_text text, learner_name text, learner_meta text, stable_id text,
  display_number integer, section_no integer, section_name text, question_text text, selected_answer text,
  correct_answer text, mode text, page_url text, submitted_at timestamptz, legacy_notion_page_id text, created_at timestamptz
)
on conflict (legacy_notion_page_id) do nothing;
`;
  }

  return `insert into public.edu_prompt_feedbacks (
  title, prompt_id, prompt_title, category, feedback, contributor,
  status, source_url, submitted_at, legacy_notion_page_id, created_at
)
select
  r.title, r.prompt_id, r.prompt_title, r.category, r.feedback, r.contributor,
  r.status, r.source_url, r.submitted_at, r.legacy_notion_page_id, r.created_at
from jsonb_to_recordset(${tag}${jsonStr}${tag}::jsonb) as r(
  title text, prompt_id text, prompt_title text, category text, feedback text, contributor text,
  status text, source_url text, submitted_at timestamptz, legacy_notion_page_id text, created_at timestamptz
)
on conflict (legacy_notion_page_id) do nothing;
`;
}

function runGenerateSql(args) {
  const archiveDir = String(args['archive-dir'] || '');
  if (!archiveDir || !fs.existsSync(archiveDir)) {
    console.error('ERR: --archive-dir is required and must exist.');
    process.exit(1);
  }
  const batchSize = Math.max(1, Math.min(40, parseInt(String(args['batch-size'] || '40'), 10) || 40));
  const outDir = path.join(archiveDir, 'sql_batches');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const tables = [
    ['edu_quiz_attempts', 'normalized_edu_quiz_attempts.json'],
    ['edu_question_feedbacks', 'normalized_edu_question_feedbacks.json'],
    ['edu_prompt_feedbacks', 'normalized_edu_prompt_feedbacks.json'],
  ];

  let batchNo = 0;
  const generated = [];
  for (const [tableName, jsonFile] of tables) {
    const rows = JSON.parse(fs.readFileSync(path.join(archiveDir, jsonFile), 'utf8'));
    for (let i = 0; i < rows.length; i += batchSize) {
      batchNo++;
      const chunk = rows.slice(i, i + batchSize);
      const fname = `batch_${String(batchNo).padStart(3, '0')}_${tableName}.sql`;
      const sql = buildSqlForTable(tableName, chunk, `edu_b${batchNo}`);
      fs.writeFileSync(path.join(outDir, fname), sql, 'utf8');
      generated.push({ file: fname, table: tableName, rows: chunk.length, bytes: Buffer.byteLength(sql, 'utf8') });
    }
  }

  console.log(JSON.stringify({ ok: true, mode: 'generate-sql', outDir, batches: generated.length, details: generated }, null, 2));
}

async function runRestBackfill(args) {
  const archiveDir = String(args['archive-dir'] || '');
  if (!archiveDir || !fs.existsSync(archiveDir)) {
    console.error('ERR: --archive-dir is required and must exist.');
    process.exit(1);
  }
  const { url, key } = getSupabaseCreds();
  if (!url || !key) {
    console.error('ERR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for --backfill.');
    process.exit(1);
  }

  const isLegacyJwt = !key.startsWith('sb_secret_') && key.split('.').length === 3;
  const headers = {
    apikey: key,
    ...(isLegacyJwt ? { Authorization: `Bearer ${key}` } : {}),
    'Content-Type': 'application/json',
    Prefer: 'resolution=ignore-duplicates,return=minimal',
  };

  const targets = [
    ['edu_quiz_attempts', 'normalized_edu_quiz_attempts.json', 'attempt_id'],
    ['edu_question_feedbacks', 'normalized_edu_question_feedbacks.json', 'legacy_notion_page_id'],
    ['edu_prompt_feedbacks', 'normalized_edu_prompt_feedbacks.json', 'legacy_notion_page_id'],
  ];

  const summary = {};
  for (const [tableName, jsonFile, conflictCol] of targets) {
    const rows = JSON.parse(fs.readFileSync(path.join(archiveDir, jsonFile), 'utf8'));
    for (let i = 0; i < rows.length; i += 50) {
      const chunk = rows.slice(i, i + 50);
      const res = await fetch(`${url}/rest/v1/${tableName}?on_conflict=${conflictCol}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(chunk),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Backfill failed on ${tableName} chunk ${i}: HTTP ${res.status} ${text.slice(0, 300)}`);
      }
    }
    summary[tableName] = rows.length;
  }

  console.log(JSON.stringify({ ok: true, mode: 'backfill', upserted_attempted: summary }, null, 2));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args['export-only']) {
    await runExportOnly(args);
  } else if (args['generate-sql']) {
    runGenerateSql(args);
  } else if (args.backfill) {
    await runRestBackfill(args);
  } else {
    console.error('Usage: --export-only | --generate-sql --archive-dir <dir> | --backfill --archive-dir <dir>');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('ERR:', err.message);
  process.exit(1);
});
