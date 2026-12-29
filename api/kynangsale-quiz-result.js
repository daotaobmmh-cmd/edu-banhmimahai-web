const fs = require('fs');
const path = require('path');
const {
  isApprovedEduDomain,
  isSupabaseConfigured,
  upsertEduQuizAttempt,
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

module.exports = async function handler(req, res) {
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase().split(':')[0];
  const originHeader = req.headers.origin || req.headers.referer || '';
  let originUrl = null;
  let originHost = '';

  if (originHeader) {
    try {
      originUrl = new URL(originHeader);
      originHost = originUrl.hostname.toLowerCase();
    } catch {
      return res.status(403).json({ ok: false, error: 'Invalid Origin format.' });
    }
  }

  if (!isApprovedEduDomain(host) || (originHost && !isApprovedEduDomain(originHost))) {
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
  if (!learnerEmail || (!emailRegex.test(learnerEmail) && !phoneRegex.test(learnerEmail))) {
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

  const answerKeyMap = getCanonicalAnswerKey();
  if (!answerKeyMap || answerKeyMap.size !== 200) {
    return res.status(500).json({ ok: false, error: 'Không thể tải bộ đáp án chuẩn 200 câu.' });
  }

  for (const qId of questionIdList) {
    if (!answerKeyMap.has(qId)) {
      return res.status(400).json({ ok: false, error: `Câu hỏi ID '${qId}' không tồn tại trong bộ đáp án chuẩn.` });
    }
  }

  if (typeof rawStartedAt !== 'string' || !rawStartedAt.trim() || Number.isNaN(Date.parse(rawStartedAt.trim()))) {
    return res.status(400).json({ ok: false, error: 'Trường startedAt không hợp lệ.' });
  }
  if (typeof rawSubmittedAt !== 'string' || !rawSubmittedAt.trim() || Number.isNaN(Date.parse(rawSubmittedAt.trim()))) {
    return res.status(400).json({ ok: false, error: 'Trường submittedAt không hợp lệ.' });
  }

  const startedAt = rawStartedAt.trim();
  const submittedAt = rawSubmittedAt.trim();
  const startMs = Date.parse(startedAt);
  const subMs = Date.parse(submittedAt);

  const durationSeconds =
    typeof rawDurationSeconds === 'number' && rawDurationSeconds >= 0 && rawDurationSeconds <= 2700
      ? Math.round(rawDurationSeconds)
      : Math.min(2700, Math.max(1, Math.round((subMs - startMs) / 1000)));

  const durationMinutes = Math.round((durationSeconds / 60) * 100) / 100;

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

  const threshold = 48;
  const passed = score >= threshold;
  const resultPayload = {
    attemptId,
    score,
    total: 60,
    threshold,
    passed,
    wrong,
    unanswered,
    startedAt,
    submittedAt,
    durationSeconds,
    durationMinutes,
  };

  if (!global.kynangsaleQuizResultCache) global.kynangsaleQuizResultCache = new Map();
  global.kynangsaleQuizResultCache.set(attemptId, resultPayload);

  let dbSynced = false;
  if (isSupabaseConfigured()) {
    try {
      const DATASET_VERSION = 'kynangsale-v1.0';
      const originBase = originUrl && originUrl.origin ? originUrl.origin : host ? `https://${host}` : 'https://daotao.banhmimahai.vn';
      const derivedPageUrl = `${originBase}/kynangsale/`;

      const dbRes = await upsertEduQuizAttempt({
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
        submitted_at: submittedAt,
        duration_seconds: durationSeconds,
        duration_minutes: durationMinutes,
      });
      dbSynced = dbRes.ok;
    } catch (err) {
      console.error('Supabase kynangsale sync notice:', err.message);
    }
  }

  return res.status(200).json({ ok: true, ...resultPayload, dbSynced });
};
