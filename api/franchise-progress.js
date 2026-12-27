const {
  DATASET_VERSION,
  isApprovedDomain,
  normalizeLearnerKey,
  detectPhoneAndCode,
  getCanonicalAnswerKey,
  isSupabaseConfigured,
  getLearnerProgress,
  upsertLearnerProgress,
  getExamAttempt,
  markRemediationCertified,
  formatProgressForClient,
} = require('./_supabase-franchise');

const RATE_LIMIT_MAX = 120;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const rateBuckets = new Map();

function getClientIp(req) {
  const xff = (req.headers && req.headers['x-forwarded-for']) || '';
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const realIp = (req.headers && req.headers['x-real-ip']) || '';
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function checkRateLimit(key) {
  const now = Date.now();
  const prev = rateBuckets.get(key) || [];
  const fresh = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (fresh.length >= RATE_LIMIT_MAX) {
    rateBuckets.set(key, fresh);
    return false;
  }
  fresh.push(now);
  rateBuckets.set(key, fresh);
  if (rateBuckets.size > 5000) {
    for (const [k, arr] of rateBuckets.entries()) {
      const alive = arr.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (alive.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, alive);
    }
  }
  return true;
}

function sanitizeIdList(arr, answerKeyMap) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const result = [];
  for (const item of arr) {
    const id = String(item || '').trim();
    if (!id || !answerKeyMap.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

function sanitizeRetryQueue(arr, answerKeyMap) {
  if (!Array.isArray(arr)) return [];
  const result = [];
  for (const item of arr) {
    if (result.length >= 200) break;
    const id = String(item || '').trim();
    if (!id || !answerKeyMap.has(id)) continue;
    result.push(id);
  }
  return result;
}

function sanitizeActiveExamState(raw, answerKeyMap) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const phase = raw.phase === 'remediation' ? 'remediation' : 'exam';
  const attemptId = String(raw.attemptId || '').trim().slice(0, 100);
  const questionIds = sanitizeIdList(raw.questionIds, answerKeyMap).slice(0, 30);
  const wrongIds = sanitizeIdList(raw.wrongIds, answerKeyMap).slice(0, 30);
  const remediationMasteredIds = sanitizeIdList(raw.remediationMasteredIds, answerKeyMap).slice(0, 30);
  const remediationQueueIds = sanitizeRetryQueue(raw.remediationQueueIds, answerKeyMap).slice(0, 60);

  const answers = {};
  if (raw.answers && typeof raw.answers === 'object' && !Array.isArray(raw.answers)) {
    for (const [k, v] of Object.entries(raw.answers)) {
      const qId = String(k || '').trim();
      const val = String(v || '').trim().toLowerCase();
      if (answerKeyMap.has(qId) && ['a', 'b', 'c', 'd'].includes(val)) {
        answers[qId] = val;
      }
    }
  }

  const startedAt =
    typeof raw.startedAt === 'string' && !isNaN(Date.parse(raw.startedAt))
      ? raw.startedAt.trim()
      : null;

  return {
    phase,
    attemptId,
    questionIds,
    answers,
    startedAt,
    wrongIds,
    remediationMasteredIds,
    remediationQueueIds,
    score: typeof raw.score === 'number' && raw.score >= 0 && raw.score <= 30 ? raw.score : null,
  };
}

function parseQueryCode(req) {
  if (req.query && typeof req.query.code === 'string') return req.query.code;
  if (typeof req.url === 'string' && req.url.includes('?')) {
    try {
      const parsed = new URL(req.url, 'https://daotao.banhmimahai.vn');
      return parsed.searchParams.get('code') || '';
    } catch (e) {
      return '';
    }
  }
  return '';
}

module.exports = async function handler(req, res) {
  const host = (req.headers && (req.headers['x-forwarded-host'] || req.headers.host) || '').toLowerCase().split(':')[0];
  const originHeader = (req.headers && (req.headers.origin || req.headers.referer)) || '';
  let originUrl = null;
  let originHost = '';

  if (originHeader) {
    try {
      originUrl = new URL(originHeader);
      originHost = originUrl.hostname.toLowerCase();
    } catch (e) {
      return res.status(403).json({ ok: false, error: 'Invalid Origin format.' });
    }
  }

  if (!isApprovedDomain(host) || (originHost && !isApprovedDomain(originHost))) {
    return res.status(403).json({ ok: false, error: 'Forbidden. Origin mismatch or unauthorized host.' });
  }

  if (req.method === 'OPTIONS') {
    if (originUrl) res.setHeader('Access-Control-Allow-Origin', originUrl.origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(clientIp)) {
    return res.status(429).json({ ok: false, error: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít phút.' });
  }

  const dbConfigured = isSupabaseConfigured();

  // ===== GET ?code=<raw> =====
  if (req.method === 'GET') {
    const rawCode = parseQueryCode(req);
    const learnerKey = normalizeLearnerKey(rawCode);
    if (!learnerKey) {
      return res.status(400).json({ ok: false, error: 'Mã đối tác hoặc số điện thoại không hợp lệ (4–24 ký tự chữ/số).' });
    }

    if (!dbConfigured) {
      return res.status(200).json({ ok: true, dbConfigured: false, found: false, progress: null });
    }

    const fetched = await getLearnerProgress(learnerKey);
    if (!fetched.ok) {
      return res.status(502).json({ ok: false, dbConfigured: true, error: 'Không thể kết nối cơ sở dữ liệu.' });
    }

    return res.status(200).json({
      ok: true,
      dbConfigured: true,
      found: Boolean(fetched.row),
      progress: fetched.row ? formatProgressForClient(fetched.row) : null,
    });
  }

  // ===== POST =====
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const learnerKey = normalizeLearnerKey(body.learnerKey || body.code);
  if (!learnerKey) {
    return res.status(400).json({ ok: false, error: 'Mã đối tác hoặc số điện thoại không hợp lệ (4–24 ký tự chữ/số).' });
  }

  const answerKeyMap = getCanonicalAnswerKey();
  if (!answerKeyMap) {
    return res.status(500).json({ ok: false, error: 'Không thể tải bộ câu hỏi chuẩn.' });
  }

  const action = String(body.action || '').trim();
  const { phone, partnerCode } = detectPhoneAndCode(learnerKey);
  const incomingName = typeof body.learnerName === 'string' ? body.learnerName.trim().slice(0, 100) : '';
  const incomingAddress = typeof body.storeAddress === 'string' ? body.storeAddress.trim().slice(0, 200) : '';

  if (action === 'sync_study') {
    const incomingMastered = sanitizeIdList(body.studyMasteredIds, answerKeyMap);
    const incomingRetry = sanitizeRetryQueue(body.studyRetryQueue, answerKeyMap);
    const incomingChunk =
      typeof body.studyChunkIndex === 'number' && Number.isFinite(body.studyChunkIndex)
        ? Math.max(0, Math.floor(body.studyChunkIndex))
        : 0;

    if (!dbConfigured) {
      const studyComplete = incomingMastered.length >= answerKeyMap.size;
      return res.status(200).json({
        ok: true,
        dbConfigured: false,
        synced: false,
        progress: {
          learnerKey,
          partnerCode,
          phone,
          learnerName: incomingName,
          storeAddress: incomingAddress,
          datasetVersion: DATASET_VERSION,
          phase: studyComplete ? 'exam_ready' : 'study',
          studyMasteredIds: incomingMastered,
          studyRetryQueue: incomingRetry,
          studyChunkIndex: incomingChunk,
          activeExamState: null,
          certifiedAt: null,
          certificateCode: '',
        },
      });
    }

    const existingRes = await getLearnerProgress(learnerKey);
    const existing = existingRes.ok ? existingRes.row : null;

    const existingMastered = existing ? sanitizeIdList(existing.study_mastered_ids, answerKeyMap) : [];
    const mergedSet = new Set([...existingMastered, ...incomingMastered]);
    const mergedMastered = [...mergedSet];
    const studyComplete = mergedMastered.length >= answerKeyMap.size;

    const existingPhase = existing ? existing.phase : 'study';
    let nextPhase = 'study';
    if (existingPhase === 'certified') {
      nextPhase = 'certified';
    } else if (studyComplete) {
      nextPhase = existingPhase === 'exam' || existingPhase === 'remediation' ? existingPhase : 'exam_ready';
    }

    const nextChunk = existing
      ? Math.max(existing.study_chunk_index || 0, incomingChunk)
      : incomingChunk;

    const record = {
      learner_key: learnerKey,
      partner_code: (existing && existing.partner_code) || partnerCode,
      phone: (existing && existing.phone) || phone,
      learner_name: incomingName || (existing && existing.learner_name) || '',
      store_address: incomingAddress !== '' ? incomingAddress : (existing && existing.store_address) || '',
      phase: nextPhase,
      study_mastered_ids: mergedMastered,
      study_retry_queue: studyComplete ? [] : incomingRetry,
      study_chunk_index: nextChunk,
    };

    const saved = await upsertLearnerProgress(record);
    if (!saved.ok) {
      return res.status(502).json({ ok: false, dbConfigured: true, synced: false, error: 'Chưa thể đồng bộ tiến độ ôn tập.' });
    }

    return res.status(200).json({
      ok: true,
      dbConfigured: true,
      synced: true,
      progress: formatProgressForClient(saved.row || record),
    });
  }

  if (action === 'sync_exam_state') {
    const activeExamState = sanitizeActiveExamState(body.activeExamState, answerKeyMap);
    if (!activeExamState) {
      return res.status(400).json({ ok: false, error: 'Dữ liệu bài thi không hợp lệ.' });
    }

    if (!dbConfigured) {
      return res.status(200).json({ ok: true, dbConfigured: false, synced: false });
    }

    const existingRes = await getLearnerProgress(learnerKey);
    const existing = existingRes.ok ? existingRes.row : null;
    const existingPhase = existing ? existing.phase : 'study';
    const nextPhase = existingPhase === 'certified' ? 'certified' : activeExamState.phase;

    const record = {
      learner_key: learnerKey,
      partner_code: (existing && existing.partner_code) || partnerCode,
      phone: (existing && existing.phone) || phone,
      learner_name: incomingName || (existing && existing.learner_name) || '',
      store_address: incomingAddress !== '' ? incomingAddress : (existing && existing.store_address) || '',
      phase: nextPhase,
      study_mastered_ids: existing && Array.isArray(existing.study_mastered_ids) ? existing.study_mastered_ids : [],
      study_retry_queue: existing && Array.isArray(existing.study_retry_queue) ? existing.study_retry_queue : [],
      study_chunk_index: existing ? existing.study_chunk_index || 0 : 0,
      active_exam_state: existingPhase === 'certified' ? null : activeExamState,
    };

    const saved = await upsertLearnerProgress(record);
    if (!saved.ok) {
      return res.status(502).json({ ok: false, dbConfigured: true, synced: false, error: 'Chưa thể lưu trạng thái bài thi.' });
    }

    return res.status(200).json({
      ok: true,
      dbConfigured: true,
      synced: true,
      progress: formatProgressForClient(saved.row || record),
    });
  }

  if (action === 'complete_remediation') {
    const attemptId = String(body.attemptId || '').trim();
    const attemptIdRegex = /^[a-zA-Z0-9_-]{16,100}$/;
    if (!attemptId || !attemptIdRegex.test(attemptId)) {
      return res.status(400).json({ ok: false, error: 'Mã lượt thi không hợp lệ.' });
    }

    const remediationAnswers =
      body.remediationAnswers && typeof body.remediationAnswers === 'object' && !Array.isArray(body.remediationAnswers)
        ? body.remediationAnswers
        : {};

    let targetWrongIds = [];
    let matchedAttempt = null;

    if (dbConfigured) {
      const attRes = await getExamAttempt(attemptId);
      if (attRes.ok && attRes.row) {
        matchedAttempt = attRes.row;
        if (matchedAttempt.learner_key !== learnerKey) {
          return res.status(403).json({ ok: false, error: 'Lượt thi không thuộc mã đối tác này.' });
        }
        if (!matchedAttempt.passed_floor) {
          return res.status(400).json({ ok: false, error: 'Bài thi chưa đạt ngưỡng sàn 20/30 để sửa lỗi nhận chứng nhận.' });
        }
        targetWrongIds = sanitizeIdList(matchedAttempt.wrong_ids, answerKeyMap);
      } else {
        return res.status(400).json({ ok: false, error: 'Không tìm thấy lượt thi hợp lệ trên hệ thống.' });
      }
    } else {
      targetWrongIds = sanitizeIdList(body.wrongIds, answerKeyMap);
      if (targetWrongIds.length === 0 || targetWrongIds.length > 10) {
        return res.status(400).json({ ok: false, error: 'Danh sách câu sai cần sửa không hợp lệ (1–10 câu).' });
      }
    }

    const remainingWrongIds = [];
    for (const qId of targetWrongIds) {
      const canonical = answerKeyMap.get(qId);
      const userAns = String(remediationAnswers[qId] || '').trim().toLowerCase();
      if (!userAns || userAns !== canonical) {
        remainingWrongIds.push(qId);
      }
    }

    if (remainingWrongIds.length > 0) {
      return res.status(200).json({
        ok: true,
        certified: false,
        remainingWrongIds,
        dbConfigured,
        synced: false,
      });
    }

    const certifiedAt = new Date().toISOString();
    let synced = false;
    if (dbConfigured && matchedAttempt) {
      const markRes = await markRemediationCertified(attemptId, learnerKey, certifiedAt);
      synced = markRes.ok;
    }

    return res.status(200).json({
      ok: true,
      certified: true,
      certifiedAt,
      certificateCode: attemptId,
      dbConfigured,
      synced,
    });
  }

  return res.status(400).json({ ok: false, error: 'Hành động không được hỗ trợ.' });
};
