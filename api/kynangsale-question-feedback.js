const {
  isApprovedEduDomain,
  isSupabaseConfigured,
  insertEduQuestionFeedback,
} = require('./_supabase-edu');

module.exports = async function handler(req, res) {
  const host = req.headers.host || '';
  const originHeader = req.headers.origin || req.headers.referer || '';
  let originHost = '';

  if (originHeader) {
    try {
      originHost = new URL(originHeader).host;
    } catch {
      return res.status(403).json({ ok: false, error: 'Invalid Origin.' });
    }
  }

  const isVercelApp =
    host === 'edu-banhmimahai-web.vercel.app' ||
    (host.startsWith('edu-banhmimahai-web-') && host.endsWith('.vercel.app'));
  const isApprovedHost =
    isVercelApp || host === 'daotao.banhmimahai.vn' || host.startsWith('localhost:') || host.startsWith('127.0.0.1:');

  if (!isApprovedHost || (originHost && originHost !== host) || !isApprovedEduDomain(host.split(':')[0])) {
    return res.status(403).json({ ok: false, error: 'Forbidden.' });
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', originHeader || '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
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
  const stableId = String(body.stableId || '').trim();
  const displayNumber = String(body.displayNumber || '').trim();
  const sectionNo = String(body.sectionNo || '').trim();
  const sectionName = String(body.sectionName || '').trim().slice(0, 100);
  const questionText = String(body.questionText || '').trim().slice(0, 500);
  const selectedAnswer = String(body.selectedAnswer || '').trim();
  const correctAnswer = String(body.correctAnswer || '').trim();
  const mode = String(body.mode || '').trim();
  const pageUrl = String(body.pageUrl || '').trim().slice(0, 500);
  const rawSubmittedAt = String(body.submittedAt || new Date().toISOString()).trim();
  const submittedAt = Number.isNaN(Date.parse(rawSubmittedAt)) ? new Date().toISOString() : rawSubmittedAt;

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
    display_number: Number(displayNumber) || 0,
    section_no: Number(sectionNo) || 0,
    section_name: sectionName,
    question_text: questionText,
    selected_answer: selectedAnswer,
    correct_answer: correctAnswer,
    mode: mode === 'test' ? 'Thi' : 'Luyện tập',
    page_url: pageUrl.startsWith('http') ? pageUrl : null,
    submitted_at: submittedAt,
  });

  if (!dbRes.ok) {
    return res.status(502).json({ ok: false, error: 'Không thể lưu góp ý vào hệ thống.' });
  }

  return res.status(200).json({ ok: true });
};
