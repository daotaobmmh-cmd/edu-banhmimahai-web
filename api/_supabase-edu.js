const SUPABASE_TIMEOUT_MS = 8000;
const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const apiRateBuckets = new Map();

function isApprovedEduDomain(d) {
  if (!d) return false;
  const host = String(d).toLowerCase().split(':')[0].trim();
  if (!host) return false;
  return (
    host === 'daotao.banhmimahai.vn' ||
    host.endsWith('.banhmimahai.vn') ||
    host === 'edu-banhmimahai-web.vercel.app' ||
    (host.startsWith('edu-banhmimahai-') && host.endsWith('-nguyenlong5238-s-projects.vercel.app')) ||
    host === 'localhost' ||
    host === '127.0.0.1'
  );
}

function isValidHttpsEduUrl(urlStr) {
  if (!urlStr) return null;
  try {
    const parsed = new URL(String(urlStr).trim());
    if (parsed.protocol !== 'https:') return null;
    const hn = parsed.hostname.toLowerCase();
    if (hn === 'localhost' || hn === '127.0.0.1') return null;
    return isApprovedEduDomain(hn) ? parsed.href : null;
  } catch {
    return null;
  }
}

function isValidIsoTimestamp(str) {
  if (typeof str !== 'string') return false;
  const trimmed = str.trim();
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const hh = Number(m[4]);
  const mm = Number(m[5]);
  const ss = Number(m[6]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mm > 59 || ss > 59) return false;
  const cal = new Date(Date.UTC(y, mo - 1, d));
  if (cal.getUTCFullYear() !== y || cal.getUTCMonth() !== mo - 1 || cal.getUTCDate() !== d) return false;
  return !Number.isNaN(Date.parse(trimmed));
}

function getTrustedClientIp(req) {
  const headers = (req && req.headers) || {};
  const vff = String(headers['x-vercel-forwarded-for'] || '').trim();
  if (vff) {
    const parts = vff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  const xff = String(headers['x-forwarded-for'] || '').trim();
  if (xff) {
    const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  const realIp = String(headers['x-real-ip'] || '').trim();
  if (realIp) return realIp;
  return (req && req.socket && req.socket.remoteAddress) || 'unknown';
}

function checkApiRateLimit(req, bucketName, maxReq = 120, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const key = `${bucketName}:${getTrustedClientIp(req)}`;
  const prev = apiRateBuckets.get(key) || [];
  const fresh = prev.filter((ts) => now - ts < windowMs);
  if (fresh.length >= maxReq) {
    apiRateBuckets.set(key, fresh);
    return false;
  }
  fresh.push(now);
  apiRateBuckets.set(key, fresh);
  if (apiRateBuckets.size > 5000) {
    for (const [k, arr] of apiRateBuckets.entries()) {
      const alive = arr.filter((ts) => now - ts < windowMs);
      if (alive.length === 0) apiRateBuckets.delete(k);
      else apiRateBuckets.set(k, alive);
    }
    if (apiRateBuckets.size > 5000) {
      for (const k of apiRateBuckets.keys()) {
        apiRateBuckets.delete(k);
        if (apiRateBuckets.size <= 4000) break;
      }
    }
  }
  return true;
}

function checkApprovedRequestOrigin(req, { requireOriginForPost = true } = {}) {
  const headers = (req && req.headers) || {};
  const hostHdr = String(headers.host || '').toLowerCase().split(',')[0].trim();
  const xfhHdr = String(headers['x-forwarded-host'] || '').toLowerCase().split(',')[0].trim();
  const rawHost = xfhHdr || hostHdr;

  if (
    !rawHost ||
    (hostHdr && !isApprovedEduDomain(hostHdr.split(':')[0])) ||
    (xfhHdr && !isApprovedEduDomain(xfhHdr.split(':')[0]))
  ) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden. Origin mismatch or unauthorized host.',
      host: rawHost,
      hostNoPort: rawHost.split(':')[0],
      isLocal: false,
      originUrl: null,
    };
  }

  const hostNoPort = rawHost.split(':')[0];
  const hostHdrNoPort = hostHdr.split(':')[0];
  const rawIsLocal = hostNoPort === 'localhost' || hostNoPort === '127.0.0.1';
  const hdrIsLocal = hostHdrNoPort === 'localhost' || hostHdrNoPort === '127.0.0.1';
  const isLocal = rawIsLocal && hdrIsLocal;

  const originHeader = String(headers.origin || headers.referer || '').trim();
  if (!isLocal && requireOriginForPost && req.method === 'POST' && !originHeader) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden. Missing Origin or Referer.',
      host: rawHost,
      hostNoPort,
      isLocal,
      originUrl: null,
    };
  }

  let originUrl = null;
  if (originHeader) {
    try {
      originUrl = new URL(originHeader);
    } catch {
      return {
        ok: false,
        status: 403,
        error: 'Invalid Origin format.',
        host: rawHost,
        hostNoPort,
        isLocal,
        originUrl: null,
      };
    }

    const originHostname = originUrl.hostname.toLowerCase();
    const originHost = originUrl.host.toLowerCase();
    if (!isApprovedEduDomain(originHostname)) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden. Origin mismatch or unauthorized host.',
        host: rawHost,
        hostNoPort,
        isLocal,
        originUrl: null,
      };
    }
    if (!isLocal && (originUrl.protocol !== 'https:' || originHost !== rawHost)) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden. Origin mismatch or unauthorized host.',
        host: rawHost,
        hostNoPort,
        isLocal,
        originUrl: null,
      };
    }
  }

  return { ok: true, status: 200, error: null, host: rawHost, hostNoPort, isLocal, originUrl };
}

function isSupabaseConfigured() {
  return Boolean(
    String(process.env.SUPABASE_URL || '').trim() &&
      String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  );
}

function buildSupabaseHeaders(serviceKey, extraHeaders = {}) {
  const isLegacyJwt = !serviceKey.startsWith('sb_secret_') && serviceKey.split('.').length === 3;
  return {
    apikey: serviceKey,
    ...(isLegacyJwt ? { Authorization: `Bearer ${serviceKey}` } : {}),
    'Content-Type': 'application/json',
    ...extraHeaders,
  };
}

function parseRetryAfterMs(headerVal) {
  if (!headerVal) return null;
  const parsedInt = parseInt(headerVal, 10);
  if (!Number.isNaN(parsedInt) && parsedInt >= 0) return parsedInt * 1000;
  const parsedDate = Date.parse(headerVal);
  if (!Number.isNaN(parsedDate)) {
    const diff = parsedDate - Date.now();
    return diff > 0 ? diff : 1000;
  }
  return null;
}

async function supabaseEduRequest(pathAndQuery, options = {}) {
  const baseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !serviceKey) {
    return { ok: false, status: 0, data: null, error: 'Supabase not configured' };
  }

  const method = options.method || 'GET';
  const maxRetries = typeof options.maxRetries === 'number' ? options.maxRetries : 2;
  const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : SUPABASE_TIMEOUT_MS;
  const url = `${baseUrl}/rest/v1/${pathAndQuery}`;
  const headers = buildSupabaseHeaders(serviceKey, options.headers || {});
  const body = options.body !== undefined ? JSON.stringify(options.body) : undefined;
  const fetchFn = global.customSupabaseFetch || fetch;

  let lastError = 'Network error';
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(url, {
        method,
        headers,
        body,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const text = await res.text().catch(() => '');
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = text;
        }
      }

      if (res.ok) {
        return { ok: true, status: res.status, data, error: null };
      }

      const isRetryable = res.status === 429 || (res.status >= 500 && res.status <= 599);
      const errorMsg =
        typeof data === 'object' && data && data.message ? data.message : `HTTP ${res.status}`;
      if (!isRetryable || attempt >= maxRetries) {
        console.error('[supabase-edu]', method, pathAndQuery.split('?')[0], 'HTTP', res.status, errorMsg);
        return { ok: false, status: res.status, data, error: errorMsg };
      }

      const retryAfterHeader =
        res.headers && typeof res.headers.get === 'function' ? res.headers.get('retry-after') : null;
      const parsedDelay = parseRetryAfterMs(retryAfterHeader);
      const delayMs =
        parsedDelay !== null
          ? Math.min(parsedDelay + Math.floor(Math.random() * 150), 3000)
          : 200 * Math.pow(2, attempt) + Math.floor(Math.random() * 100);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    } catch (err) {
      clearTimeout(timeoutId);
      lastError = err?.message || 'Network error';
      if (attempt >= maxRetries) {
        console.error('[supabase-edu]', method, pathAndQuery.split('?')[0], 'ERR', lastError);
        return { ok: false, status: 0, data: null, error: lastError };
      }
      const delayMs = 200 * Math.pow(2, attempt) + Math.floor(Math.random() * 100);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  return { ok: false, status: 0, data: null, error: lastError };
}

async function getEduQuizAttempt(attemptId) {
  const id = encodeURIComponent(attemptId);
  const res = await supabaseEduRequest(`edu_quiz_attempts?attempt_id=eq.${id}&limit=1`);
  if (!res.ok) return { ok: false, row: null, status: res.status, error: res.error };
  const row = Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
  return { ok: true, row, status: res.status, error: null };
}

async function insertEduQuizAttemptIfAbsent(record) {
  const res = await supabaseEduRequest('edu_quiz_attempts?on_conflict=attempt_id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=ignore-duplicates,return=representation',
    },
    body: record,
  });
  if (!res.ok) {
    return { ok: false, inserted: false, row: null, status: res.status, error: res.error };
  }
  const rows = Array.isArray(res.data) ? res.data : [];
  if (rows.length > 0) {
    return { ok: true, inserted: true, row: rows[0], status: res.status, error: null };
  }
  return { ok: true, inserted: false, row: null, status: res.status, error: null };
}

async function upsertEduQuizAttempt(record) {
  const res = await supabaseEduRequest('edu_quiz_attempts?on_conflict=attempt_id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: record,
  });
  if (!res.ok) return { ok: false, row: null, status: res.status, error: res.error };
  const row = Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
  return { ok: true, row, status: res.status, error: null };
}

async function insertEduQuestionFeedback(record) {
  const res = await supabaseEduRequest('edu_question_feedbacks', {
    method: 'POST',
    maxRetries: 0,
    headers: {
      Prefer: 'return=representation',
    },
    body: record,
  });
  if (!res.ok) return { ok: false, row: null, status: res.status, error: res.error };
  const row = Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
  return { ok: true, row, status: res.status, error: null };
}

async function insertEduPromptFeedback(record) {
  const res = await supabaseEduRequest('edu_prompt_feedbacks', {
    method: 'POST',
    maxRetries: 0,
    headers: {
      Prefer: 'return=representation',
    },
    body: record,
  });
  if (!res.ok) return { ok: false, row: null, status: res.status, error: res.error };
  const row = Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
  return { ok: true, row, status: res.status, error: null };
}

module.exports = {
  SUPABASE_TIMEOUT_MS,
  isApprovedEduDomain,
  isValidHttpsEduUrl,
  isValidIsoTimestamp,
  getTrustedClientIp,
  checkApiRateLimit,
  checkApprovedRequestOrigin,
  isSupabaseConfigured,
  buildSupabaseHeaders,
  supabaseEduRequest,
  getEduQuizAttempt,
  insertEduQuizAttemptIfAbsent,
  upsertEduQuizAttempt,
  insertEduQuestionFeedback,
  insertEduPromptFeedback,
};
