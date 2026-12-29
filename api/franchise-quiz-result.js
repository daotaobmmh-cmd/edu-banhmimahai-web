const {
  MIN_CANONICAL_QUESTIONS,
  DATASET_VERSION,
  isValidIsoTimestamp,
  checkApiRateLimit,
  checkApprovedRequestOrigin,
  normalizeLearnerKey,
  detectPhoneAndCode,
  getCanonicalAnswerKey,
  isSupabaseConfigured,
  getLearnerProgress,
  insertLearnerProgressIfAbsent,
  upsertLearnerProgress,
  getExamAttempt,
  insertExamAttemptIfAbsent,
} = require('./_supabase-franchise');
const { getEduQuizAttempt, insertEduQuizAttemptIfAbsent } = require('./_supabase-edu');

function makeHttpError(statusCode, message, flags = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.primarySynced = Boolean(flags.primarySynced);
  err.eduSynced = Boolean(flags.eduSynced);
  return err;
}

function formatAttemptRow(row) {
  const total = typeof row.total === 'number' ? row.total : 30;
  const score = typeof row.score === 'number' ? row.score : 0;
  const threshold = typeof row.threshold === 'number' ? row.threshold : 20;
  const passedFloor = typeof row.passed_floor === 'boolean' ? row.passed_floor : score >= threshold;
  const certified = Boolean(row.certified);
  const wrongIds = Array.isArray(row.wrong_ids) ? row.wrong_ids : [];
  const answers = row.answers && typeof row.answers === 'object' ? row.answers : {};
  const questionIds = Array.isArray(row.question_ids) ? row.question_ids : [];
  let unanswered = 0;
  let wrong = 0;
  for (const qId of questionIds) {
    const a = answers[qId];
    if (!a || !['a', 'b', 'c', 'd'].includes(String(a).toLowerCase())) unanswered++;
  }
  wrong = Math.max(0, wrongIds.length - unanswered);
  const durationSeconds = typeof row.duration_seconds === 'number' ? row.duration_seconds : 0;
  return {
    attemptId: row.attempt_id,
    score,
    total,
    threshold,
    passed: passedFloor,
    passedFloor,
    certified,
    certifiedAt: certified ? (row.remediation_completed_at || row.submitted_at || null) : null,
    wrong,
    unanswered,
    wrongIds,
    startedAt: row.started_at || null,
    submittedAt: row.submitted_at || null,
    durationSeconds,
    durationMinutes: Math.round((durationSeconds / 60) * 100) / 100,
  };
}

function formatEduAttemptRow(row) {
  const total = typeof row.total === 'number' ? row.total : 30;
  const score = typeof row.score === 'number' ? row.score : 0;
  const threshold = typeof row.threshold === 'number' ? row.threshold : 20;
  const passedFloor = typeof row.passed === 'boolean' ? row.passed : score >= threshold;
  const certified = score === 30;
  const durationSeconds = typeof row.duration_seconds === 'number' ? row.duration_seconds : 0;
  return {
    attemptId: row.attempt_id,
    score,
    total,
    threshold,
    passed: passedFloor,
    passedFloor,
    certified,
    certifiedAt: certified ? (row.submitted_at || null) : null,
    wrong: typeof row.wrong === 'number' ? row.wrong : 0,
    unanswered: typeof row.unanswered === 'number' ? row.unanswered : 0,
    wrongIds: [],
    startedAt: row.started_at || null,
    submittedAt: row.submitted_at || null,
    durationSeconds,
    durationMinutes: Number(row.duration_minutes || Math.round((durationSeconds / 60) * 100) / 100),
  };
}

module.exports = async function handler(req, res) {
  const originCheck = checkApprovedRequestOrigin(req);
  if (!originCheck.ok) {
    return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
  }
  const { host, originUrl } = originCheck;

  if (req.method === 'OPTIONS') {
    if (originUrl) {
      res.setHeader('Access-Control-Allow-Origin', originUrl.origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  if (!checkApiRateLimit(req, 'franchise-quiz-result', 120)) {
    return res.status(429).json({ ok: false, error: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít phút.' });
  }

  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      ok: false,
      dbConfigured: false,
      error: 'Quiz result storage not configured.',
    });
  }

  const body = req.body || {};
  const attemptId = String(body.attemptId || '').trim();
  const learnerName = String(body.learnerName || '').trim();
  const storeAddress = String(body.storeAddress || '').trim();
  const rawLearnerKey = body.learnerKey || body.code || '';
  const learnerKey = rawLearnerKey ? normalizeLearnerKey(rawLearnerKey) : null;
  const testAnswers = body.testAnswers;
  const rawQuestions = body.testQuestions;
  const rawStartedAt = body.startedAt;
  const rawSubmittedAt = body.submittedAt;
  const rawDurationSeconds = body.durationSeconds;

  // Strict Payload Validation
  const attemptIdRegex = /^[a-zA-Z0-9_-]{16,100}$/;
  if (!attemptId || !attemptIdRegex.test(attemptId)) {
    return res.status(400).json({ ok: false, error: 'Mã lượt thi không hợp lệ.' });
  }

  if (rawLearnerKey && !learnerKey) {
    return res.status(400).json({ ok: false, error: 'Mã đối tác hoặc số điện thoại không hợp lệ.' });
  }

  if (!learnerName || learnerName.length > 100) {
    return res.status(400).json({ ok: false, error: 'Họ tên không được để trống và không vượt quá 100 ký tự.' });
  }

  if (storeAddress.length > 200) {
    return res.status(400).json({ ok: false, error: 'Địa chỉ điểm bán không được vượt quá 200 ký tự.' });
  }

  if (!Array.isArray(rawQuestions) || rawQuestions.length !== 30) {
    return res.status(400).json({ ok: false, error: 'Danh sách câu hỏi phải chứa đúng 30 câu.' });
  }

  const questionIdList = [];
  for (const item of rawQuestions) {
    const qId = (typeof item === 'object' && item !== null ? String(item.id || '') : String(item)).trim();
    if (!qId) {
      return res.status(400).json({ ok: false, error: 'ID câu hỏi không được để trống.' });
    }
    questionIdList.push(qId);
  }

  if (new Set(questionIdList).size !== 30) {
    return res.status(400).json({ ok: false, error: 'Bài thi chứa câu hỏi bị trùng lặp.' });
  }

  if (typeof testAnswers !== 'object' || testAnswers === null || Array.isArray(testAnswers)) {
    return res.status(400).json({ ok: false, error: 'Bộ câu trả lời phải là một object.' });
  }

  const allowedKeySet = new Set(questionIdList);
  for (const key of Object.keys(testAnswers)) {
    if (!allowedKeySet.has(key)) {
      return res.status(400).json({ ok: false, error: `Key '${key}' trong testAnswers không thuộc danh sách 30 câu hỏi.` });
    }
  }

  // Validate canonical answer key
  const answerKeyMap = getCanonicalAnswerKey();
  if (!answerKeyMap || answerKeyMap.size < MIN_CANONICAL_QUESTIONS) {
    return res.status(500).json({ ok: false, error: 'Không thể tải bộ đáp án chuẩn.' });
  }

  // Verify all questions exist in canonical set
  for (const qId of questionIdList) {
    if (!answerKeyMap.has(qId)) {
      return res.status(400).json({ ok: false, error: `Câu hỏi ID '${qId}' không tồn tại trong bộ đáp án chuẩn.` });
    }
  }

  if (!isValidIsoTimestamp(rawStartedAt)) {
    return res.status(400).json({ ok: false, error: 'Trường startedAt không hợp lệ.' });
  }
  if (!isValidIsoTimestamp(rawSubmittedAt)) {
    return res.status(400).json({ ok: false, error: 'Trường submittedAt không hợp lệ.' });
  }

  const startedAt = rawStartedAt.trim();
  const submittedAt = rawSubmittedAt.trim();

  const startMs = Date.parse(startedAt);
  const subMs = Date.parse(submittedAt);
  if (subMs < startMs) {
    return res.status(400).json({ ok: false, error: 'Thời điểm nộp bài không được nhỏ hơn thời điểm bắt đầu.' });
  }

  const serverSubmittedAt = new Date().toISOString();

  const durationSeconds = (typeof rawDurationSeconds === 'number' && rawDurationSeconds >= 0 && rawDurationSeconds <= 1800)
    ? Math.round(rawDurationSeconds)
    : Math.min(1800, Math.max(1, Math.round((subMs - startMs) / 1000)));

  const durationMinutes = Math.round((durationSeconds / 60) * 100) / 100;

  // Calculate score immediately on server
  let score = 0;
  let wrong = 0;
  let unanswered = 0;
  const wrongIds = [];
  const sanitizedAnswers = {};

  for (const qId of questionIdList) {
    const canonicalAns = answerKeyMap.get(qId);
    const rawUserAns = testAnswers[qId];
    const userAns = (rawUserAns !== undefined && rawUserAns !== null && rawUserAns !== '')
      ? String(rawUserAns).trim().toLowerCase()
      : null;

    if (!userAns || !['a', 'b', 'c', 'd'].includes(userAns)) {
      unanswered++;
      wrongIds.push(qId);
    } else if (userAns === canonicalAns) {
      score++;
      sanitizedAnswers[qId] = userAns;
    } else {
      wrong++;
      wrongIds.push(qId);
      sanitizedAnswers[qId] = userAns;
    }
  }

  const threshold = 20;
  const passedFloor = score >= threshold;
  const passed = passedFloor;
  const certified = score === 30;
  const certifiedAt = certified ? serverSubmittedAt : null;

  const resultPayload = {
    attemptId,
    score,
    total: 30,
    threshold,
    passed,
    passedFloor,
    certified,
    certifiedAt,
    wrong,
    unanswered,
    wrongIds,
    startedAt,
    submittedAt: serverSubmittedAt,
    durationSeconds,
    durationMinutes,
  };

  if (!global.franchiseQuizResultCache) global.franchiseQuizResultCache = new Map();
  if (!global.franchiseQuizResultInFlight) global.franchiseQuizResultInFlight = new Map();
  if (global.franchiseQuizResultCache.size > 2000) {
    global.franchiseQuizResultCache.clear();
  }

  const normalizedIncomingKey = learnerKey || null;
  const cachedEntry = global.franchiseQuizResultCache.get(attemptId);
  if (cachedEntry) {
    const cachedPayload = cachedEntry.payload || cachedEntry;
    if ((cachedEntry.learnerKey || null) !== normalizedIncomingKey) {
      return res.status(403).json({ ok: false, error: 'Mã lượt thi không thuộc mã đối tác này.' });
    }
    if (cachedPayload.certified === true) {
      return res.status(200).json({
        ok: true,
        ...cachedPayload,
        duplicate: true,
        dbConfigured: true,
        dbSynced: true,
        eduSynced: true,
      });
    }
  }

  const inFlightPromise = global.franchiseQuizResultInFlight.get(attemptId);
  if (inFlightPromise) {
    try {
      const resolved = await inFlightPromise;
      if ((resolved.learnerKey || null) !== normalizedIncomingKey) {
        return res.status(403).json({ ok: false, error: 'Mã lượt thi không thuộc mã đối tác này.' });
      }
      return res.status(200).json({
        ok: true,
        ...resolved.payload,
        duplicate: true,
        dbConfigured: true,
        dbSynced: true,
        eduSynced: true,
      });
    } catch (err) {
      return res.status(err.statusCode || 502).json({
        ok: false,
        error: err.message || 'Lỗi xử lý lượt thi đồng thời.',
        dbConfigured: true,
        primarySynced: Boolean(err.primarySynced),
        eduSynced: Boolean(err.eduSynced),
        dbSynced: false,
      });
    }
  }

  const originBase = originUrl && originUrl.origin ? originUrl.origin : host ? `https://${host}` : 'https://daotao.banhmimahai.vn';
  const derivedPageUrl = `${originBase}/nhuongquyen/`;

  const buildEduRecord = (payloadObj, rowMeta = {}) => {
    const effName = rowMeta.learnerName || learnerName;
    const effAddr = rowMeta.storeAddress !== undefined ? rowMeta.storeAddress : storeAddress;
    const effKey = rowMeta.learnerKey !== undefined ? rowMeta.learnerKey : learnerKey;
    const displayName = effAddr
      ? `${effName} (${effAddr})`
      : effKey
        ? `${effName} (${effKey})`
        : effName;

    return {
      attempt_id: payloadObj.attemptId,
      portal: 'nhuongquyen',
      learner_name: displayName,
      unit: 'Bộ phận Phát triển nhượng quyền',
      contact_identifier: effKey || '',
      store_address: effAddr || '',
      score: payloadObj.score,
      total: payloadObj.total || 30,
      threshold: payloadObj.threshold || 20,
      passed: payloadObj.passedFloor,
      wrong: payloadObj.wrong,
      unanswered: payloadObj.unanswered,
      mode: 'Thi chính thức',
      dataset_version: DATASET_VERSION,
      page_url: derivedPageUrl,
      question_ids: Array.isArray(rowMeta.questionIds) ? rowMeta.questionIds : questionIdList,
      answers: rowMeta.answers && typeof rowMeta.answers === 'object' ? rowMeta.answers : sanitizedAnswers,
      started_at: payloadObj.startedAt,
      submitted_at: payloadObj.submittedAt,
      duration_seconds: payloadObj.durationSeconds,
      duration_minutes: payloadObj.durationMinutes,
    };
  };

  const executeResultProcess = (async () => {
    const cacheIfCertified = (entry) => {
      if (entry && entry.payload && entry.payload.certified === true) {
        global.franchiseQuizResultCache.set(attemptId, entry);
      }
    };

    const ensureEduMirror = async (payloadObj, rowMeta = {}, primaryFlag = true) => {
      const mirrorRes = await insertEduQuizAttemptIfAbsent(buildEduRecord(payloadObj, rowMeta));
      if (!mirrorRes.ok) {
        throw makeHttpError(502, 'Không thể đồng bộ bản ghi tổng hợp kết quả thi.', {
          primarySynced: primaryFlag,
          eduSynced: false,
        });
      }
      if (!mirrorRes.inserted) {
        const refetchEdu = await getEduQuizAttempt(attemptId);
        if (!refetchEdu.ok || !refetchEdu.row) {
          throw makeHttpError(502, 'Không thể xác minh bản ghi tổng hợp lượt thi.', {
            primarySynced: primaryFlag,
            eduSynced: false,
          });
        }
        if (refetchEdu.row.portal !== 'nhuongquyen') {
          throw makeHttpError(409, 'Mã lượt thi thuộc cổng đào tạo khác.');
        }
        if ((refetchEdu.row.contact_identifier || '') !== (rowMeta.learnerKey || '')) {
          throw makeHttpError(409, 'Mã lượt thi đã tồn tại với định danh khác.');
        }
        return refetchEdu.row;
      }
      return null;
    };

    const buildProgressPayload = (
      existing,
      payloadObj,
      effAttemptId,
      effName,
      effAddr,
      effKey,
      rowQuestionIds,
      rowAnswers
    ) => {
      const { phone, partnerCode } = detectPhoneAndCode(effKey);
      const existingPhase = existing ? existing.phase : 'exam_ready';
      const alreadyCertified = existingPhase === 'certified';

      let nextPhase = 'exam_ready';
      if (alreadyCertified || payloadObj.certified) {
        nextPhase = 'certified';
      } else if (payloadObj.passedFloor) {
        nextPhase = 'remediation';
      }

      const activeExamState =
        nextPhase === 'remediation'
          ? {
              phase: 'remediation',
              attemptId: effAttemptId,
              questionIds: Array.isArray(rowQuestionIds) ? rowQuestionIds : questionIdList,
              answers: rowAnswers && typeof rowAnswers === 'object' ? rowAnswers : sanitizedAnswers,
              startedAt: payloadObj.startedAt,
              wrongIds: payloadObj.wrongIds,
              remediationMasteredIds: [],
              remediationQueueIds: payloadObj.wrongIds,
              remediationAnswers: {},
              score: payloadObj.score,
            }
          : null;

      return {
        learner_key: effKey,
        partner_code: (existing && existing.partner_code) || partnerCode,
        phone: (existing && existing.phone) || phone,
        learner_name: effName,
        store_address: effAddr || (existing && existing.store_address) || '',
        phase: nextPhase,
        study_mastered_ids: existing && Array.isArray(existing.study_mastered_ids) ? existing.study_mastered_ids : [],
        study_retry_queue: existing && Array.isArray(existing.study_retry_queue) ? existing.study_retry_queue : [],
        study_chunk_index: existing ? existing.study_chunk_index || 0 : 0,
        active_exam_state: alreadyCertified ? null : activeExamState,
        ...(alreadyCertified
          ? {
              latest_attempt_id: existing.latest_attempt_id || effAttemptId,
              latest_score: typeof existing.latest_score === 'number' ? existing.latest_score : payloadObj.score,
              certified_at: existing.certified_at || payloadObj.certifiedAt || payloadObj.submittedAt,
              certificate_code: existing.certificate_code || effAttemptId,
            }
          : {
              latest_attempt_id: effAttemptId,
              latest_score: payloadObj.score,
              ...(payloadObj.certified
                ? { certified_at: payloadObj.submittedAt, certificate_code: effAttemptId }
                : {}),
            }),
      };
    };

    // Step A: Read-first idempotency & cross-portal / learnerKey conflict guard
    if (learnerKey) {
      const attCheck = await getExamAttempt(attemptId);
      if (!attCheck.ok) {
        throw makeHttpError(502, 'Không thể kiểm tra lịch sử lượt thi trên cơ sở dữ liệu.', {
          primarySynced: false,
          eduSynced: false,
        });
      }
      if (attCheck.row) {
        if (attCheck.row.learner_key !== learnerKey) {
          throw makeHttpError(403, 'Mã lượt thi không thuộc mã đối tác này.');
        }
        const storedPayload = formatAttemptRow(attCheck.row);
        // Crash-recovery heal ONLY when progress has no recorded attempt yet (never overwrite a newer attempt!)
        const progCheck = await getLearnerProgress(learnerKey);
        if (!progCheck.ok) {
          throw makeHttpError(502, 'Không thể đọc tiến độ hiện tại từ cơ sở dữ liệu.', {
            primarySynced: true,
            eduSynced: false,
          });
        }
        if (
          progCheck.row &&
          progCheck.row.phase !== 'certified' &&
          !progCheck.row.latest_attempt_id
        ) {
          const healProg = buildProgressPayload(
            progCheck.row,
            storedPayload,
            attemptId,
            attCheck.row.learner_name,
            attCheck.row.store_address || '',
            attCheck.row.learner_key,
            attCheck.row.question_ids,
            attCheck.row.answers
          );
          const healRes = await upsertLearnerProgress(healProg);
          if (!healRes.ok) {
            throw makeHttpError(502, 'Không thể khôi phục tiến độ sau lượt thi trước.', {
              primarySynced: true,
              eduSynced: false,
            });
          }
        }
        await ensureEduMirror(storedPayload, {
          learnerName: attCheck.row.learner_name,
          storeAddress: attCheck.row.store_address || '',
          learnerKey: attCheck.row.learner_key,
          questionIds: attCheck.row.question_ids,
          answers: attCheck.row.answers,
        }, true);
        const entry = { learnerKey: attCheck.row.learner_key, payload: storedPayload };
        cacheIfCertified(entry);
        return { ...entry, duplicate: true };
      }

      // Guard against collision with an anonymous or cross-portal edu_quiz_attempts row
      const eduCheck = await getEduQuizAttempt(attemptId);
      if (!eduCheck.ok) {
        throw makeHttpError(502, 'Không thể kiểm tra lịch sử lượt thi trên cơ sở dữ liệu.', {
          primarySynced: false,
          eduSynced: false,
        });
      }
      if (eduCheck.row) {
        throw makeHttpError(409, 'Mã lượt thi đã tồn tại trên hệ thống.');
      }
    } else {
      const eduCheck = await getEduQuizAttempt(attemptId);
      if (!eduCheck.ok) {
        throw makeHttpError(502, 'Không thể kiểm tra lịch sử lượt thi trên cơ sở dữ liệu.', {
          primarySynced: false,
          eduSynced: false,
        });
      }
      if (eduCheck.row) {
        if (eduCheck.row.portal !== 'nhuongquyen' || (eduCheck.row.contact_identifier || '') !== '') {
          throw makeHttpError(409, 'Mã lượt thi đã tồn tại trên hệ thống.');
        }
        const storedPayload = formatEduAttemptRow(eduCheck.row);
        const entry = { learnerKey: null, payload: storedPayload };
        cacheIfCertified(entry);
        return { ...entry, duplicate: true };
      }
    }

    // Step B: FK-safe write order — NEVER mutate certified/score on progress BEFORE attempt insert succeeds
    let primarySynced = false;
    if (learnerKey) {
      const existingRes = await getLearnerProgress(learnerKey);
      if (!existingRes.ok) {
        throw makeHttpError(502, 'Không thể đọc tiến độ hiện tại từ cơ sở dữ liệu.', {
          primarySynced: false,
          eduSynced: false,
        });
      }
      const existing = existingRes.row;
      if (!existing) {
        const { phone, partnerCode } = detectPhoneAndCode(learnerKey);
        const stubRes = await insertLearnerProgressIfAbsent({
          learner_key: learnerKey,
          partner_code: partnerCode,
          phone,
          learner_name: learnerName,
          store_address: storeAddress,
          phase: 'exam_ready',
          study_mastered_ids: [],
          study_retry_queue: [],
          study_chunk_index: 0,
        });
        if (!stubRes.ok) {
          throw makeHttpError(502, 'Không thể khởi tạo hồ sơ học viên.', {
            primarySynced: false,
            eduSynced: false,
          });
        }
      }

      const attemptRes = await insertExamAttemptIfAbsent({
        attempt_id: attemptId,
        learner_key: learnerKey,
        learner_name: learnerName,
        store_address: storeAddress,
        question_ids: questionIdList,
        answers: sanitizedAnswers,
        wrong_ids: wrongIds,
        score,
        total: 30,
        threshold,
        passed_floor: passedFloor,
        remediation_completed: certified,
        remediation_completed_at: certified ? serverSubmittedAt : null,
        certified,
        started_at: startedAt,
        submitted_at: serverSubmittedAt,
        duration_seconds: durationSeconds,
      });
      if (!attemptRes.ok) {
        throw makeHttpError(502, 'Không thể lưu chi tiết lượt thi.', {
          primarySynced: false,
          eduSynced: false,
        });
      }

      if (!attemptRes.inserted) {
        const refetchRes = await getExamAttempt(attemptId);
        if (!refetchRes.ok || !refetchRes.row) {
          throw makeHttpError(502, 'Không thể xác minh kết quả lượt thi sau xung đột đồng thời.', {
            primarySynced: false,
            eduSynced: false,
          });
        }
        if (refetchRes.row.learner_key !== learnerKey) {
          throw makeHttpError(403, 'Mã lượt thi không thuộc mã đối tác này.');
        }
        const storedPayload = formatAttemptRow(refetchRes.row);
        await ensureEduMirror(storedPayload, {
          learnerName: refetchRes.row.learner_name,
          storeAddress: refetchRes.row.store_address || '',
          learnerKey: refetchRes.row.learner_key,
          questionIds: refetchRes.row.question_ids,
          answers: refetchRes.row.answers,
        }, true);
        const entry = { learnerKey: refetchRes.row.learner_key, payload: storedPayload };
        cacheIfCertified(entry);
        return { ...entry, duplicate: true };
      }

      primarySynced = true;

      const latestProgRes = await getLearnerProgress(learnerKey);
      if (!latestProgRes.ok) {
        throw makeHttpError(502, 'Không thể đọc tiến độ để cập nhật sau khi lưu bài thi.', {
          primarySynced: true,
          eduSynced: false,
        });
      }
      const progPayload = buildProgressPayload(
        latestProgRes.row,
        resultPayload,
        attemptId,
        learnerName,
        storeAddress,
        learnerKey
      );
      const progRes = await upsertLearnerProgress(progPayload);
      if (!progRes.ok) {
        throw makeHttpError(502, 'Không thể cập nhật tiến độ học viên.', {
          primarySynced: true,
          eduSynced: false,
        });
      }
    }

    const existingConflictEdu = await ensureEduMirror(resultPayload, {
      learnerName,
      storeAddress,
      learnerKey: learnerKey || '',
    }, primarySynced);

    if (!learnerKey && existingConflictEdu) {
      const storedPayload = formatEduAttemptRow(existingConflictEdu);
      const entry = { learnerKey: null, payload: storedPayload };
      cacheIfCertified(entry);
      return { ...entry, duplicate: true };
    }

    const entry = { learnerKey: learnerKey || null, payload: resultPayload };
    cacheIfCertified(entry);
    return { ...entry, duplicate: false };
  })();

  global.franchiseQuizResultInFlight.set(attemptId, executeResultProcess);

  try {
    const resolved = await executeResultProcess;
    return res.status(200).json({
      ok: true,
      ...resolved.payload,
      duplicate: resolved.duplicate,
      dbConfigured: true,
      dbSynced: true,
      eduSynced: true,
    });
  } catch (err) {
    return res.status(err.statusCode || 502).json({
      ok: false,
      error: err.message || 'Không thể lưu kết quả thi vào hệ thống.',
      dbConfigured: true,
      primarySynced: Boolean(err.primarySynced),
      eduSynced: Boolean(err.eduSynced),
      dbSynced: false,
    });
  } finally {
    global.franchiseQuizResultInFlight.delete(attemptId);
  }
};
