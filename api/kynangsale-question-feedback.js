const {
  checkApprovedRequestOrigin,
  isValidHttpsEduUrl,
  isValidIsoTimestamp,
  checkApiRateLimit,
  isSupabaseConfigured,
  insertEduQuestionFeedback,
} = require('./_supabase-edu');

function safeInt(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100000, Math.trunc(n)));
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
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  if (!checkApiRateLimit(req, 'kynangsale-feedback', 60)) {
    return res.status(429).json({ ok: false, error: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít phút.' });
  }

  if (!isSupabaseConfigured()) {
    return res.status(503).json({ ok: false, error: 'Feedback endpoint setup missing.' });
  }

  const body = req.body || {};
  const feedbackText = String(body.feedbackText || '').trim();
  if (feedbackText.length > 1000) {
    return res.status(400).json({ ok: false, error: 'Góp ý không được vượt quá 1000 ký tự.' });
  }

  const learnerName = String(body.learnerName || '').trim().slice(0, 100);
  const phoneNumber = String(body.learnerEmail || body.email || body.phoneNumber || '').trim().slice(0, 100);
  const stableId = String(body.stableId || '').trim().slice(0, 80);
  const displayNumber = String(body.displayNumber || '').trim();
  const sectionNo = String(body.sectionNo || '').trim();
  const sectionName = String(body.sectionName || '').trim().slice(0, 100);
  const questionText = String(body.questionText || '').trim().slice(0, 500);
  const selectedAnswer = String(body.selectedAnswer || '').trim().slice(0, 100);
  const correctAnswer = String(body.correctAnswer || '').trim().slice(0, 100);
  const mode = String(body.mode || '').trim();
  const pageUrl = String(body.pageUrl || '').trim().slice(0, 500);
  const rawSubmittedAt = String(body.submittedAt || new Date().toISOString()).trim();
  const submittedAt = isValidIsoTimestamp(rawSubmittedAt) ? rawSubmittedAt : new Date().toISOString();

  if (!feedbackText || !learnerName || !stableId || !questionText) {
    return res.status(400).json({ ok: false, error: 'Thiếu thông tin bắt buộc.' });
  }

  const displayName = phoneNumber ? `${learnerName} (${phoneNumber})` : learnerName;

  const dbRes = await insertEduQuestionFeedback({
    portal: 'kynangsale',
    status: 'Mới',
    feedback_text: feedbackText,
    learner_name: displayName,
    learner_meta: phoneNumber,
    stable_id: stableId,
    display_number: safeInt(displayNumber),
    section_no: safeInt(sectionNo),
    section_name: sectionName,
    question_text: questionText,
    selected_answer: selectedAnswer,
    correct_answer: correctAnswer,
    mode: mode === 'test' ? 'Thi' : 'Luyện tập',
    page_url: isValidHttpsEduUrl(pageUrl),
    submitted_at: submittedAt,
  });

  if (!dbRes.ok) {
    return res.status(502).json({ ok: false, error: 'Không thể lưu góp ý vào hệ thống.' });
  }

  return res.status(200).json({ ok: true });
};
