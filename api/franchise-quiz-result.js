const NOTION_VERSION = '2022-06-28';
const {
  MIN_CANONICAL_QUESTIONS,
  DATASET_VERSION,
  isApprovedDomain,
  normalizeLearnerKey,
  detectPhoneAndCode,
  getCanonicalAnswerKey,
  isSupabaseConfigured,
  getLearnerProgress,
  upsertLearnerProgress,
  upsertExamAttempt,
} = require('./_supabase-franchise');

module.exports = async function handler(req, res) {
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase().split(':')[0];
  const originHeader = req.headers.origin || req.headers.referer || '';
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
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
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

  if (typeof rawStartedAt !== 'string' || !rawStartedAt.trim() || isNaN(Date.parse(rawStartedAt.trim()))) {
    return res.status(400).json({ ok: false, error: 'Trường startedAt không hợp lệ.' });
  }
  if (typeof rawSubmittedAt !== 'string' || !rawSubmittedAt.trim() || isNaN(Date.parse(rawSubmittedAt.trim()))) {
    return res.status(400).json({ ok: false, error: 'Trường submittedAt không hợp lệ.' });
  }

  const startedAt = rawStartedAt.trim();
  const submittedAt = rawSubmittedAt.trim();

  const startMs = Date.parse(startedAt);
  const subMs = Date.parse(submittedAt);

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
  const certifiedAt = certified ? submittedAt : null;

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
    submittedAt,
    durationSeconds,
    durationMinutes,
  };

  if (!global.franchiseQuizResultCache) global.franchiseQuizResultCache = new Map();
  global.franchiseQuizResultCache.set(attemptId, resultPayload);

  // Supabase Persistence (when configured + learnerKey provided)
  let dbSynced = false;
  if (isSupabaseConfigured() && learnerKey) {
    try {
      const existingRes = await getLearnerProgress(learnerKey);
      const existing = existingRes.ok ? existingRes.row : null;
      const { phone, partnerCode } = detectPhoneAndCode(learnerKey);
      const existingPhase = existing ? existing.phase : 'exam_ready';

      let nextPhase = 'exam_ready';
      if (existingPhase === 'certified' || certified) {
        nextPhase = 'certified';
      } else if (passedFloor) {
        nextPhase = 'remediation';
      }

      const activeExamState =
        nextPhase === 'remediation'
          ? {
              phase: 'remediation',
              attemptId,
              questionIds: questionIdList,
              answers: sanitizedAnswers,
              startedAt,
              wrongIds,
              remediationMasteredIds: [],
              remediationQueueIds: wrongIds,
              score,
            }
          : null;

      await upsertLearnerProgress({
        learner_key: learnerKey,
        partner_code: (existing && existing.partner_code) || partnerCode,
        phone: (existing && existing.phone) || phone,
        learner_name: learnerName,
        store_address: storeAddress || (existing && existing.store_address) || '',
        phase: nextPhase,
        study_mastered_ids: existing && Array.isArray(existing.study_mastered_ids) ? existing.study_mastered_ids : [],
        study_retry_queue: existing && Array.isArray(existing.study_retry_queue) ? existing.study_retry_queue : [],
        study_chunk_index: existing ? existing.study_chunk_index || 0 : 0,
        active_exam_state: activeExamState,
        latest_attempt_id: attemptId,
        latest_score: score,
        ...(certified
          ? { certified_at: submittedAt, certificate_code: attemptId }
          : {}),
      });

      const attemptRes = await upsertExamAttempt({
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
        remediation_completed_at: certified ? submittedAt : null,
        certified,
        started_at: startedAt,
        submitted_at: submittedAt,
        duration_seconds: durationSeconds,
      });

      dbSynced = attemptRes.ok;
    } catch (err) {
      console.error('Supabase sync notice:', err.message);
    }
  }

  // Robust Notion Sync with Timeout Fallback
  const NOTION_TOKEN = process.env.NOTION_TOKEN;
  const NOTION_QUIZ_RESULT_DATA_SOURCE_ID = process.env.NOTION_QUIZ_RESULT_DATA_SOURCE_ID;

  if (NOTION_TOKEN && NOTION_QUIZ_RESULT_DATA_SOURCE_ID) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    try {
      const displayName = storeAddress
        ? `${learnerName} (${storeAddress})`
        : learnerKey
          ? `${learnerName} (${learnerKey})`
          : learnerName;
      const originBase = (originUrl && originUrl.origin) ? originUrl.origin : (host ? `https://${host}` : 'https://daotao.banhmimahai.vn');
      const derivedPageUrl = `${originBase}/nhuongquyen/`;

      const notionPayload = {
        parent: { database_id: NOTION_QUIZ_RESULT_DATA_SOURCE_ID },
        properties: {
          'Result ID': { title: [{ type: 'text', text: { content: attemptId } }] },
          'Họ tên': { rich_text: [{ type: 'text', text: { content: displayName } }] },
          'Đơn vị': { select: { name: 'Bộ phận Phát triển nhượng quyền' } },
          'Điểm': { number: score },
          'Tổng số câu': { number: 30 },
          'Ngưỡng đạt': { number: threshold },
          'Kết quả': { status: { name: passedFloor ? 'Đạt' : 'Chưa đạt' } },
          'Thời gian bắt đầu': { date: { start: startedAt } },
          'Thời gian nộp': { date: { start: submittedAt } },
          'Thời lượng (giây)': { number: durationSeconds },
          'Thời lượng (phút)': { number: durationMinutes },
          'URL': { url: derivedPageUrl },
          'Chế độ': { select: { name: 'Thi chính thức' } },
          'Dataset version': { rich_text: [{ type: 'text', text: { content: DATASET_VERSION } }] },
          'Số câu sai': { number: wrong },
          'Số câu chưa trả lời': { number: unanswered },
        },
      };

      const fetchFn = global.customFetch || fetch;
      const notionRes = await fetchFn('https://api.notion.com/v1/pages', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${NOTION_TOKEN}`,
          'content-type': 'application/json',
          'notion-version': NOTION_VERSION,
        },
        body: JSON.stringify(notionPayload),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!notionRes.ok) {
        const errorText = await notionRes.text().catch(() => '');
        console.error(`Notion sync failed with HTTP ${notionRes.status}:`, errorText);
      } else {
        console.log(`Notion sync succeeded for attemptId ${attemptId}`);
      }
    } catch (err) {
      clearTimeout(timeoutId);
      console.error('Notion sync notice:', err.message);
    }
  }

  return res.status(200).json({ ok: true, ...resultPayload, dbSynced });
};
