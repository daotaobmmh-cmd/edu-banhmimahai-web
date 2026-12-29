const SUPABASE_TIMEOUT_MS = 8000;

function isApprovedEduDomain(d) {
  if (!d) return true;
  return (
    d === 'daotao.banhmimahai.vn' ||
    d.endsWith('.banhmimahai.vn') ||
    d.endsWith('.vercel.app') ||
    d === 'localhost' ||
    d === '127.0.0.1'
  );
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
  isSupabaseConfigured,
  buildSupabaseHeaders,
  supabaseEduRequest,
  getEduQuizAttempt,
  insertEduQuizAttemptIfAbsent,
  upsertEduQuizAttempt,
  insertEduQuestionFeedback,
  insertEduPromptFeedback,
};
