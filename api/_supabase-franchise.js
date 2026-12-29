const fs = require('fs');
const path = require('path');
const {
  isApprovedEduDomain,
  isSupabaseConfigured,
  isValidIsoTimestamp,
  checkApiRateLimit,
  checkApprovedRequestOrigin,
  supabaseEduRequest,
} = require('./_supabase-edu');

const MIN_CANONICAL_QUESTIONS = 130;
const DATASET_VERSION = 'franchise-v2.0';
const SUPABASE_TIMEOUT_MS = 8000;

let canonicalAnswerKey = null;

function isApprovedDomain(d) {
  return isApprovedEduDomain(d);
}

function normalizeLearnerKey(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const cleaned = String(raw)
    .trim()
    .replace(/[\s.\-_\/]/g, '')
    .toUpperCase();
  if (!/^[A-Z0-9]{4,24}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function detectPhoneAndCode(normalizedKey) {
  if (!normalizedKey) return { phone: '', partnerCode: '' };
  if (/^0\d{8,10}$/.test(normalizedKey)) {
    return { phone: normalizedKey, partnerCode: '' };
  }
  return { phone: '', partnerCode: normalizedKey };
}

function getCanonicalAnswerKey() {
  if (canonicalAnswerKey) return canonicalAnswerKey;
  try {
    let filePath = path.join(process.cwd(), 'nhuongquyen', 'questions.js');
    if (!fs.existsSync(filePath)) {
      filePath = path.join(__dirname, '..', 'nhuongquyen', 'questions.js');
    }
    const code = fs.readFileSync(filePath, 'utf8');
    const win = {};
    const fn = new Function('window', code);
    fn(win);
    const map = new Map();
    const questions = win.HOINHAP_QUESTIONS || [];
    if (!Array.isArray(questions) || questions.length < MIN_CANONICAL_QUESTIONS) {
      console.error(`Canonical dataset length mismatch. Expected >= ${MIN_CANONICAL_QUESTIONS}, got:`, questions.length);
      return null;
    }
    for (const q of questions) {
      if (!q || !q.id || (typeof q.id !== 'string' && typeof q.id !== 'number')) {
        return null;
      }
      const qId = String(q.id).trim();
      const ans = String(q.correctAnswer || '').trim().toLowerCase();
      if (!['a', 'b', 'c', 'd'].includes(ans)) {
        return null;
      }
      map.set(qId, ans);
    }
    if (map.size !== questions.length) {
      console.error(`Canonical map size mismatch. Expected ${questions.length} unique IDs, got:`, map.size);
      return null;
    }
    canonicalAnswerKey = map;
    return map;
  } catch (err) {
    console.error('Failed to load canonical answer key:', err.message);
    return null;
  }
}

async function supabaseRequest(pathAndQuery, options = {}) {
  return supabaseEduRequest(pathAndQuery, options);
}

async function getLearnerProgress(learnerKey) {
  const key = encodeURIComponent(learnerKey);
  const res = await supabaseRequest(`franchise_learner_progress?learner_key=eq.${key}&limit=1`);
  if (!res.ok) return { ok: false, row: null, error: res.error };
  const row = Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
  return { ok: true, row, error: null };
}

async function insertLearnerProgressIfAbsent(record) {
  const payload = {
    dataset_version: DATASET_VERSION,
    ...record,
  };
  const res = await supabaseRequest('franchise_learner_progress?on_conflict=learner_key', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=ignore-duplicates,return=representation',
    },
    body: payload,
  });
  if (!res.ok) return { ok: false, inserted: false, row: null, error: res.error };
  const rows = Array.isArray(res.data) ? res.data : [];
  if (rows.length > 0) {
    return { ok: true, inserted: true, row: rows[0], error: null };
  }
  return { ok: true, inserted: false, row: null, error: null };
}

async function upsertLearnerProgress(record) {
  const payload = {
    dataset_version: DATASET_VERSION,
    ...record,
  };
  const res = await supabaseRequest('franchise_learner_progress?on_conflict=learner_key', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: payload,
  });
  if (!res.ok) return { ok: false, row: null, error: res.error };
  const row = Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
  return { ok: true, row, error: null };
}

async function insertExamAttemptIfAbsent(attemptRecord) {
  const payload = {
    dataset_version: DATASET_VERSION,
    ...attemptRecord,
  };
  const res = await supabaseRequest('franchise_exam_attempts?on_conflict=attempt_id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=ignore-duplicates,return=representation',
    },
    body: payload,
  });
  if (!res.ok) {
    return { ok: false, inserted: false, row: null, error: res.error };
  }
  const rows = Array.isArray(res.data) ? res.data : [];
  if (rows.length > 0) {
    return { ok: true, inserted: true, row: rows[0], error: null };
  }
  return { ok: true, inserted: false, row: null, error: null };
}

async function upsertExamAttempt(attemptRecord) {
  const payload = {
    dataset_version: DATASET_VERSION,
    ...attemptRecord,
  };
  const res = await supabaseRequest('franchise_exam_attempts?on_conflict=attempt_id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: payload,
  });
  if (!res.ok) return { ok: false, row: null, error: res.error };
  const row = Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
  return { ok: true, row, error: null };
}

async function getExamAttempt(attemptId) {
  const id = encodeURIComponent(attemptId);
  const res = await supabaseRequest(`franchise_exam_attempts?attempt_id=eq.${id}&limit=1`);
  if (!res.ok) return { ok: false, row: null, error: res.error };
  const row = Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
  return { ok: true, row, error: null };
}

async function markRemediationCertified(attemptId, learnerKey, completedAtISO) {
  const encAttempt = encodeURIComponent(attemptId);
  const encLearner = encodeURIComponent(learnerKey);

  const attemptRes = await supabaseRequest(
    `franchise_exam_attempts?attempt_id=eq.${encAttempt}&learner_key=eq.${encLearner}`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: {
        remediation_completed: true,
        remediation_completed_at: completedAtISO,
        certified: true,
      },
    }
  );
  if (!attemptRes.ok || !Array.isArray(attemptRes.data) || attemptRes.data.length === 0) {
    return {
      ok: false,
      error: attemptRes.error || 'Không tìm thấy bản ghi lượt thi để cấp chứng nhận.',
    };
  }

  const progRes = await supabaseRequest(`franchise_learner_progress?learner_key=eq.${encLearner}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: {
      phase: 'certified',
      certified_at: completedAtISO,
      certificate_code: attemptId,
      latest_attempt_id: attemptId,
      active_exam_state: null,
    },
  });
  if (!progRes.ok || !Array.isArray(progRes.data) || progRes.data.length === 0) {
    return {
      ok: false,
      error: progRes.error || 'Không tìm thấy hồ sơ học viên để cập nhật chứng nhận.',
    };
  }
  return { ok: true, row: progRes.data[0], error: null };
}

function formatProgressForClient(row) {
  if (!row) return null;
  return {
    learnerKey: row.learner_key,
    partnerCode: row.partner_code || '',
    phone: row.phone || '',
    learnerName: row.learner_name || '',
    storeAddress: row.store_address || '',
    datasetVersion: row.dataset_version || DATASET_VERSION,
    phase: row.phase || 'study',
    studyMasteredIds: Array.isArray(row.study_mastered_ids) ? row.study_mastered_ids : [],
    studyRetryQueue: Array.isArray(row.study_retry_queue) ? row.study_retry_queue : [],
    studyChunkIndex: typeof row.study_chunk_index === 'number' ? row.study_chunk_index : 0,
    activeExamState: row.active_exam_state || null,
    latestAttemptId: row.latest_attempt_id || '',
    latestScore: typeof row.latest_score === 'number' ? row.latest_score : null,
    certifiedAt: row.certified_at || null,
    certificateCode: row.certificate_code || '',
    updatedAt: row.updated_at || null,
  };
}

module.exports = {
  MIN_CANONICAL_QUESTIONS,
  DATASET_VERSION,
  isApprovedDomain,
  isValidIsoTimestamp,
  checkApiRateLimit,
  checkApprovedRequestOrigin,
  normalizeLearnerKey,
  detectPhoneAndCode,
  getCanonicalAnswerKey,
  isSupabaseConfigured,
  supabaseRequest,
  getLearnerProgress,
  insertLearnerProgressIfAbsent,
  upsertLearnerProgress,
  insertExamAttemptIfAbsent,
  upsertExamAttempt,
  getExamAttempt,
  markRemediationCertified,
  formatProgressForClient,
};
