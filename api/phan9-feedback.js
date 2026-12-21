const crypto = require('node:crypto');
const {
  PHAN9_REVIEW_DATA,
  ALL_ITEMS_MAP,
  VALID_SCOPES,
  VALID_DECISIONS,
  VALID_PIN_CHOICES,
  DECISION_LABELS
} = require('./_phan9-data');

const CHALLENGE_DIFFICULTY_ZEROS = '000'; // 12 bits zero (~5-15ms browser compute)
const CHALLENGE_MIN_AGE_MS = 3000;
const CHALLENGE_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 64 * 1024;
const GET_LIMIT = { max: 60, windowMs: 10 * 60 * 1000 };
const POST_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 };
const DEDUP_WINDOW_MS = 60 * 1000;
const WEBHOOK_TIMEOUT_MS = 15000;

const BLOCKED_UA_REGEX = /(bot|crawler|spider|curl|wget|python-requests|python-urllib|go-http-client|scrapy|headlesschrome|phantomjs|puppeteer|playwright|gptbot|chatgpt-user|oai-searchbot|claudebot|claude-web|perplexitybot|ccbot|bytespider|anthropic-ai|meta-externalagent|amazonbot|applebot-extended|diffbot|google-extended|httpx|axios\/|libwww-perl|nikto|sqlmap|nmap)/i;

const getBuckets = new Map();
const postBuckets = new Map();
const dedupCache = new Map();

function resetRateLimiters() {
  getBuckets.clear();
  postBuckets.clear();
  dedupCache.clear();
}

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

function checkRateLimit(bucketMap, key, max, windowMs, nowMs) {
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  const prev = bucketMap.get(key) || [];
  const fresh = prev.filter((ts) => now - ts < windowMs);
  if (fresh.length >= max) {
    bucketMap.set(key, fresh);
    return false;
  }
  fresh.push(now);
  bucketMap.set(key, fresh);
  if (bucketMap.size > 5000) {
    for (const [k, arr] of bucketMap.entries()) {
      const alive = arr.filter((ts) => now - ts < windowMs);
      if (alive.length === 0) bucketMap.delete(k);
      else bucketMap.set(k, alive);
    }
  }
  return true;
}

function isAllowedHost(host) {
  if (!host) return false;
  const lower = String(host).toLowerCase();
  if (lower.startsWith('localhost:') || lower.startsWith('127.0.0.1:') || lower === 'localhost' || lower === '127.0.0.1') {
    return true;
  }
  if (lower === 'daotao.banhmimahai.vn') return true;
  if (lower === 'edu-banhmimahai-web.vercel.app') return true;
  if (/^edu-banhmimahai-[a-z0-9-]+\.vercel\.app$/.test(lower)) return true;
  return false;
}

function isAllowedRequest(req) {
  const host = (req.headers && req.headers.host) || '';
  if (!isAllowedHost(host)) return false;

  const originHeader = (req.headers && (req.headers.origin || req.headers.referer)) || '';
  if (!originHeader) {
    // Allow direct GET from allowed host only if Sec-Fetch-Site isn't cross-site
    const sfs = String((req.headers && req.headers['sec-fetch-site']) || '').toLowerCase();
    if (req.method === 'GET' && (!sfs || sfs === 'same-origin' || sfs === 'none')) {
      return true;
    }
    return false;
  }

  let parsed;
  try {
    parsed = new URL(originHeader);
  } catch (e) {
    return false;
  }
  return parsed.host.toLowerCase() === String(host).toLowerCase();
}

function isBlockedUserAgent(ua) {
  const text = String(ua || '').trim();
  if (!text) return true;
  return BLOCKED_UA_REGEX.test(text);
}

function timingSafeEquals(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAccessCodeValid(req) {
  const configured = process.env.PHAN9_ACCESS_CODE;
  if (!configured) return true;
  const provided = (req.headers && req.headers['x-access-code']) || '';
  return timingSafeEquals(provided, configured);
}

function createChallengeToken(secret, nowMs) {
  const issuedAt = typeof nowMs === 'number' ? nowMs : Date.now();
  const payloadObj = {
    issuedAt,
    nonce: crypto.randomBytes(12).toString('hex'),
    difficulty: CHALLENGE_DIFFICULTY_ZEROS.length * 4
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('hex');
  return `${payloadB64}.${sig}`;
}

function verifyChallengeToken(token, secret, nowMs) {
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  if (!token || typeof token !== 'string' || !secret) {
    return { ok: false, reason: 'MISSING_TOKEN' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, reason: 'MALFORMED_TOKEN' };
  }
  const [payloadB64, sigHex] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('hex');
  if (!timingSafeEquals(sigHex, expectedSig)) {
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch (e) {
    return { ok: false, reason: 'INVALID_PAYLOAD' };
  }
  if (!payload || typeof payload.issuedAt !== 'number') {
    return { ok: false, reason: 'INVALID_ISSUED_AT' };
  }
  const ageMs = now - payload.issuedAt;
  if (ageMs < CHALLENGE_MIN_AGE_MS) {
    return { ok: false, reason: 'TOO_FAST' };
  }
  if (ageMs > CHALLENGE_MAX_AGE_MS) {
    return { ok: false, reason: 'EXPIRED' };
  }
  return { ok: true, payload };
}

function verifyPow(challenge, powNonce) {
  if (!challenge || powNonce === undefined || powNonce === null) return false;
  const nonceStr = String(powNonce);
  if (!nonceStr || nonceStr.length > 32) return false;
  const digest = crypto.createHash('sha256').update(`${challenge}:${nonceStr}`).digest('hex');
  return digest.startsWith(CHALLENGE_DIFFICULTY_ZEROS);
}

function sanitizeSheetCell(input, maxLen = 1000) {
  const cleaned = String(input || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
  if (!cleaned) return '';
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return "'" + cleaned;
  }
  return cleaned;
}

function setNoStoreHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noai, noimageai');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

async function postToWebhookWithRetry(url, payload, maxRetries = 1) {
  const bodyStr = JSON.stringify(payload);
  let lastErr = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);
    try {
      const fetchFn = global.customFetch || fetch;
      const upstream = await fetchFn(url, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr,
        signal: controller.signal
      });
      clearTimeout(timer);
      if (upstream.ok || (upstream.status >= 300 && upstream.status < 400)) {
        return { ok: true, status: upstream.status };
      }
      if (upstream.status >= 500 && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      return { ok: false, status: upstream.status };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
    }
  }
  return { ok: false, error: lastErr ? lastErr.message : 'Upstream failed' };
}

function buildCleanSubmission(body, nowMs) {
  const ts = typeof nowMs === 'number' ? nowMs : Date.now();
  const reviewerName = sanitizeSheetCell(body.reviewerName, 80);
  if (reviewerName.length < 2) {
    return { error: 'Vui lòng nhập họ tên hợp lệ (tối thiểu 2 ký tự).' };
  }

  const scopeId = String(body.scopeId || 'all').trim();
  const scopeObj = VALID_SCOPES.get(scopeId);
  if (!scopeObj) {
    return { error: 'Phạm vi góp ý không hợp lệ.' };
  }

  const rawDecisions = body.decisions && typeof body.decisions === 'object' ? body.decisions : {};
  const rawComments = body.comments && typeof body.comments === 'object' ? body.comments : {};
  const rawPin = String(body.generalPinChoice || '').trim();
  const generalPinChoice = VALID_PIN_CHOICES.has(rawPin) ? rawPin : '';
  const generalNotes = sanitizeSheetCell(body.generalNotes || '', 1000);

  const partId = 'P9-' + scopeObj.id.toUpperCase();
  const answersObj = {};
  const commentsObj = {};
  const resultsObj = {};
  const questionsPayload = [];

  for (const [itemId, item] of ALL_ITEMS_MAP.entries()) {
    const rawDec = Object.prototype.hasOwnProperty.call(rawDecisions, itemId) ? String(rawDecisions[itemId] || '').trim() : '';
    const dec = VALID_DECISIONS.has(rawDec) ? rawDec : null;
    const comment = Object.prototype.hasOwnProperty.call(rawComments, itemId) ? sanitizeSheetCell(rawComments[itemId], 1000) : '';

    if (!dec && !comment) continue;

    const decText = dec ? DECISION_LABELS[dec] : '';
    const isCorrect = dec ? (dec === 'giu') : null;

    if (dec) {
      answersObj[itemId] = dec;
      resultsObj[itemId] = isCorrect;
    }
    if (comment) {
      commentsObj[itemId] = comment;
    }

    questionsPayload.push({
      id: itemId,
      partId,
      question: sanitizeSheetCell(`[${itemId}] ${item.title}: ${item.detail}`, 600),
      selectedAnswer: dec,
      selectedAnswerText: decText,
      correctAnswer: 'giu',
      correctAnswerText: DECISION_LABELS.giu,
      isCorrect,
      explanation: item.needsVerify ? sanitizeSheetCell(`Điểm cần xác nhận: ${item.verifyQuestion}`, 400) : '',
      comment
    });
  }

  if (generalPinChoice || generalNotes) {
    const summaryId = 'P9-CHUNG';
    if (generalPinChoice) {
      answersObj[summaryId] = generalPinChoice;
      resultsObj[summaryId] = true;
    }
    if (generalNotes) {
      commentsObj[summaryId] = generalNotes;
    }
    questionsPayload.push({
      id: summaryId,
      partId,
      question: '[P9-CHUNG] Chốt tỷ lệ câu Phần 9 & góp ý bổ sung ngoài danh mục',
      selectedAnswer: generalPinChoice || null,
      selectedAnswerText: generalPinChoice,
      correctAnswer: '',
      correctAnswerText: '',
      isCorrect: generalPinChoice ? true : null,
      explanation: 'Góp ý chung cho buổi họp ngày 22/12/2026',
      comment: generalNotes
    });
  }

  if (questionsPayload.length === 0) {
    return { error: 'Vui lòng đánh dấu ít nhất một mục hoặc nhập ghi chú trước khi gửi.' };
  }

  return {
    submission: {
      id: 'sub_p9_' + ts,
      createdAt: new Date(ts).toISOString(),
      reviewerName,
      selectedPart: {
        partId,
        title: 'Phần 9 — ' + scopeObj.shortLabel,
        questionRange: 'Phần 9 · ' + scopeObj.shortLabel
      },
      answers: answersObj,
      comments: commentsObj,
      results: resultsObj,
      questions: questionsPayload
    }
  };
}

async function handler(req, res) {
  setNoStoreHeaders(res);

  if (req.method === 'OPTIONS') {
    const originHeader = (req.headers && req.headers.origin) || '';
    if (originHeader && isAllowedRequest(req)) {
      res.setHeader('Access-Control-Allow-Origin', originHeader);
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Access-Code');
    return res.status(204).end();
  }

  if (!isAllowedRequest(req)) {
    return res.status(403).json({ ok: false, error: 'Truy cập bị từ chối.' });
  }

  const ua = (req.headers && req.headers['user-agent']) || '';
  if (isBlockedUserAgent(ua)) {
    return res.status(403).json({ ok: false, error: 'Trình duyệt không được hỗ trợ.' });
  }

  if (!isAccessCodeValid(req)) {
    return res.status(401).json({ ok: false, error: 'Mã truy cập nội bộ không đúng.' });
  }

  const ip = getClientIp(req);
  const signingSecret = process.env.PHAN9_SIGNING_SECRET;

  if (req.method === 'GET') {
    if (!signingSecret) {
      return res.status(503).json({ ok: false, error: 'Cấu hình bảo mật chưa sẵn sàng.' });
    }
    if (!checkRateLimit(getBuckets, ip, GET_LIMIT.max, GET_LIMIT.windowMs)) {
      return res.status(429).json({ ok: false, error: 'Bạn tải trang quá nhanh, vui lòng thử lại sau ít phút.' });
    }
    const challenge = createChallengeToken(signingSecret);
    return res.status(200).json({
      ok: true,
      challenge,
      data: PHAN9_REVIEW_DATA
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const webhookUrl = process.env.PHAN9_SHEET_WEBHOOK_URL;
  if (!signingSecret || !webhookUrl) {
    return res.status(503).json({ ok: false, error: 'Hệ thống tiếp nhận góp ý chưa sẵn sàng.' });
  }

  const contentType = String((req.headers && req.headers['content-type']) || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return res.status(415).json({ ok: false, error: 'Định dạng dữ liệu không hợp lệ.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
      return res.status(413).json({ ok: false, error: 'Dữ liệu gửi lên quá lớn.' });
    }
    try {
      body = JSON.parse(body);
    } catch (e) {
      return res.status(400).json({ ok: false, error: 'Dữ liệu JSON không hợp lệ.' });
    }
  } else if (body && typeof body === 'object') {
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
      return res.status(413).json({ ok: false, error: 'Dữ liệu gửi lên quá lớn.' });
    }
  } else {
    return res.status(400).json({ ok: false, error: 'Thiếu dữ liệu góp ý.' });
  }

  // Honeypot trap
  const hp1 = String(body.website || '').trim();
  const hp2 = String(body.companyWebsite || '').trim();
  if (hp1 || hp2) {
    return res.status(400).json({ ok: false, error: 'Yêu cầu không hợp lệ.' });
  }

  // Verify HMAC challenge & dwell time
  const tokenCheck = verifyChallengeToken(body.challenge, signingSecret);
  if (!tokenCheck.ok) {
    const msg = tokenCheck.reason === 'TOO_FAST'
      ? 'Bạn thao tác hơi nhanh, vui lòng kiểm tra lại và gửi sau vài giây.'
      : tokenCheck.reason === 'EXPIRED'
        ? 'Phiên góp ý đã hết hạn, vui lòng tải lại trang (bản nháp vẫn được giữ).'
        : 'Xác thực phiên không hợp lệ, vui lòng tải lại trang.';
    return res.status(403).json({ ok: false, error: msg, code: tokenCheck.reason });
  }

  // Verify micro Proof-of-Work
  if (!verifyPow(body.challenge, body.powNonce)) {
    return res.status(403).json({ ok: false, error: 'Xác minh chống bot chưa đạt, vui lòng thử lại.' });
  }

  // IP Rate limit
  if (!checkRateLimit(postBuckets, ip, POST_LIMIT.max, POST_LIMIT.windowMs)) {
    return res.status(429).json({ ok: false, error: 'Bạn đã gửi quá nhiều lần trong 10 phút, vui lòng đợi ít phút.' });
  }

  // Validate closed schema & sanitize cells
  const built = buildCleanSubmission(body);
  if (built.error) {
    return res.status(400).json({ ok: false, error: built.error });
  }

  const dedupKey = crypto
    .createHash('sha256')
    .update(JSON.stringify({
      n: built.submission.reviewerName,
      a: built.submission.answers,
      c: built.submission.comments
    }))
    .digest('hex');

  const now = Date.now();
  const prevDup = dedupCache.get(dedupKey);
  if (prevDup && now - prevDup < DEDUP_WINDOW_MS) {
    return res.status(429).json({ ok: false, error: 'Bản góp ý này vừa được gửi, vui lòng không bấm lặp lại.' });
  }
  dedupCache.set(dedupKey, now);
  if (dedupCache.size > 2000) {
    for (const [k, ts] of dedupCache.entries()) {
      if (now - ts >= DEDUP_WINDOW_MS) dedupCache.delete(k);
    }
  }

  const upstream = await postToWebhookWithRetry(webhookUrl, built.submission, 1);
  if (!upstream.ok) {
    dedupCache.delete(dedupKey);
    return res.status(502).json({ ok: false, error: 'Không kết nối được bảng tổng hợp lúc này. Bạn có thể bấm Sao chép tóm tắt để gửi tạm.' });
  }

  return res.status(200).json({
    ok: true,
    id: built.submission.id
  });
}

handler._helpers = {
  isBlockedUserAgent,
  isAllowedHost,
  isAllowedRequest,
  sanitizeSheetCell,
  verifyPow,
  createChallengeToken,
  verifyChallengeToken,
  buildCleanSubmission,
  getClientIp,
  resetRateLimiters,
  CHALLENGE_DIFFICULTY_ZEROS
};

module.exports = handler;
