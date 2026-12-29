const {
  DATASET_VERSION,
  isValidIsoTimestamp,
  checkApiRateLimit,
  checkApprovedRequestOrigin,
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

const ATTEMPT_ID_REGEX = /^[a-zA-Z0-9_-]{16,100}$/;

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
  const rawAttemptId = String(raw.attemptId || '').trim();
  const attemptId = ATTEMPT_ID_REGEX.test(rawAttemptId) ? rawAttemptId : '';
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

  const remediationAnswers = {};
  if (raw.remediationAnswers && typeof raw.remediationAnswers === 'object' && !Array.isArray(raw.remediationAnswers)) {
    for (const [k, v] of Object.entries(raw.remediationAnswers)) {
      const qId = String(k || '').trim();
      const val = String(v || '').trim().toLowerCase();
      if (answerKeyMap.has(qId) && ['a', 'b', 'c', 'd'].includes(val)) {
        remediationAnswers[qId] = val;
      }
    }
  }

  const startedAt = isValidIsoTimestamp(raw.startedAt) ? raw.startedAt.trim() : null;

  return {
    phase,
    attemptId,
    questionIds,
    answers,
    remediationAnswers,
    startedAt,
    wrongIds,
    remediationMasteredIds,
    remediationQueueIds,
    score: Number.isInteger(raw.score) && raw.score >= 0 && raw.score <= 30 ? raw.score : null,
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
  const originCheck = checkApprovedRequestOrigin(req);
  if (!originCheck.ok) {
    return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
  }
  const { originUrl } = originCheck;

  if (req.method === 'OPTIONS') {
    if (originUrl) {
      res.setHeader('Access-Control-Allow-Origin', originUrl.origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  if (!checkApiRateLimit(req, 'franchise-progress', 120)) {
    return res.status(429).json({ ok: false, error: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít phút.' });
  }

  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      ok: false,
      dbConfigured: false,
      error: 'Hệ thống lưu trữ chưa được cấu hình.',
    });
  }

  // ===== GET ?code=<raw> =====
  if (req.method === 'GET') {
    const rawCode = parseQueryCode(req);
    const learnerKey = normalizeLearnerKey(rawCode);
    if (!learnerKey) {
      return res.status(400).json({ ok: false, error: 'Mã đối tác hoặc số điện thoại không hợp lệ (4–24 ký tự chữ/số).' });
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
        ? Math.min(10000, Math.max(0, Math.floor(body.studyChunkIndex)))
        : 0;

    const existingRes = await getLearnerProgress(learnerKey);
    if (!existingRes.ok) {
      return res.status(502).json({
        ok: false,
        dbConfigured: true,
        synced: false,
        error: 'Không thể đọc tiến độ hiện tại từ cơ sở dữ liệu.',
      });
    }
    const existing = existingRes.row;

    const existingMastered = existing ? sanitizeIdList(existing.study_mastered_ids, answerKeyMap) : [];
    const mergedSet = new Set([...existingMastered, ...incomingMastered]);
    const mergedMastered = [...mergedSet];
    const studyComplete = mergedMastered.length >= answerKeyMap.size;

    const existingPhase = existing ? existing.phase : 'study';
    let nextPhase = 'study';
    if (['certified', 'remediation', 'exam', 'exam_ready'].includes(existingPhase)) {
      nextPhase = existingPhase;
    } else if (studyComplete) {
      nextPhase = 'exam_ready';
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

    const existingRes = await getLearnerProgress(learnerKey);
    if (!existingRes.ok) {
      return res.status(502).json({
        ok: false,
        dbConfigured: true,
        synced: false,
        error: 'Không thể đọc trạng thái bài thi từ cơ sở dữ liệu.',
      });
    }
    const existing = existingRes.row;
    const existingPhase = existing ? existing.phase : 'study';
    const existingMastered = existing ? sanitizeIdList(existing.study_mastered_ids, answerKeyMap) : [];
    const studyUnlocked =
      existing &&
      (existingMastered.length >= answerKeyMap.size ||
        ['exam_ready', 'exam', 'remediation', 'certified'].includes(existingPhase));

    if (!studyUnlocked) {
      return res.status(403).json({
        ok: false,
        error: 'Vui lòng hoàn thành ôn tập trước khi thi.',
      });
    }

    if (existingPhase !== 'certified' && activeExamState.phase === 'remediation') {
      const serverExam = existing.active_exam_state;
      if (
        existingPhase !== 'remediation' ||
        !serverExam ||
        !activeExamState.attemptId ||
        serverExam.attemptId !== activeExamState.attemptId
      ) {
        return res.status(403).json({
          ok: false,
          error: 'Trạng thái sửa lỗi không khớp lượt thi hiện tại.',
        });
      }
      activeExamState.wrongIds = sanitizeIdList(serverExam.wrongIds, answerKeyMap).slice(0, 30);
    }

    if (existingPhase === 'remediation' && activeExamState.phase === 'exam') {
      const serverExam = existing.active_exam_state;
      if (!activeExamState.attemptId || (serverExam && serverExam.attemptId === activeExamState.attemptId)) {
        return res.status(409).json({
          ok: false,
          error: 'Bài thi này đã chuyển sang bước ôn sửa lỗi.',
        });
      }
    }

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
    if (!attemptId || !ATTEMPT_ID_REGEX.test(attemptId)) {
      return res.status(400).json({ ok: false, error: 'Mã lượt thi không hợp lệ.' });
    }

    const remediationAnswers =
      body.remediationAnswers && typeof body.remediationAnswers === 'object' && !Array.isArray(body.remediationAnswers)
        ? body.remediationAnswers
        : {};

    const attRes = await getExamAttempt(attemptId);
    if (!attRes.ok) {
      return res.status(502).json({
        ok: false,
        dbConfigured: true,
        synced: false,
        error: 'Không thể kiểm tra lượt thi lúc này, vui lòng thử lại.',
      });
    }
    if (!attRes.row) {
      return res.status(400).json({ ok: false, error: 'Không tìm thấy lượt thi hợp lệ trên hệ thống.' });
    }
    const matchedAttempt = attRes.row;
    if (matchedAttempt.learner_key !== learnerKey) {
      return res.status(403).json({ ok: false, error: 'Lượt thi không thuộc mã đối tác này.' });
    }
    if (!matchedAttempt.passed_floor) {
      return res.status(400).json({ ok: false, error: 'Bài thi chưa đạt ngưỡng sàn 20/30 để sửa lỗi nhận chứng nhận.' });
    }

    if (matchedAttempt.certified) {
      const existingCertAt =
        matchedAttempt.remediation_completed_at || matchedAttempt.submitted_at || new Date().toISOString();
      const progCheck = await getLearnerProgress(learnerKey);
      if (!progCheck.ok) {
        return res.status(502).json({
          ok: false,
          certified: false,
          dbConfigured: true,
          synced: false,
          error: 'Không thể xác minh trạng thái chứng nhận hiện tại.',
        });
      }
      if (progCheck.row && progCheck.row.phase === 'certified') {
        return res.status(200).json({
          ok: true,
          certified: true,
          certifiedAt: progCheck.row.certified_at || existingCertAt,
          certificateCode: progCheck.row.certificate_code || attemptId,
          dbConfigured: true,
          synced: true,
        });
      }
      const healRes = await markRemediationCertified(attemptId, learnerKey, existingCertAt);
      if (!healRes.ok) {
        return res.status(502).json({
          ok: false,
          certified: false,
          dbConfigured: true,
          synced: false,
          error: 'Chưa thể ghi nhận chứng nhận lúc này, vui lòng thử lại.',
        });
      }
      return res.status(200).json({
        ok: true,
        certified: true,
        certifiedAt: existingCertAt,
        certificateCode: attemptId,
        dbConfigured: true,
        synced: true,
      });
    }

    const targetWrongIds = sanitizeIdList(matchedAttempt.wrong_ids, answerKeyMap);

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
        dbConfigured: true,
        synced: false,
      });
    }

    const certifiedAt = new Date().toISOString();
    const markRes = await markRemediationCertified(attemptId, learnerKey, certifiedAt);
    if (!markRes.ok) {
      return res.status(502).json({
        ok: false,
        certified: false,
        dbConfigured: true,
        synced: false,
        error: 'Chưa thể ghi nhận chứng nhận lúc này, vui lòng thử lại.',
      });
    }

    return res.status(200).json({
      ok: true,
      certified: true,
      certifiedAt,
      certificateCode: attemptId,
      dbConfigured: true,
      synced: true,
    });
  }

  return res.status(400).json({ ok: false, error: 'Hành động không được hỗ trợ.' });
};
