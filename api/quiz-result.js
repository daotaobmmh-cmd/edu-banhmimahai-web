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

const APPROVED_UNITS = [
  'Ban giám đốc',
  'Bộ phận Phát triển Khách hàng hiện hữu',
  'Phòng Marketing',
  'Bộ phận Phát triển nhượng quyền',
  'Phòng Kinh doanh',
  'Nhà máy MHF',
  'Phòng Kho vận',
  'Phòng Hành chính - Nhân sự',
  'Phòng Tài chính - Kế toán',
  'Ban Quản lý Quy trình',
  'University',
];

let canonicalAnswerKey = null;

function getCanonicalAnswerKey() {
  if (canonicalAnswerKey) return canonicalAnswerKey;
  try {
    let filePath = path.join(process.cwd(), 'hoinhap', 'questions.js');
    if (!fs.existsSync(filePath)) {
      filePath = path.join(__dirname, '..', 'hoinhap', 'questions.js');
    }
    const code = fs.readFileSync(filePath, 'utf8');
    const win = {};
    const fn = new Function('window', code);
    fn(win);
    const map = new Map();
    const questions = win.HOINHAP_QUESTIONS || [];
    if (!Array.isArray(questions) || questions.length !== 171) {
      console.error('Canonical dataset length mismatch. Expected 171, got:', questions.length);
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
    if (map.size !== 171) {
      console.error('Canonical map size mismatch. Expected 171 unique IDs, got:', map.size);
      return null;
    }
    canonicalAnswerKey = map;
    return map;
  } catch (err) {
    console.error('Failed to load canonical answer key:', err.message);
    return null;
  }
}

function getThresholdForUnit(unit) {
  if (unit === 'Nhà máy MHF' || unit === 'Phòng Kho vận') {
    return 20;
  }
  return 25;
}

function formatStoredResult(row, unitFallback) {
  const score = typeof row.score === 'number' ? row.score : 0;
  const threshold = typeof row.threshold === 'number' ? row.threshold : getThresholdForUnit(unitFallback);
  const passed = typeof row.passed === 'boolean' ? row.passed : score >= threshold;
  return {
    attemptId: row.attempt_id,
    duplicate: true,
    score,
    total: typeof row.total === 'number' ? row.total : 30,
    threshold,
    passed,
    wrong: typeof row.wrong === 'number' ? row.wrong : 0,
    unanswered: typeof row.unanswered === 'number' ? row.unanswered : 0,
    startedAt: row.started_at || null,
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

  if (!checkApiRateLimit(req, 'quiz-result', 120)) {
    return res.status(429).json({ ok: false, error: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít phút.' });
  }

  if (!isSupabaseConfigured()) {
    return res.status(503).json({ ok: false, error: 'Quiz result storage not configured.' });
  }

  const body = req.body || {};
  const attemptId = String(body.attemptId || '').trim();
  const learnerName = String(body.learnerName || '').trim();
  const unit = String(body.unit || '').trim();
  const testAnswers = body.testAnswers;
  const rawQuestions = body.testQuestions;
  const rawStartedAt = body.startedAt;
  const rawSubmittedAt = body.submittedAt;
  const rawDurationSeconds = body.durationSeconds;

  const attemptIdRegex = /^[a-zA-Z0-9_-]{16,100}$/;
  if (!attemptId || !attemptIdRegex.test(attemptId)) {
    return res.status(400).json({ ok: false, error: 'Mã lượt thi không hợp lệ (cần từ 16 đến 100 ký tự hợp lệ).' });
  }

  if (!learnerName || learnerName.length > 100) {
    return res.status(400).json({ ok: false, error: 'Họ tên không được để trống và không vượt quá 100 ký tự.' });
  }

  if (!APPROVED_UNITS.includes(unit)) {
    return res.status(400).json({ ok: false, error: 'Đơn vị không hợp lệ.' });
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

  for (const qId of questionIdList) {
    const val = testAnswers[qId];
    if (val === undefined || val === null) continue;
    if (typeof val === 'string' && val.trim() === '') {
      return res.status(400).json({ ok: false, error: `Đáp án rỗng cho câu hỏi ${qId} không hợp lệ.` });
    }
    const ansStr = String(val).trim().toLowerCase();
    if (!['a', 'b', 'c', 'd'].includes(ansStr)) {
      return res.status(400).json({ ok: false, error: `Đáp án '${val}' cho câu hỏi ${qId} không hợp lệ.` });
    }
  }

  if (!isValidIsoTimestamp(rawStartedAt)) {
    return res.status(400).json({ ok: false, error: 'Trường startedAt phải là chuỗi ISO 8601 hợp lệ.' });
  }
  if (!isValidIsoTimestamp(rawSubmittedAt)) {
    return res.status(400).json({ ok: false, error: 'Trường submittedAt phải là chuỗi ISO 8601 hợp lệ.' });
  }

  const startedAt = rawStartedAt.trim();
  const submittedAt = rawSubmittedAt.trim();
  const startMs = Date.parse(startedAt);
  const subMs = Date.parse(submittedAt);

  if (subMs < startMs) {
    return res.status(400).json({ ok: false, error: 'Thời điểm nộp bài (submittedAt) không được nhỏ hơn thời điểm bắt đầu (startedAt).' });
  }

  if (typeof rawDurationSeconds !== 'number' || !Number.isInteger(rawDurationSeconds) || rawDurationSeconds < 0 || rawDurationSeconds > 1800) {
    return res.status(400).json({ ok: false, error: 'Trường durationSeconds phải là số nguyên (integer JSON number) trong khoảng [0, 1800].' });
  }

  const durationSeconds = rawDurationSeconds;
  const calculatedDeltaSecs = Math.round((subMs - startMs) / 1000);
  if (Math.abs(calculatedDeltaSecs - durationSeconds) > 2) {
    return res.status(400).json({ ok: false, error: 'Thời lượng durationSeconds không khớp với độ lệch (submittedAt - startedAt) vượt quá sai số 2 giây.' });
  }

  const durationMinutes = Math.round((durationSeconds / 60) * 100) / 100;

  const answerKeyMap = getCanonicalAnswerKey();
  if (!answerKeyMap || answerKeyMap.size !== 171) {
    return res.status(500).json({ ok: false, error: 'Không thể tải bộ đáp án chuẩn (yêu cầu đúng 171 câu).' });
  }

  for (const qId of questionIdList) {
    if (!answerKeyMap.has(qId)) {
      return res.status(400).json({ ok: false, error: `Câu hỏi ID '${qId}' không tồn tại trong bộ đáp án chuẩn.` });
    }
  }

  if (!global.quizResultCache) global.quizResultCache = new Map();
  if (!global.quizResultInFlight) global.quizResultInFlight = new Map();
  if (global.quizResultCache.size > 2000) {
    global.quizResultCache.clear();
  }

  const cached = global.quizResultCache.get(attemptId);
  if (cached) {
    return res.status(200).json({ ok: true, ...cached, duplicate: true });
  }

  const inFlightPromise = global.quizResultInFlight.get(attemptId);
  if (inFlightPromise) {
    try {
      const result = await inFlightPromise;
      return res.status(200).json({ ok: true, ...result, duplicate: true });
    } catch (err) {
      return res.status(err.statusCode || 502).json({ ok: false, error: err.message || 'Lỗi xử lý lượt thi đồng thời.' });
    }
  }

  const executeResultProcess = (async () => {
    const existingRes = await getEduQuizAttempt(attemptId);
    if (!existingRes.ok) {
      throw new Error('Không thể kiểm tra dữ liệu bài thi.');
    }
    if (existingRes.row) {
      if (existingRes.row.portal !== 'hoinhap') {
        const conflictErr = new Error('Mã lượt thi thuộc cổng đào tạo khác.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
      const storedResult = formatStoredResult(existingRes.row, unit);
      global.quizResultCache.set(attemptId, storedResult);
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

      sanitizedAnswers[qId] = userAns;
      if (!userAns || !['a', 'b', 'c', 'd'].includes(userAns)) {
        unanswered++;
      } else if (userAns === canonicalAns) {
        score++;
      } else {
        wrong++;
      }
    }

    const threshold = getThresholdForUnit(unit);
    const passed = score >= threshold;
    const DATASET_VERSION = '1f1864a2580138c0d22dd3677df5f38e3bf904234b1e5fcf7c31bb999203cc73';
    const serverSubmittedAt = new Date().toISOString();
    const originBase = originUrl && originUrl.origin ? originUrl.origin : host ? `https://${host}` : 'https://daotao.banhmimahai.vn';
    const derivedPageUrl = `${originBase}/hoinhap/`;

    const record = {
      attempt_id: attemptId,
      portal: 'hoinhap',
      learner_name: learnerName,
      unit,
      contact_identifier: '',
      store_address: '',
      score,
      total: 30,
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
      if (refetchRes.row.portal !== 'hoinhap') {
        const conflictErr = new Error('Mã lượt thi thuộc cổng đào tạo khác.');
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
      const storedResult = formatStoredResult(refetchRes.row, unit);
      global.quizResultCache.set(attemptId, storedResult);
      return storedResult;
    }

    const newResultData = {
      attemptId,
      duplicate: false,
      score,
      total: 30,
      threshold,
      passed,
      wrong,
      unanswered,
      startedAt,
      durationSeconds,
      durationMinutes,
    };
    global.quizResultCache.set(attemptId, newResultData);
    return newResultData;
  })();

  global.quizResultInFlight.set(attemptId, executeResultProcess);

  try {
    const resultData = await executeResultProcess;
    return res.status(200).json({ ok: true, ...resultData });
  } catch (err) {
    return res.status(err.statusCode || 502).json({ ok: false, error: err.message || 'Lỗi lưu kết quả thi.' });
  } finally {
    global.quizResultInFlight.delete(attemptId);
  }
};
