const fs = require('fs');
const path = require('path');
const {
  checkApprovedRequestOrigin,
  isValidIsoTimestamp,
  checkApiRateLimit,
  isSupabaseConfigured,
  getEduQuizAttempt,
  insertEduQuizAttemptIfAbsent,
} = require('./_supabase-edu');

let canonicalAnswerKey = null;

function getCanonicalAnswerKey() {
  if (canonicalAnswerKey) return canonicalAnswerKey;
  try {
    let filePath = path.join(process.cwd(), 'kynangsale', 'questions.js');
    if (!fs.existsSync(filePath)) {
      filePath = path.join(__dirname, '..', 'kynangsale', 'questions.js');
    }
    const code = fs.readFileSync(filePath, 'utf8');
    const win = {};
    const fn = new Function('window', code);
    fn(win);
    const map = new Map();
    const questions = win.KYNANGSALE_QUESTIONS || win.HOINHAP_QUESTIONS || [];
    if (!Array.isArray(questions) || questions.length !== 200) {
      console.error('Canonical dataset length mismatch. Expected 200, got:', questions.length);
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
    if (map.size !== 200) {
      console.error('Canonical map size mismatch. Expected 200 unique IDs, got:', map.size);
      return null;
    }
    canonicalAnswerKey = map;
    return map;
  } catch (err) {
    console.error('Failed to load canonical answer key:', err.message);
    return null;
  }
}

function formatStoredKnsResult(row) {
  const score = typeof row.score === 'number' ? row.score : 0;
  const threshold = typeof row.threshold === 'number' ? row.threshold : 48;
  const passed = typeof row.passed === 'boolean' ? row.passed : score >= threshold;
  return {
    attemptId: row.attempt_id,
    duplicate: true,
    dbSynced: true,
    score,
    total: typeof row.total === 'number' ? row.total : 60,
    threshold,
    passed,
    wrong: typeof row.wrong === 'number' ? row.wrong : 0,
    unanswered: typeof row.unanswered === 'number' ? row.unanswered : 0,
    startedAt: row.started_at || null,
    submittedAt: row.submitted_at || null,
    durationSeconds: typeof row.duration_seconds === 'number' ? row.duration_seconds : 0,
    durationMinutes: Number(row.duration_minutes || 0),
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

  if (!checkApiRateLimit(req, 'kynangsale-quiz-result', 120)) {
    return res.status(429).json({ ok: false, error: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít phút.' });
  }

  if (!isSupabaseConfigured()) {
    return res.status(503).json({ ok: false, error: 'Quiz result storage not configured.' });
  }

  const body = req.body || {};
  const attemptId = String(body.attemptId || '').trim();
  const learnerName = String(body.learnerName || '').trim();
  const learnerEmail = String(body.learnerEmail || body.email || body.phoneNumber || '').trim();
  const phoneNumber = learnerEmail;
  const testAnswers = body.testAnswers;
  const rawQuestions = body.testQuestions;
  const rawStartedAt = body.startedAt;
  const rawSubmittedAt = body.submittedAt;
  const rawDurationSeconds = body.durationSeconds;

  const attemptIdRegex = /^[a-zA-Z0-9_-]{16,100}$/;
  if (!attemptId || !attemptIdRegex.test(attemptId)) {
    return res.status(400).json({ ok: false, error: 'Mã lượt thi không hợp lệ.' });
  }

  if (!learnerName || learnerName.length > 100) {
    return res.status(400).json({ ok: false, error: 'Họ tên không được để trống và không vượt quá 100 ký tự.' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phoneRegex = /^(03|05|07|08|09)\d{8}$/;
  if (!learnerEmail || learnerEmail.length > 254 || (!emailRegex.test(learnerEmail) && !phoneRegex.test(learnerEmail))) {
    return res.status(400).json({ ok: false, error: 'Địa chỉ Gmail / Email không hợp lệ.' });
  }

  if (!Array.isArray(rawQuestions) || rawQuestions.length !== 60) {
    return res.status(400).json({ ok: false, error: 'Danh sách câu hỏi phải chứa đúng 60 câu.' });
  }

  const questionIdList = [];
  for (const item of rawQuestions) {
    const qId = (typeof item === 'object' && item !== null ? String(item.id || '') : String(item)).trim();
    if (!qId) {
      return res.status(400).json({ ok: false, error: 'ID câu hỏi không được để trống.' });
    }
    questionIdList.push(qId);
  }

  if (new Set(questionIdList).size !== 60) {
    return res.status(400).json({ ok: false, error: 'Bài thi chứa câu hỏi bị trùng lặp.' });
  }

  if (typeof testAnswers !== 'object' || testAnswers === null || Array.isArray(testAnswers)) {
    return res.status(400).json({ ok: false, error: 'Bộ câu trả lời phải là một object.' });
  }

  const allowedKeySet = new Set(questionIdList);
  for (const key of Object.keys(testAnswers)) {
    if (!allowedKeySet.has(key)) {
      return res.status(400).json({ ok: false, error: `Key '${key}' trong testAnswers không thuộc danh sách 60 câu hỏi.` });
    }
  }

  const answerKeyMap = getCanonicalAnswerKey();
  if (!answerKeyMap || answerKeyMap.size !== 200) {
    return res.status(500).json({ ok: false, error: 'Không thể tải bộ đáp án chuẩn 200 câu.' });
  }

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

  const durationSeconds =
    typeof rawDurationSeconds === 'number' && rawDurationSeconds >= 0 && rawDurationSeconds <= 2700
      ? Math.round(rawDurationSeconds)
      : Math.min(2700, Math.max(1, Math.round((subMs - startMs) / 1000)));

  const durationMinutes = Math.round((durationSeconds / 60) * 100) / 100;

  if (!global.kynangsaleQuizResultCache) global.kynangsaleQuizResultCache = new Map();
  if (!global.kynangsaleQuizResultInFlight) global.kynangsaleQuizResultInFlight = new Map();
  if (global.kynangsaleQuizResultCache.size > 2000) {
    global.kynangsaleQuizResultCache.clear();
  }

  const cached = global.kynangsaleQuizResultCache.get(attemptId);
  if (cached) {
    return res.status(200).json({ ok: true, ...cached, duplicate: true, dbSynced: true });
  }

  const inFlightPromise = global.kynangsaleQuizResultInFlight.get(attemptId);
  if (inFlightPromise) {
    try {
      const result = await inFlightPromise;
      return res.status(200).json({ ok: true, ...result, duplicate: true, dbSynced: true });
    } catch (err) {
      return res.status(err.statusCode || 502).json({
        ok: false,
        error: err.message || 'Lỗi xử lý lượt thi đồng thời.',
        dbSynced: false,
      });
    }
  }

  const executeResultProcess = (async () => {
    const existingRes = await getEduQuizAttempt(attemptId);
    if (!existingRes.ok) {
      throw new Error('Không thể kiểm tra dữ liệu bài thi.');
    }
    if (existingRes.row) {
      if (existingRes.row.portal !== 'kynangsale') {
        const conflictErr = new Error('Mã lượt thi thuộc cổng đào tạo khác.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
      const storedResult = formatStoredKnsResult(existingRes.row);
      global.kynangsaleQuizResultCache.set(attemptId, storedResult);
      return storedResult;
    }

    let score = 0;
    let wrong = 0;
    let unanswered = 0;
    const sanitizedAnswers = {};

    for (const qId of questionIdList) {
      const canonicalAns = answerKeyMap.get(qId);
      const rawUserAns = testAnswers[qId];
      const userAns =
        rawUserAns !== undefined && rawUserAns !== null && rawUserAns !== ''
          ? String(rawUserAns).trim().toLowerCase()
          : null;
      const validAns = userAns && ['a', 'b', 'c', 'd'].includes(userAns) ? userAns : null;

      sanitizedAnswers[qId] = validAns;
      if (!validAns) {
        unanswered++;
      } else if (validAns === canonicalAns) {
        score++;
      } else {
        wrong++;
      }
    }

    const threshold = 48;
    const passed = score >= threshold;
    const DATASET_VERSION = 'kynangsale-v3.0';
    const serverSubmittedAt = new Date().toISOString();
    const originBase = originUrl && originUrl.origin ? originUrl.origin : host ? `https://${host}` : 'https://daotao.banhmimahai.vn';
    const derivedPageUrl = `${originBase}/kynangsale/`;

    const record = {
      attempt_id: attemptId,
      portal: 'kynangsale',
      learner_name: learnerName,
      unit: '',
      contact_identifier: phoneNumber,
      store_address: '',
      score,
      total: 60,
      threshold,
      passed,
      wrong,
      unanswered,
      mode: 'Thi chính thức',
      dataset_version: DATASET_VERSION,
      page_url: derivedPageUrl,
      question_ids: questionIdList,
      answers: sanitizedAnswers,
      started_at: startedAt,
      submitted_at: serverSubmittedAt,
      duration_seconds: durationSeconds,
      duration_minutes: durationMinutes,
    };

    const insertRes = await insertEduQuizAttemptIfAbsent(record);
    if (!insertRes.ok) {
      throw new Error('Không thể ghi kết quả thi vào hệ thống.');
    }

    if (!insertRes.inserted) {
      const refetchRes = await getEduQuizAttempt(attemptId);
      if (!refetchRes.ok || !refetchRes.row) {
        throw new Error('Không thể xác minh kết quả lượt thi sau xung đột đồng thời.');
      }
      if (refetchRes.row.portal !== 'kynangsale') {
        const conflictErr = new Error('Mã lượt thi thuộc cổng đào tạo khác.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
      const storedResult = formatStoredKnsResult(refetchRes.row);
      global.kynangsaleQuizResultCache.set(attemptId, storedResult);
      return storedResult;
    }

    const resultPayload = {
      attemptId,
      duplicate: false,
      dbSynced: true,
      score,
      total: 60,
      threshold,
      passed,
      wrong,
      unanswered,
      startedAt,
      submittedAt: serverSubmittedAt,
      durationSeconds,
      durationMinutes,
    };
    global.kynangsaleQuizResultCache.set(attemptId, resultPayload);
    return resultPayload;
  })();

  global.kynangsaleQuizResultInFlight.set(attemptId, executeResultProcess);

  try {
    const resultData = await executeResultProcess;
    return res.status(200).json({ ok: true, ...resultData });
  } catch (err) {
    return res.status(err.statusCode || 502).json({
      ok: false,
      error: err.message || 'Không thể lưu kết quả thi vào hệ thống.',
      dbSynced: false,
    });
  } finally {
    global.kynangsaleQuizResultInFlight.delete(attemptId);
  }
};
