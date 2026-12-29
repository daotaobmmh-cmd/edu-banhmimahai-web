const {
  isSupabaseConfigured,
  insertEduPromptFeedback,
} = require('../_supabase-edu');

function isAllowedOrigin(originStr, reqHost) {
  if (!originStr) return false;
  let parsed;
  try {
    parsed = new URL(originStr);
  } catch {
    return false;
  }

  const hostname = parsed.hostname;
  const protocol = parsed.protocol;

  if ((hostname === 'localhost' || hostname === '127.0.0.1') && (protocol === 'http:' || protocol === 'https:')) {
    return true;
  }

  if (protocol !== 'https:') return false;

  const isCustomDomain = hostname === 'daotao.banhmimahai.vn';
  const isVercelPrimary = hostname === 'edu-banhmimahai-web.vercel.app';
  const isVercelPreview =
    (hostname.startsWith('edu-banhmimahai-web-') || hostname.startsWith('edu-banhmimahai-')) &&
    hostname.endsWith('.vercel.app');

  if (!isCustomDomain && !isVercelPrimary && !isVercelPreview) {
    return false;
  }

  if (reqHost && hostname !== 'localhost' && hostname !== '127.0.0.1') {
    if (parsed.host !== reqHost) {
      return false;
    }
  }

  return true;
}

function isValidHttpsSourceUrl(urlStr) {
  if (!urlStr) return null;
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return null;
    const hn = parsed.hostname;
    const isCustomDomain = hn === 'daotao.banhmimahai.vn';
    const isVercelPrimary = hn === 'edu-banhmimahai-web.vercel.app';
    const isVercelPreview =
      (hn.startsWith('edu-banhmimahai-web-') || hn.startsWith('edu-banhmimahai-')) &&
      hn.endsWith('.vercel.app');
    if (isCustomDomain || isVercelPrimary || isVercelPreview) {
      return parsed.href;
    }
  } catch {}
  return null;
}

module.exports = async function handler(req, res) {
  const host = req.headers.host || '';
  const originHeader = req.headers.origin || '';
  const refererHeader = req.headers.referer || '';

  let effectiveOrigin = originHeader;
  if (!effectiveOrigin && refererHeader) {
    try {
      effectiveOrigin = new URL(refererHeader).origin;
    } catch {}
  }

  const isLocalhost = host.startsWith('localhost:') || host.startsWith('127.0.0.1:');

  if (!isLocalhost && !originHeader && !refererHeader) {
    return res.status(403).json({ ok: false, error: 'Forbidden.' });
  }

  const validOrigin = isAllowedOrigin(effectiveOrigin, isLocalhost ? '' : host);

  if (req.method === 'OPTIONS') {
    if (!validOrigin) {
      return res.status(403).json({ ok: false, error: 'Forbidden.' });
    }
    res.setHeader('Access-Control-Allow-Origin', effectiveOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  if (!validOrigin) {
    return res.status(403).json({ ok: false, error: 'Forbidden.' });
  }

  const contentType = (req.headers['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('application/json')) {
    return res.status(415).json({ ok: false, error: 'Unsupported Media Type.' });
  }

  const body = req.body || {};
  const rawBodyStr = JSON.stringify(body);
  if (rawBodyStr.length > 10000) {
    return res.status(413).json({ ok: false, error: 'Payload Too Large.' });
  }

  const hpWebsite = String(body.website || '').trim();
  const hpCompany = String(body.company || '').trim();
  if (hpWebsite || hpCompany) {
    return res.status(200).json({ ok: true });
  }

  if (!isSupabaseConfigured()) {
    return res.status(503).json({ ok: false, error: 'Feedback endpoint setup missing.' });
  }

  const promptId = String(body.promptId || '').trim();
  const promptTitle = String(body.promptTitle || '').trim().slice(0, 300);
  const category = String(body.category || '').trim();
  const feedback = String(body.feedback || '').trim();
  const rawSource = String(body.source || '').trim();

  if (!promptId || !/^[a-zA-Z0-9_-]{1,40}$/.test(promptId)) {
    return res.status(400).json({ ok: false, error: 'Mã prompt không hợp lệ.' });
  }

  if (!promptTitle) {
    return res.status(400).json({ ok: false, error: 'Thiếu tên prompt.' });
  }

  const allowedCategories = ['Hệ thống', 'Lõi', 'Tình huống'];
  if (!allowedCategories.includes(category)) {
    return res.status(400).json({ ok: false, error: 'Nhóm prompt không hợp lệ.' });
  }

  if (!feedback || feedback.length < 5 || feedback.length > 1500) {
    return res.status(400).json({ ok: false, error: 'Nội dung góp ý không hợp lệ (tối thiểu 5, tối đa 1500 ký tự).' });
  }

  const validSourceUrl = isValidHttpsSourceUrl(rawSource);

  const dbRes = await insertEduPromptFeedback({
    title: `Góp ý ${promptId} · ${promptTitle}`.slice(0, 1900),
    prompt_id: promptId,
    prompt_title: promptTitle,
    category,
    feedback,
    contributor: 'Đồng nghiệp Nhà Má Hải',
    status: 'Mới',
    source_url: validSourceUrl,
    submitted_at: new Date().toISOString(),
  });

  if (!dbRes.ok) {
    return res.status(502).json({ ok: false, error: 'Không thể lưu góp ý vào hệ thống.' });
  }

  return res.status(200).json({ ok: true });
};
