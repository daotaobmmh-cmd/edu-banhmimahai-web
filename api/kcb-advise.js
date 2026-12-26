/**
 * api/kcb-advise.js — Optional Grounded AI Advisor for /kcb/
 *
 * Vercel Node Serverless Function.
 * - Gracefully returns { configured: false, mode: "local" } when neither
 *   GEMINI_API_KEY nor OPENROUTER_API_KEY is configured.
 * - When configured, calls the model with an 8s AbortController timeout
 *   (RULE-EDU-DATA-001 resilient serverless pattern).
 * - Enforces a deterministic 5-digit code hallucination guard: every 5-digit
 *   facility code in the AI reply MUST belong to the provided candidates or
 *   lockedMatches list; otherwise rejects and signals client to fall back.
 */

const MAX_CANDIDATES = 12;
const MAX_LOCKED = 6;
const MAX_QUERY_LEN = 320;
const API_TIMEOUT_MS = 8000;

const RATE_MAX = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const rateBuckets = new Map();

function getClientIp(req) {
  const xff = (req.headers && req.headers['x-forwarded-for']) || '';
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  const realIp = (req.headers && req.headers['x-real-ip']) || '';
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const fresh = (rateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (fresh.length >= RATE_MAX) {
    rateBuckets.set(ip, fresh);
    return false;
  }
  fresh.push(now);
  rateBuckets.set(ip, fresh);
  if (rateBuckets.size > 2000) {
    for (const [k, arr] of rateBuckets.entries()) {
      const alive = arr.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (alive.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, alive);
    }
  }
  return true;
}

function safeStr(val, maxLen) {
  return String(val || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeFacility(item) {
  if (!item || typeof item !== 'object') return null;
  const code = String(item.code || '').trim();
  if (!/^\d{5}$/.test(code)) return null;
  return {
    code,
    name: safeStr(item.name, 140),
    old_district: safeStr(item.old_district, 60),
    ward: safeStr(item.ward, 60),
    address: safeStr(item.address, 200),
    tier_label: safeStr(item.tier_label, 50),
    type_label: safeStr(item.type_label, 30),
    schedule_labels: Array.isArray(item.schedule_labels)
      ? item.schedule_labels.slice(0, 5).map((x) => safeStr(x, 30))
      : [],
    note: safeStr(item.note, 260),
    lock_reason: safeStr(item.lock_reason, 120),
    age_note: safeStr(item.age_note, 80),
  };
}

function buildSystemPrompt() {
  return [
    'Bạn là Trợ lý tư vấn chọn nơi khám chữa bệnh (KCB) BHYT ban đầu Quý I/2027 cho Đồng nghiệp Nhà Má Hải (Văn phòng chính: 670 - 672 đường 3 tháng 2, Phường Diên Hồng, TP.HCM).',
    'Quy tắc bắt buộc:',
    '1. CHỈ tư vấn và so sánh dựa trên danh sách JSON `candidates` (đã xác minh nhận đăng ký mới/đổi cho NLĐ). Tuyệt đối KHÔNG tự bịa tên cơ sở hoặc mã 5 chữ số ngoài danh sách.',
    '2. Nếu `lockedMatches` không rỗng, mở đầu bằng cảnh báo ngắn rõ ràng rằng cơ sở đó KHÔNG nhận đổi/đăng ký mới Quý I/2027 theo TB 11384/TB-BHXH và nêu đúng lý do trong `lock_reason`.',
    '3. So sánh tối đa 3 lựa chọn phù hợp nhất theo cấu trúc súc tích (mỗi ý 1–2 câu): nêu rõ Tên cơ sở + Mã BV (5 số) + lý do nên chọn (tuyến chuyên môn, lịch T7/CN/ngoài giờ, vị trí gần/thuận đường).',
    '4. Kết thúc bằng 1 câu nhắc gọn: khi chốt nơi chọn, gửi Tên cơ sở + Mã BV (5 số) cho Đồng nghiệp Lê Hoàng Quỳnh Trâm (Phòng HCNS) trước ngày 31/12/2026.',
    '5. Viết tiếng Việt tự nhiên, ngắn gọn, dễ đọc trên điện thoại, dưới 220 từ.',
  ].join('\n');
}

function hasForeignFiveDigitCode(text, allowedCodes) {
  const matches = String(text || '').match(/\b\d{5}\b/g) || [];
  for (const m of matches) {
    if (!allowedCodes.has(m)) {
      return m;
    }
  }
  return null;
}

async function callGemini(apiKey, promptText, signal) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
      contents: [{ role: 'user', parts: [{ text: promptText }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 512,
      },
    }),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = await res.json();
  const part = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0];
  return part && part.text ? String(part.text).trim() : '';
}

async function callOpenRouter(apiKey, promptText, signal) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal,
    body: JSON.stringify({
      model: 'google/gemini-2.5-flash',
      temperature: 0.2,
      max_tokens: 512,
      messages: [
        { role: 'system', content: buildSystemPrompt() },
        { role: 'user', content: promptText },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
  const data = await res.json();
  const msg = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  return msg ? String(msg).trim() : '';
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet, noai, noimageai');

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const openrouterKey = (process.env.OPENROUTER_API_KEY || '').trim();

  if (!geminiKey && !openrouterKey) {
    return res.status(200).json({ ok: true, configured: false, mode: 'local' });
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ ok: true, configured: true, fallback: true, reason: 'rate_limit' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid JSON body' });
    }
  }
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, error: 'Missing request payload' });
  }

  const query = safeStr(body.query, MAX_QUERY_LEN);
  const candidates = (Array.isArray(body.candidates) ? body.candidates : [])
    .slice(0, MAX_CANDIDATES)
    .map(sanitizeFacility)
    .filter(Boolean);
  const lockedMatches = (Array.isArray(body.lockedMatches) ? body.lockedMatches : [])
    .slice(0, MAX_LOCKED)
    .map(sanitizeFacility)
    .filter(Boolean);

  if (!query || candidates.length === 0) {
    return res.status(400).json({ ok: false, error: 'Query and at least one candidate are required' });
  }

  const allowedCodes = new Set([
    ...candidates.map((c) => c.code),
    ...lockedMatches.map((l) => l.code),
  ]);

  const userPayload = JSON.stringify({
    query,
    lockedMatches,
    candidates,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const answer = geminiKey
      ? await callGemini(geminiKey, userPayload, controller.signal)
      : await callOpenRouter(openrouterKey, userPayload, controller.signal);

    clearTimeout(timer);

    if (!answer) {
      return res.status(200).json({ ok: true, configured: true, fallback: true, reason: 'empty_response' });
    }

    const foreignCode = hasForeignFiveDigitCode(answer, allowedCodes);
    if (foreignCode) {
      return res.status(200).json({
        ok: true,
        configured: true,
        fallback: true,
        reason: 'hallucination_guard_triggered',
      });
    }

    return res.status(200).json({
      ok: true,
      configured: true,
      mode: 'ai',
      provider: geminiKey ? 'gemini' : 'openrouter',
      answer,
    });
  } catch {
    clearTimeout(timer);
    return res.status(200).json({ ok: true, configured: true, fallback: true, reason: 'upstream_error' });
  }
};
