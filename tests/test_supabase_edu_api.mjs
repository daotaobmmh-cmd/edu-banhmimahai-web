import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.cwd());

const hoinhapQuestions = require(path.join(ROOT, 'hoinhap', 'questions.js'));
const knsQuestions = require(path.join(ROOT, 'kynangsale', 'questions.js'));
const nqQuestions = require(path.join(ROOT, 'nhuongquyen', 'questions.js'));

const quizResultHandler = require(path.join(ROOT, 'api', 'quiz-result.js'));
const knsQuizResultHandler = require(path.join(ROOT, 'api', 'kynangsale-quiz-result.js'));
const franchiseQuizResultHandler = require(path.join(ROOT, 'api', 'franchise-quiz-result.js'));
const franchiseProgressHandler = require(path.join(ROOT, 'api', 'franchise-progress.js'));
const qfbHandler = require(path.join(ROOT, 'api', 'question-feedback.js'));
const franchiseQfbHandler = require(path.join(ROOT, 'api', 'franchise-question-feedback.js'));
const knsQfbHandler = require(path.join(ROOT, 'api', 'kynangsale-question-feedback.js'));
const promptFbHandler = require(path.join(ROOT, 'api', 'prompt', 'feedback.js'));
const { buildSupabaseHeaders, isValidIsoTimestamp } = require(path.join(ROOT, 'api', '_supabase-edu.js'));
const { markRemediationCertified, normalizeLearnerKey } = require(path.join(ROOT, 'api', '_supabase-franchise.js'));

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(obj) {
      this.body = obj;
      return this;
    },
    end() {
      return this;
    },
  };
}

function pickWrong(q) {
  return ['a', 'b', 'c', 'd'].find((k) => k !== String(q.correctAnswer).toLowerCase());
}

async function runTests() {
  // Strip ALL Notion env vars to prove 0% Notion dependency
  for (const k of Object.keys(process.env)) {
    if (k.startsWith('NOTION_')) delete process.env[k];
  }

  const savedUrl = process.env.SUPABASE_URL;
  const savedKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const savedFetch = global.customSupabaseFetch;

  const store = {
    edu_quiz_attempts: new Map(),
    edu_question_feedbacks: [],
    edu_prompt_feedbacks: [],
    franchise_learner_progress: new Map(),
    franchise_exam_attempts: new Map(),
  };

  let forceFail = false;

  global.customSupabaseFetch = async (url, opts = {}) => {
    if (forceFail) {
      return { ok: false, status: 500, headers: { get: () => null }, text: async () => JSON.stringify({ message: 'Mock DB error' }) };
    }
    const method = (opts.method || 'GET').toUpperCase();
    const parsed = new URL(url);
    const table = parsed.pathname.split('/').pop();
    const body = opts.body ? JSON.parse(opts.body) : null;
    const prefer = String(opts.headers?.Prefer || '');

    if (table === 'edu_quiz_attempts') {
      if (method === 'GET') {
        const id = (parsed.searchParams.get('attempt_id') || '').replace(/^eq\./, '');
        const row = store.edu_quiz_attempts.get(id);
        return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(row ? [row] : []) };
      }
      if (method === 'POST') {
        const exists = store.edu_quiz_attempts.has(body.attempt_id);
        if (prefer.includes('ignore-duplicates') && exists) {
          return { ok: true, status: 200, headers: { get: () => null }, text: async () => '[]' };
        }
        store.edu_quiz_attempts.set(body.attempt_id, { ...body });
        return { ok: true, status: 201, headers: { get: () => null }, text: async () => JSON.stringify([body]) };
      }
    }

    if (table === 'edu_question_feedbacks' && method === 'POST') {
      store.edu_question_feedbacks.push({ ...body });
      return { ok: true, status: 201, headers: { get: () => null }, text: async () => JSON.stringify([body]) };
    }

    if (table === 'edu_prompt_feedbacks' && method === 'POST') {
      store.edu_prompt_feedbacks.push({ ...body });
      return { ok: true, status: 201, headers: { get: () => null }, text: async () => JSON.stringify([body]) };
    }

    if (table === 'franchise_learner_progress') {
      if (method === 'GET') {
        const k = (parsed.searchParams.get('learner_key') || '').replace(/^eq\./, '');
        const row = store.franchise_learner_progress.get(k);
        return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(row ? [row] : []) };
      }
      if (method === 'POST') {
        const prev = store.franchise_learner_progress.get(body.learner_key) || {};
        const merged = { ...prev, ...body, updated_at: new Date().toISOString() };
        store.franchise_learner_progress.set(body.learner_key, merged);
        return { ok: true, status: 201, headers: { get: () => null }, text: async () => JSON.stringify([merged]) };
      }
      if (method === 'PATCH') {
        const k = (parsed.searchParams.get('learner_key') || '').replace(/^eq\./, '');
        const prev = store.franchise_learner_progress.get(k) || { learner_key: k };
        const merged = { ...prev, ...body, updated_at: new Date().toISOString() };
        store.franchise_learner_progress.set(k, merged);
        return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify([merged]) };
      }
    }

    if (table === 'franchise_exam_attempts') {
      if (method === 'GET') {
        const id = (parsed.searchParams.get('attempt_id') || '').replace(/^eq\./, '');
        const row = store.franchise_exam_attempts.get(id);
        return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(row ? [row] : []) };
      }
      if (method === 'POST') {
        const exists = store.franchise_exam_attempts.has(body.attempt_id);
        if (prefer.includes('ignore-duplicates') && exists) {
          return { ok: true, status: 200, headers: { get: () => null }, text: async () => '[]' };
        }
        store.franchise_exam_attempts.set(body.attempt_id, { ...body });
        return { ok: true, status: 201, headers: { get: () => null }, text: async () => JSON.stringify([body]) };
      }
      if (method === 'PATCH') {
        const id = (parsed.searchParams.get('attempt_id') || '').replace(/^eq\./, '');
        const prev = store.franchise_exam_attempts.get(id) || {};
        const merged = { ...prev, ...body };
        store.franchise_exam_attempts.set(id, merged);
        return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify([merged]) };
      }
    }

    return { ok: false, status: 404, headers: { get: () => null }, text: async () => '{}' };
  };

  try {
    // 0. Dual-key header test
    const hOpaque = buildSupabaseHeaders('sb_secret_abc1234567890');
    assert.equal(hOpaque.apikey, 'sb_secret_abc1234567890');
    assert.equal('Authorization' in hOpaque, false);
    const hJwt = buildSupabaseHeaders('eyJ1.eyJ2.sig3');
    assert.equal(hJwt.apikey, 'eyJ1.eyJ2.sig3');
    assert.equal(hJwt.Authorization, 'Bearer eyJ1.eyJ2.sig3');
    console.log('  [PASS] 0. Auth headers: sb_secret_ uses apikey only; legacy JWT uses Bearer');

    // 1. Unset Supabase -> 503 on ALL 8 routes
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    for (const [name, fn, headers] of [
      ['quiz-result', quizResultHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['kynangsale-quiz-result', knsQuizResultHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['franchise-quiz-result', franchiseQuizResultHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['franchise-progress', franchiseProgressHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['question-feedback', qfbHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['franchise-question-feedback', franchiseQfbHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['kynangsale-question-feedback', knsQfbHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['prompt/feedback', promptFbHandler, { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' }],
    ]) {
      const res = createMockRes();
      await fn({ method: 'POST', headers, body: {} }, res);
      assert.equal(res.statusCode, 503, `${name} must return 503 when Supabase unset`);
    }
    console.log('  [PASS] 1. All 8 routes return 503 when Supabase env unset (fail-closed)');

    process.env.SUPABASE_URL = 'https://mock-edu.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_mock_edu_key_999';

    // 2. api/quiz-result.js (/hoinhap/)
    global.quizResultCache = new Map();
    global.quizResultInFlight = new Map();
    const hnQs = hoinhapQuestions.slice(0, 30);
    const hnAns = {};
    hnQs.forEach((q, i) => {
      hnAns[q.id] = i < 26 ? q.correctAnswer : pickWrong(q);
    });
    const nowMs = Date.now();
    const hnBody = {
      attemptId: 'hn_attempt_20261229_0001',
      learnerName: 'Nguyễn Thị Test',
      unit: 'Phòng Marketing',
      testQuestions: hnQs.map((q) => q.id),
      testAnswers: hnAns,
      startedAt: new Date(nowMs - 120000).toISOString(),
      submittedAt: new Date(nowMs).toISOString(),
      durationSeconds: 120,
    };

    const rHn1 = createMockRes();
    await quizResultHandler({ method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: hnBody }, rHn1);
    assert.equal(rHn1.statusCode, 200);
    assert.equal(rHn1.body.duplicate, false);
    assert.equal(rHn1.body.score, 26);
    assert.equal(rHn1.body.passed, true);
    assert.equal(store.edu_quiz_attempts.get('hn_attempt_20261229_0001').portal, 'hoinhap');

    // Duplicate check (after clearing L1 cache to prove DB dedup)
    global.quizResultCache.clear();
    const rHnDup = createMockRes();
    await quizResultHandler({ method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: hnBody }, rHnDup);
    assert.equal(rHnDup.statusCode, 200);
    assert.equal(rHnDup.body.duplicate, true);
    assert.equal(rHnDup.body.score, 26);

    // Invalid unit / origin / DB 500
    const rHnBadUnit = createMockRes();
    await quizResultHandler({ method: 'POST', headers: { host: 'localhost:3000' }, body: { ...hnBody, attemptId: 'hn_attempt_20261229_0002', unit: 'Bad Unit' } }, rHnBadUnit);
    assert.equal(rHnBadUnit.statusCode, 400);

    const rHnBadOrigin = createMockRes();
    await quizResultHandler({ method: 'POST', headers: { host: 'evil.example', origin: 'https://evil.example' }, body: hnBody }, rHnBadOrigin);
    assert.equal(rHnBadOrigin.statusCode, 403);

    forceFail = true;
    global.quizResultCache.clear();
    const rHn502 = createMockRes();
    await quizResultHandler({ method: 'POST', headers: { host: 'localhost:3000' }, body: { ...hnBody, attemptId: 'hn_attempt_20261229_0003' } }, rHn502);
    assert.equal(rHn502.statusCode, 502);
    forceFail = false;
    console.log('  [PASS] 2. api/quiz-result.js (200 insert, DB dedup, 400/403/502)');

    // 3. api/kynangsale-quiz-result.js (/kynangsale/)
    const knsQs = knsQuestions.slice(0, 60);
    const knsAns = {};
    knsQs.forEach((q, i) => {
      knsAns[q.id] = i < 50 ? q.correctAnswer : pickWrong(q);
    });
    const rKns = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'kns_attempt_20261229_0001',
          learnerName: 'Trần Sale Test',
          learnerEmail: 'sale.test@banhmimahai.vn',
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: knsAns,
          startedAt: new Date(nowMs - 300000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 300,
        },
      },
      rKns
    );
    assert.equal(rKns.statusCode, 200);
    assert.equal(rKns.body.score, 50);
    assert.equal(rKns.body.passed, true);
    assert.equal(rKns.body.dbSynced, true);
    assert.equal(store.edu_quiz_attempts.get('kns_attempt_20261229_0001').portal, 'kynangsale');

    const rKnsBad = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'localhost:3000' },
        body: { attemptId: 'kns_attempt_20261229_0002', learnerName: 'X', learnerEmail: 'not-an-email', testQuestions: [], testAnswers: {} },
      },
      rKnsBad
    );
    assert.equal(rKnsBad.statusCode, 400);
    console.log('  [PASS] 3. api/kynangsale-quiz-result.js (200 dbSynced=true, portal=kynangsale, 400 bad email)');

    // 4. api/franchise-quiz-result.js anonymous (no learnerKey) still writes edu_quiz_attempts
    const nqQs = nqQuestions.slice(0, 30);
    const nqAns = {};
    nqQs.forEach((q, i) => {
      nqAns[q.id] = i < 24 ? q.correctAnswer : pickWrong(q);
    });
    const rNqAnon = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'nq_anon_attempt_20261229_01',
          learnerName: 'Đối Tác Ẩn Danh',
          storeAddress: 'Q1 TP.HCM',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns,
          startedAt: new Date(nowMs - 90000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 90,
        },
      },
      rNqAnon
    );
    assert.equal(rNqAnon.statusCode, 200);
    assert.equal(rNqAnon.body.score, 24);
    assert.equal(rNqAnon.body.dbSynced, true);
    assert.equal(store.edu_quiz_attempts.get('nq_anon_attempt_20261229_01').portal, 'nhuongquyen');
    assert.equal(store.edu_quiz_attempts.get('nq_anon_attempt_20261229_01').store_address, 'Q1 TP.HCM');
    console.log('  [PASS] 4. api/franchise-quiz-result.js (anonymous submission mirrored to edu_quiz_attempts)');

    // 5. All 3 question feedback routes
    const fbCases = [
      ['hoinhap', qfbHandler, { learnerName: 'A', stableId: 'q1', questionText: 'Câu hỏi?', feedbackText: 'Góp ý hội nhập.' }, ''],
      ['nhuongquyen', franchiseQfbHandler, { learnerName: 'B', storeAddress: 'Thủ Đức', stableId: 't1', questionText: 'Câu hỏi?', feedbackText: 'Góp ý NQ.' }, 'Thủ Đức'],
      ['kynangsale', knsQfbHandler, { learnerName: 'C', email: 'c@example.com', stableId: 'k1', questionText: 'Câu hỏi?', feedbackText: 'Góp ý KNS.' }, 'c@example.com'],
    ];
    for (const [portal, fn, body, expectedMeta] of fbCases) {
      const rOk = createMockRes();
      await fn({ method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body }, rOk);
      assert.equal(rOk.statusCode, 200);
      assert.equal(rOk.body.ok, true);
      const saved = store.edu_question_feedbacks[store.edu_question_feedbacks.length - 1];
      assert.equal(saved.portal, portal);
      assert.equal(saved.learner_meta, expectedMeta);

      const rLong = createMockRes();
      await fn({ method: 'POST', headers: { host: 'localhost:3000' }, body: { ...body, feedbackText: 'x'.repeat(1001) } }, rLong);
      assert.equal(rLong.statusCode, 400);

      const rBadHost = createMockRes();
      await fn({ method: 'POST', headers: { host: 'evil.example' }, body }, rBadHost);
      assert.equal(rBadHost.statusCode, 403);
    }
    console.log('  [PASS] 5. All 3 question-feedback routes (portals, learner_meta, 400/403)');

    // 6. api/prompt/feedback.js
    const rPfOk = createMockRes();
    await promptFbHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn', 'content-type': 'application/json' },
        body: {
          promptId: 'P-01',
          promptTitle: 'Soạn tin tư vấn',
          category: 'Lõi',
          feedback: 'Cần bổ sung thêm ví dụ khách mới mở xe.',
          source: 'https://daotao.banhmimahai.vn/prompt/',
        },
      },
      rPfOk
    );
    assert.equal(rPfOk.statusCode, 200);
    assert.equal(store.edu_prompt_feedbacks.length, 1);
    assert.equal(store.edu_prompt_feedbacks[0].prompt_id, 'P-01');

    // Honeypot silent drop
    const rPfHp = createMockRes();
    await promptFbHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn', 'content-type': 'application/json' },
        body: { website: 'https://spam.invalid', promptId: 'P-01', promptTitle: 'x', category: 'Lõi', feedback: 'spam spam' },
      },
      rPfHp
    );
    assert.equal(rPfHp.statusCode, 200);
    assert.equal(store.edu_prompt_feedbacks.length, 1, 'Honeypot must NOT insert into DB');

    // Bad category / short / non-JSON / oversized
    const rPfCat = createMockRes();
    await promptFbHandler(
      {
        method: 'POST',
        headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' },
        body: { promptId: 'P-01', promptTitle: 'x', category: 'Sai', feedback: 'hợp lệ dài hơn 5' },
      },
      rPfCat
    );
    assert.equal(rPfCat.statusCode, 400);

    const rPfShort = createMockRes();
    await promptFbHandler(
      {
        method: 'POST',
        headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' },
        body: { promptId: 'P-01', promptTitle: 'x', category: 'Lõi', feedback: 'abc' },
      },
      rPfShort
    );
    assert.equal(rPfShort.statusCode, 400);

    const rPfCt = createMockRes();
    await promptFbHandler(
      {
        method: 'POST',
        headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'text/plain' },
        body: {},
      },
      rPfCt
    );
    assert.equal(rPfCt.statusCode, 415);

    const rPfBig = createMockRes();
    await promptFbHandler(
      {
        method: 'POST',
        headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' },
        body: { promptId: 'P-01', promptTitle: 'x', category: 'Lõi', feedback: 'a'.repeat(10001) },
      },
      rPfBig
    );
    assert.equal(rPfBig.statusCode, 413);
    console.log('  [PASS] 6. api/prompt/feedback.js (200 insert, honeypot drop, 400/413/415)');

    // 7. OPTIONS (204), GET/PUT/DELETE (405), and spoofed Origin/Host/Referer/evil.vercel.app/cross-host (403) across ALL 8 routes
    const allRoutes = [
      ['quiz-result', quizResultHandler, ['GET', 'PUT', 'DELETE']],
      ['kynangsale-quiz-result', knsQuizResultHandler, ['GET', 'PUT', 'DELETE']],
      ['franchise-quiz-result', franchiseQuizResultHandler, ['GET', 'PUT', 'DELETE']],
      ['franchise-progress', franchiseProgressHandler, ['PUT', 'DELETE']],
      ['question-feedback', qfbHandler, ['GET', 'PUT', 'DELETE']],
      ['franchise-question-feedback', franchiseQfbHandler, ['GET', 'PUT', 'DELETE']],
      ['kynangsale-question-feedback', knsQfbHandler, ['GET', 'PUT', 'DELETE']],
      ['prompt/feedback', promptFbHandler, ['GET', 'PUT', 'DELETE']],
    ];
    for (const [name, fn, badMethods] of allRoutes) {
      const rOpt = createMockRes();
      await fn({ method: 'OPTIONS', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' } }, rOpt);
      assert.equal(rOpt.statusCode, 204, `${name} OPTIONS must return 204`);
      assert.equal(rOpt.headers['Access-Control-Allow-Origin'], 'https://daotao.banhmimahai.vn');
      assert.equal(rOpt.headers['Vary'], 'Origin');

      for (const badMethod of badMethods) {
        const rMeth = createMockRes();
        await fn({ method: badMethod, headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' } }, rMeth);
        assert.equal(rMeth.statusCode, 405, `${name} ${badMethod} must return 405`);
      }

      for (const badHdrs of [
        { host: 'evil.com', origin: 'https://evil.com' },
        { host: 'evil.vercel.app', origin: 'https://evil.vercel.app' },
        { host: 'daotao.banhmimahai.vn', origin: 'https://evil.vercel.app' },
        { host: 'daotao.banhmimahai.vn', origin: 'https://edu-banhmimahai-evil.vercel.app' },
        { host: 'daotao.banhmimahai.vn', origin: 'https://edu-banhmimahai-web.vercel.app' },
        { host: 'daotao.banhmimahai.vn', origin: 'http://localhost:3000' },
        { host: 'daotao.banhmimahai.vn', 'x-forwarded-host': 'localhost', origin: 'http://localhost:3000' },
        { host: 'daotao.banhmimahai.vn' }, // missing Origin and Referer on prod POST
        { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn.evil.com' },
        { host: 'daotao.banhmimahai.vn', origin: 'http://daotao.banhmimahai.vn' },
        { host: 'daotao.banhmimahai.vn', origin: 'not-a-valid-url' },
        { host: 'daotao.banhmimahai.vn', referer: 'https://evil.example/page' },
      ]) {
        const rSpoof = createMockRes();
        await fn({ method: 'POST', headers: { 'content-type': 'application/json', ...badHdrs }, body: {} }, rSpoof);
        assert.equal(rSpoof.statusCode, 403, `${name} spoofed headers ${JSON.stringify(badHdrs)} must return 403`);
      }
    }
    // OPTIONS with Referer path must reflect origin only, never full path; portless localhost must succeed
    for (const [name, fn] of [
      ['question-feedback', qfbHandler],
      ['franchise-question-feedback', franchiseQfbHandler],
      ['kynangsale-question-feedback', knsQfbHandler],
    ]) {
      const rOptRef = createMockRes();
      await fn({ method: 'OPTIONS', headers: { host: 'daotao.banhmimahai.vn', referer: 'https://daotao.banhmimahai.vn/hoinhap/?x=1' } }, rOptRef);
      assert.equal(rOptRef.statusCode, 204);
      assert.equal(rOptRef.headers['Access-Control-Allow-Origin'], 'https://daotao.banhmimahai.vn', `${name} OPTIONS must reflect origin only`);
      const rOptNoOrig = createMockRes();
      await fn({ method: 'OPTIONS', headers: { host: 'localhost' } }, rOptNoOrig);
      assert.equal(rOptNoOrig.statusCode, 204, `${name} OPTIONS must allow portless localhost`);
      assert.equal(rOptNoOrig.headers['Access-Control-Allow-Origin'], undefined, `${name} OPTIONS must NOT emit wildcard '*'`);
    }
    console.log('  [PASS] 7. All 8 routes: OPTIONS=204/Vary, 405, strict evil.vercel.app & cross-host=403, portless localhost');

    // 8. Real truncated Vercel preview deploy host must succeed (200) on ALL 7 routes
    const previewHost = 'edu-banhmimahai-91bdoe4za-nguyenlong5238-s-projects.vercel.app';
    const previewHeaders = {
      host: previewHost,
      'x-forwarded-host': previewHost,
      origin: `https://${previewHost}`,
      'content-type': 'application/json',
    };
    const previewPayloads = [
      ['quiz-result', quizResultHandler, { ...hnBody, attemptId: 'hn_preview_20261229_001' }],
      [
        'kynangsale-quiz-result',
        knsQuizResultHandler,
        {
          attemptId: 'kns_preview_20261229_001',
          learnerName: 'Preview Sale',
          learnerEmail: 'preview@banhmimahai.vn',
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: knsAns,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      ],
      [
        'franchise-quiz-result',
        franchiseQuizResultHandler,
        {
          attemptId: 'nq_preview_20261229_001',
          learnerName: 'Preview NQ',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      ],
      ['question-feedback', qfbHandler, { learnerName: 'P', stableId: 'HN-1', questionText: 'Q?', feedbackText: 'Preview ok' }],
      ['franchise-question-feedback', franchiseQfbHandler, { learnerName: 'P', stableId: 't1', questionText: 'Q?', feedbackText: 'Preview ok' }],
      ['kynangsale-question-feedback', knsQfbHandler, { learnerName: 'P', stableId: 'k1', questionText: 'Q?', feedbackText: 'Preview ok' }],
      ['prompt/feedback', promptFbHandler, { promptId: '01', promptTitle: 'Preview', category: 'Lõi', feedback: 'Preview feedback ok' }],
    ];
    for (const [name, fn, body] of previewPayloads) {
      const rPrev = createMockRes();
      await fn({ method: 'POST', headers: previewHeaders, body }, rPrev);
      assert.equal(rPrev.statusCode, 200, `${name} must allow real Vercel preview host ${previewHost}`);
    }
    console.log('  [PASS] 8. All 7 routes accept real truncated Vercel preview deploy host');

    // 9. hoinhap: Ban giám đốc (25), Nhà máy MHF boundary (20 pass / 19 fail), concurrent in-flight lock, DB race refetch
    global.quizResultCache.clear();
    const rBgd = createMockRes();
    await quizResultHandler(
      { method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: { ...hnBody, attemptId: 'hn_bgd_20261229_00001', unit: 'Ban giám đốc' } },
      rBgd
    );
    assert.equal(rBgd.statusCode, 200);
    assert.equal(rBgd.body.threshold, 25);
    assert.equal(rBgd.body.passed, true);

    const makeHnAnsCount = (rightCount) => {
      const a = {};
      hnQs.forEach((q, i) => { a[q.id] = i < rightCount ? q.correctAnswer : pickWrong(q); });
      return a;
    };
    const rMhf20 = createMockRes();
    await quizResultHandler(
      { method: 'POST', headers: { host: 'localhost:3000' }, body: { ...hnBody, attemptId: 'hn_mhf_20_20261229_01', unit: 'Nhà máy MHF', testAnswers: makeHnAnsCount(20) } },
      rMhf20
    );
    assert.equal(rMhf20.body.threshold, 20);
    assert.equal(rMhf20.body.passed, true);

    const rMhf19 = createMockRes();
    await quizResultHandler(
      { method: 'POST', headers: { host: 'localhost:3000' }, body: { ...hnBody, attemptId: 'hn_mhf_19_20261229_01', unit: 'Nhà máy MHF', testAnswers: makeHnAnsCount(19) } },
      rMhf19
    );
    assert.equal(rMhf19.body.threshold, 20);
    assert.equal(rMhf19.body.passed, false);

    // Concurrent duplicate in-flight lock
    let postCalls = 0;
    const baseMock = global.customSupabaseFetch;
    global.customSupabaseFetch = async (url, opts = {}) => {
      const method = (opts.method || 'GET').toUpperCase();
      if (url.includes('edu_quiz_attempts') && method === 'POST') {
        postCalls++;
        await new Promise((r) => setTimeout(r, 30));
      }
      return baseMock(url, opts);
    };
    global.quizResultCache.clear();
    const raceBody = { ...hnBody, attemptId: 'hn_concurrent_20261229' };
    const rC1 = createMockRes();
    const rC2 = createMockRes();
    await Promise.all([
      quizResultHandler({ method: 'POST', headers: { host: 'localhost:3000' }, body: raceBody }, rC1),
      quizResultHandler({ method: 'POST', headers: { host: 'localhost:3000' }, body: raceBody }, rC2),
    ]);
    assert.equal(postCalls, 1, 'In-flight lock must issue exactly 1 DB POST for concurrent identical requests');
    assert.equal([rC1.body.duplicate, rC2.body.duplicate].filter(Boolean).length, 1, 'One concurrent call must be marked duplicate=true');

    // DB race ON CONFLICT DO NOTHING empty array -> refetch stored row
    let getCount = 0;
    const raceAttemptId = 'hn_dbrace_20261229_001';
    store.edu_quiz_attempts.set(raceAttemptId, {
      attempt_id: raceAttemptId, portal: 'hoinhap', score: 27, total: 30, threshold: 25, passed: true, wrong: 3, unanswered: 0, duration_seconds: 120, duration_minutes: 2,
    });
    global.customSupabaseFetch = async (url, opts = {}) => {
      const method = (opts.method || 'GET').toUpperCase();
      if (url.includes(raceAttemptId) && method === 'GET') {
        getCount++;
        if (getCount === 1) {
          // Simulate another instance inserting right between GET and POST
          return { ok: true, status: 200, headers: { get: () => null }, text: async () => '[]' };
        }
      }
      return baseMock(url, opts);
    };
    global.quizResultCache.clear();
    const rRace = createMockRes();
    await quizResultHandler({ method: 'POST', headers: { host: 'localhost:3000' }, body: { ...hnBody, attemptId: raceAttemptId } }, rRace);
    assert.equal(rRace.statusCode, 200);
    assert.equal(rRace.body.duplicate, true);
    assert.equal(rRace.body.score, 27);
    global.customSupabaseFetch = baseMock;
    console.log('  [PASS] 9. hoinhap: Ban giám đốc (25), MHF 20/19 boundary, in-flight lock, DB race refetch');

    // 10. _supabase-edu.js retry/backoff on 429 & 503 + max retry exhaustion + timeout abort
    const { supabaseEduRequest } = require(path.join(ROOT, 'api', '_supabase-edu.js'));
    let tries429 = 0;
    global.customSupabaseFetch = async () => {
      tries429++;
      if (tries429 === 1) {
        return { ok: false, status: 429, headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '0' : null) }, text: async () => '{"message":"rate limited"}' };
      }
      if (tries429 === 2) {
        return { ok: false, status: 503, headers: { get: () => null }, text: async () => '{"message":"unavailable"}' };
      }
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => '[{"ok":1}]' };
    };
    const retryOk = await supabaseEduRequest('edu_quiz_attempts?limit=1', { maxRetries: 2 });
    assert.equal(retryOk.ok, true);
    assert.equal(tries429, 3);

    let triesFail = 0;
    global.customSupabaseFetch = async () => {
      triesFail++;
      return { ok: false, status: 503, headers: { get: () => null }, text: async () => '{"message":"down"}' };
    };
    const retryFail = await supabaseEduRequest('edu_quiz_attempts?limit=1', { maxRetries: 1 });
    assert.equal(retryFail.ok, false);
    assert.equal(retryFail.status, 503);
    assert.equal(triesFail, 2);

    global.customSupabaseFetch = async (_url, opts) =>
      new Promise((_, reject) => {
        opts.signal.addEventListener('abort', () => reject(new Error('AbortError')));
      });
    const timeoutRes = await supabaseEduRequest('edu_quiz_attempts?limit=1', { maxRetries: 0, timeoutMs: 25 });
    assert.equal(timeoutRes.ok, false);
    assert.equal(timeoutRes.status, 0);
    global.customSupabaseFetch = baseMock;
    console.log('  [PASS] 10. _supabase-edu.js retry/backoff (429/503), max retry fail, AbortController timeout');

    // 11. Integer coercion + SQLi/XSS/Unicode strings across all 3 question-feedback routes
    const nastyText = "O'Brien; DROP TABLE edu_quiz_attempts;-- <script>alert(1)</script> Tiếng Việt";
    for (const [portal, fn, baseBody] of fbCases) {
      const rEdge = createMockRes();
      await fn(
        {
          method: 'POST',
          headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
          body: { ...baseBody, displayNumber: '1.9', sectionNo: 'Infinity', feedbackText: nastyText },
        },
        rEdge
      );
      assert.equal(rEdge.statusCode, 200, `${portal} must accept float/Infinity safely`);
      const row = store.edu_question_feedbacks[store.edu_question_feedbacks.length - 1];
      assert.equal(row.display_number, 1, `${portal} must truncate float display_number`);
      assert.equal(row.section_no, 0, `${portal} must coerce Infinity section_no to 0`);
      assert.equal(row.feedback_text, nastyText);
    }
    console.log('  [PASS] 11. All 3 question-feedback routes coerce floats/Infinity & preserve raw SQLi/XSS strings');

    // 12. franchise-quiz-result.js fail-closed (502), zero progress wipe on GET error, & self-healing mirror retry
    global.franchiseQuizResultCache.clear();
    global.customSupabaseFetch = async (url, opts = {}) => {
      if (url.includes('franchise_exam_attempts') && (opts.method || 'GET').toUpperCase() === 'POST') {
        return { ok: false, status: 500, headers: { get: () => null }, text: async () => '{"message":"primary down"}' };
      }
      return baseMock(url, opts);
    };
    const rIso = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'nq_iso_attempt_20261229_01',
          learnerKey: 'ISOTEST99',
          learnerName: 'Isolation Test',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rIso
    );
    assert.equal(rIso.statusCode, 502, 'Primary DB failure must return 502');
    assert.equal(rIso.body.ok, false);
    assert.equal(rIso.body.dbSynced, false);
    assert.equal(rIso.body.primarySynced, false);

    // Zero wipe when getLearnerProgress fails with 500
    let wipePosts = 0;
    global.customSupabaseFetch = async (url, opts = {}) => {
      if (url.includes('franchise_learner_progress') && (opts.method || 'GET').toUpperCase() === 'GET') {
        return { ok: false, status: 500, headers: { get: () => null }, text: async () => '{"message":"read fail"}' };
      }
      if (url.includes('franchise_learner_progress') && (opts.method || 'GET').toUpperCase() === 'POST') {
        wipePosts++;
      }
      return baseMock(url, opts);
    };
    const rReadFail = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'nq_readfail_20261229_01',
          learnerKey: 'WIPEGUARD1',
          learnerName: 'Wipe Guard',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rReadFail
    );
    assert.equal(rReadFail.statusCode, 502);
    assert.equal(wipePosts, 0, 'Must NOT upsert progress when getLearnerProgress fails');

    // Mirror fails after primary succeeds -> 502 with primarySynced=true, eduSynced=false; retry heals mirror
    global.customSupabaseFetch = async (url, opts = {}) => {
      if (url.includes('edu_quiz_attempts') && (opts.method || 'GET').toUpperCase() === 'POST') {
        return { ok: false, status: 500, headers: { get: () => null }, text: async () => '{"message":"mirror down"}' };
      }
      return baseMock(url, opts);
    };
    const healId = 'nq_heal_attempt_20261229_01';
    const rHeal1 = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: healId,
          learnerKey: 'HEALTEST01',
          learnerName: 'Heal Test',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rHeal1
    );
    assert.equal(rHeal1.statusCode, 502);
    assert.equal(rHeal1.body.primarySynced, true);
    assert.equal(rHeal1.body.eduSynced, false);
    assert.equal(store.edu_quiz_attempts.has(healId), false);

    // Retry same attemptId after mirror recovers -> heals edu_quiz_attempts cleanly
    global.customSupabaseFetch = baseMock;
    const rHeal2 = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: healId,
          learnerKey: 'HEALTEST01',
          learnerName: 'Heal Test',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rHeal2
    );
    assert.equal(rHeal2.statusCode, 200);
    assert.equal(rHeal2.body.duplicate, true);
    assert.equal(rHeal2.body.dbSynced, true);
    assert.equal(rHeal2.body.eduSynced, true);
    assert.equal(store.edu_quiz_attempts.has(healId), true, 'Retry must backfill edu_quiz_attempts mirror');
    console.log('  [PASS] 12. franchise-quiz-result.js fail-closed 502, zero wipe on read error & self-healing mirror retry');

    // 13. kynangsale phone validation & 47/48 threshold boundary
    const makeKnsAnsCount = (rightCount) => {
      const a = {};
      knsQs.forEach((q, i) => { a[q.id] = i < rightCount ? q.correctAnswer : pickWrong(q); });
      return a;
    };
    const rKnsPhone = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'localhost:3000' },
        body: {
          attemptId: 'kns_phone_20261229_0001',
          learnerName: 'Sale Phone',
          phoneNumber: '0912345678',
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: makeKnsAnsCount(48),
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rKnsPhone
    );
    assert.equal(rKnsPhone.statusCode, 200);
    assert.equal(rKnsPhone.body.score, 48);
    assert.equal(rKnsPhone.body.passed, true);

    const rKns47 = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'localhost:3000' },
        body: {
          attemptId: 'kns_47_20261229_000001',
          learnerName: 'Sale 47',
          learnerEmail: 'sale47@banhmimahai.vn',
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: makeKnsAnsCount(47),
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rKns47
    );
    assert.equal(rKns47.statusCode, 200);
    assert.equal(rKns47.body.score, 47);
    assert.equal(rKns47.body.passed, false);

    const rKnsBadPhone = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'localhost:3000' },
        body: {
          attemptId: 'kns_badph_20261229_001',
          learnerName: 'Bad Phone',
          phoneNumber: '0112345678',
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: makeKnsAnsCount(48),
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rKnsBadPhone
    );
    assert.equal(rKnsBadPhone.statusCode, 400);
    console.log('  [PASS] 13. kynangsale-quiz-result.js: phone validation & 47/48 threshold boundary');

    // 14. Idempotency & answer sanitization on kynangsale & franchise (cache hit + DB hit after cache clear)
    global.kynangsaleQuizResultCache.clear();
    const knsIdemId = 'kns_idem_20261229_0001';
    const knsAnsDirty = makeKnsAnsCount(50);
    knsAnsDirty[knsQs[59].id] = 'z'; // invalid answer string must become null
    const rKnsIdem1 = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: knsIdemId,
          learnerName: 'Sale Idem',
          learnerEmail: 'idem@banhmimahai.vn',
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: knsAnsDirty,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rKnsIdem1
    );
    assert.equal(rKnsIdem1.statusCode, 200);
    assert.equal(rKnsIdem1.body.duplicate, false);
    assert.equal(rKnsIdem1.body.score, 50);
    assert.equal(store.edu_quiz_attempts.get(knsIdemId).answers[knsQs[59].id], null, 'Invalid answer string must be sanitized to null');

    // Replay with DIFFERENT answers (60/60) after clearing L1 cache -> MUST return original 50/60 with duplicate=true
    global.kynangsaleQuizResultCache.clear();
    const rKnsIdem2 = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: knsIdemId,
          learnerName: 'Sale Idem',
          learnerEmail: 'idem@banhmimahai.vn',
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: makeKnsAnsCount(60),
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rKnsIdem2
    );
    assert.equal(rKnsIdem2.statusCode, 200);
    assert.equal(rKnsIdem2.body.duplicate, true);
    assert.equal(rKnsIdem2.body.score, 50, 'DB replay must preserve original score');
    assert.equal(store.edu_quiz_attempts.get(knsIdemId).score, 50, 'DB row must NOT be overwritten');

    // kynangsale DB failure returns 502
    forceFail = true;
    global.kynangsaleQuizResultCache.clear();
    const rKns502 = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'kns_fail_20261229_0001',
          learnerName: 'Sale Fail',
          learnerEmail: 'fail@banhmimahai.vn',
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: makeKnsAnsCount(50),
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rKns502
    );
    assert.equal(rKns502.statusCode, 502);
    assert.equal(rKns502.body.ok, false);
    assert.equal(rKns502.body.dbSynced, false);
    forceFail = false;

    // Franchise replay with DIFFERENT answers must NOT overwrite DB row or reset remediationMasteredIds
    const nqIdemId = 'nq_idem_20261229_00001';
    const nqKey = 'IDEMNQ01';
    const nqAns24 = {};
    nqQs.forEach((q, i) => { nqAns24[q.id] = i < 24 ? q.correctAnswer : pickWrong(q); });
    const nqAns30 = {};
    nqQs.forEach((q) => { nqAns30[q.id] = q.correctAnswer; });
    global.franchiseQuizResultCache.clear();
    const rNqId1 = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: nqIdemId,
          learnerKey: nqKey,
          learnerName: 'Idem NQ',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns24,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rNqId1
    );
    assert.equal(rNqId1.statusCode, 200);
    assert.equal(rNqId1.body.score, 24);
    assert.equal(rNqId1.body.duplicate, false);

    // Simulate learner fixing 2 remediation questions
    const progRow = store.franchise_learner_progress.get(nqKey);
    progRow.active_exam_state.remediationMasteredIds = [nqQs[24].id, nqQs[25].id];
    global.franchiseQuizResultCache.clear();
    const rNqId2 = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: nqIdemId,
          learnerKey: nqKey,
          learnerName: 'Idem NQ',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns30,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rNqId2
    );
    assert.equal(rNqId2.statusCode, 200);
    assert.equal(rNqId2.body.duplicate, true);
    assert.equal(rNqId2.body.score, 24, 'Replay must NOT overwrite original score');
    assert.equal(store.franchise_learner_progress.get(nqKey).active_exam_state.remediationMasteredIds.length, 2, 'Replay must NOT reset remediationMasteredIds');
    console.log('  [PASS] 14. Idempotency (kynangsale & franchise), 502 fail-closed, invalid answer -> null');

    // 15. franchise-progress.js fail-closed reads/writes + _supabase-franchise.js transient 503 retry
    const certKey = 'CERTGUARD1';
    store.franchise_learner_progress.set(certKey, {
      learner_key: certKey,
      phase: 'certified',
      study_mastered_ids: nqQuestions.map((q) => q.id),
      study_chunk_index: 13,
      certified_at: new Date().toISOString(),
      certificate_code: nqIdemId,
    });
    let progPosts = 0;
    global.customSupabaseFetch = async (url, opts = {}) => {
      const method = (opts.method || 'GET').toUpperCase();
      if (url.includes('franchise_learner_progress') && method === 'GET') {
        return { ok: false, status: 500, headers: { get: () => null }, text: async () => '{"message":"db read err"}' };
      }
      if (url.includes('franchise_learner_progress') && method === 'POST') progPosts++;
      return baseMock(url, opts);
    };
    const rSyncStudyFail = createMockRes();
    await franchiseProgressHandler(
      { method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: { action: 'sync_study', learnerKey: certKey, studyMasteredIds: ['theory-1'] } },
      rSyncStudyFail
    );
    assert.equal(rSyncStudyFail.statusCode, 502);

    const rSyncExamFail = createMockRes();
    await franchiseProgressHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: { action: 'sync_exam_state', learnerKey: certKey, activeExamState: { phase: 'exam', attemptId: 'x'.repeat(20), questionIds: nqQs.map((q) => q.id), answers: {} } },
      },
      rSyncExamFail
    );
    assert.equal(rSyncExamFail.statusCode, 502);
    assert.equal(progPosts, 0, 'Must NOT overwrite certified learner when getLearnerProgress fails');
    assert.equal(store.franchise_learner_progress.get(certKey).phase, 'certified');

    // complete_remediation: getExamAttempt 500 -> 502 (not 400)
    global.customSupabaseFetch = async (url, opts = {}) => {
      if (url.includes('franchise_exam_attempts') && (opts.method || 'GET').toUpperCase() === 'GET') {
        return { ok: false, status: 500, headers: { get: () => null }, text: async () => '{"message":"att read err"}' };
      }
      return baseMock(url, opts);
    };
    const rRemReadFail = createMockRes();
    await franchiseProgressHandler(
      { method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: { action: 'complete_remediation', learnerKey: nqKey, attemptId: nqIdemId, remediationAnswers: {} } },
      rRemReadFail
    );
    assert.equal(rRemReadFail.statusCode, 502, 'getExamAttempt 500 must return 502, not 400');

    // complete_remediation: markRemediationCertified PATCH fail -> 502 certified=false
    const goodFix = {};
    nqQs.slice(24).forEach((q) => { goodFix[q.id] = q.correctAnswer; });
    global.customSupabaseFetch = async (url, opts = {}) => {
      if ((opts.method || 'GET').toUpperCase() === 'PATCH') {
        return { ok: false, status: 500, headers: { get: () => null }, text: async () => '{"message":"patch fail"}' };
      }
      return baseMock(url, opts);
    };
    const rRemPatchFail = createMockRes();
    await franchiseProgressHandler(
      { method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: { action: 'complete_remediation', learnerKey: nqKey, attemptId: nqIdemId, remediationAnswers: goodFix } },
      rRemPatchFail
    );
    assert.equal(rRemPatchFail.statusCode, 502);
    assert.equal(rRemPatchFail.body.ok, false);
    assert.equal(rRemPatchFail.body.certified, false);

    // _supabase-franchise.js inherits 503 retry backoff on markRemediationCertified
    let patchTries = 0;
    global.customSupabaseFetch = async (url, opts = {}) => {
      if (url.includes('franchise_exam_attempts') && (opts.method || 'GET').toUpperCase() === 'PATCH') {
        patchTries++;
        if (patchTries === 1) {
          return { ok: false, status: 503, headers: { get: () => null }, text: async () => '{"message":"transient"}' };
        }
      }
      return baseMock(url, opts);
    };
    const retryCert = await markRemediationCertified(nqIdemId, nqKey, new Date().toISOString());
    assert.equal(retryCert.ok, true);
    assert.equal(patchTries, 2, 'markRemediationCertified must retry transient 503');
    global.customSupabaseFetch = baseMock;
    console.log('  [PASS] 15. franchise-progress.js fail-closed reads/writes & transient 503 retry');

    // 16. Round 6 P0/P1 hardening: cross-portal 409, FK-safe write order, phase invariants, zero-row PATCH, email cap, safeInt/page_url
    // 16a. Cross-portal attempt_id collision -> 409
    const rCrossKns = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'hn_attempt_20261229_0001', // belongs to hoinhap!
          learnerName: 'Cross Portal',
          learnerEmail: 'cross@banhmimahai.vn',
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: makeKnsAnsCount(50),
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rCrossKns
    );
    assert.equal(rCrossKns.statusCode, 409, 'Reusing hoinhap attemptId on kynangsale must return 409');

    const rCrossNq = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'hn_attempt_20261229_0001',
          learnerKey: 'CROSSNQ01',
          learnerName: 'Cross NQ',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rCrossNq
    );
    assert.equal(rCrossNq.statusCode, 409, 'Reusing hoinhap attemptId on franchise must return 409');

    // 16b. Anonymous vs identified replay conflict -> 409
    const rAnonVsId = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'nq_anon_attempt_20261229_01', // exists as anon
          learnerKey: 'TRYCLAIM1',
          learnerName: 'Try Claim',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rAnonVsId
    );
    assert.equal(rAnonVsId.statusCode, 409, 'Claiming existing anonymous attemptId with learnerKey must return 409');

    // 16c. Failed insertExamAttemptIfAbsent MUST NOT mutate existing certified learner progress
    const certProtectKey = 'CERTPROT01';
    const origCertAt = '2026-12-01T00:00:00.000Z';
    store.franchise_learner_progress.set(certProtectKey, {
      learner_key: certProtectKey,
      phase: 'certified',
      study_mastered_ids: nqQuestions.map((q) => q.id),
      study_chunk_index: 13,
      certified_at: origCertAt,
      certificate_code: 'ORIG_CERT_20261201',
      latest_attempt_id: 'ORIG_CERT_20261201',
      latest_score: 30,
    });
    global.customSupabaseFetch = async (url, opts = {}) => {
      if (url.includes('franchise_exam_attempts') && (opts.method || 'GET').toUpperCase() === 'POST') {
        return { ok: false, status: 500, headers: { get: () => null }, text: async () => '{"message":"att fail"}' };
      }
      return baseMock(url, opts);
    };
    const rProtFail = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'nq_prot_fail_20261229_1',
          learnerKey: certProtectKey,
          learnerName: 'Cert Prot',
          testQuestions: nqQs.map((q) => q.id),
          testAnswers: nqAns,
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rProtFail
    );
    assert.equal(rProtFail.statusCode, 502);
    assert.equal(store.franchise_learner_progress.get(certProtectKey).certificate_code, 'ORIG_CERT_20261201');
    assert.equal(store.franchise_learner_progress.get(certProtectKey).certified_at, origCertAt);
    global.customSupabaseFetch = baseMock;

    // 16d. sync_study never downgrades exam_ready -> study; sync_exam_state rejects unstudied & forged remediation
    const unstudiedKey = 'UNSTUD01';
    store.franchise_learner_progress.set(unstudiedKey, {
      learner_key: unstudiedKey,
      phase: 'study',
      study_mastered_ids: ['theory-1'],
      study_chunk_index: 0,
    });
    const rExamUnstudied = createMockRes();
    await franchiseProgressHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          action: 'sync_exam_state',
          learnerKey: unstudiedKey,
          activeExamState: { phase: 'exam', attemptId: 'unstud_exam_20261229_1', questionIds: nqQs.map((q) => q.id), answers: {} },
        },
      },
      rExamUnstudied
    );
    assert.equal(rExamUnstudied.statusCode, 403, 'Unstudied learner must not sync exam state');

    const readyKey = 'READYNO01';
    store.franchise_learner_progress.set(readyKey, {
      learner_key: readyKey,
      phase: 'exam_ready',
      study_mastered_ids: nqQuestions.slice(0, 5).map((q) => q.id),
      study_chunk_index: 1,
    });
    const rNoDown = createMockRes();
    await franchiseProgressHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: { action: 'sync_study', learnerKey: readyKey, studyMasteredIds: ['theory-1'] },
      },
      rNoDown
    );
    assert.equal(rNoDown.statusCode, 200);
    assert.equal(rNoDown.body.progress.phase, 'exam_ready', 'sync_study must never downgrade exam_ready to study');

    const rForgeRem = createMockRes();
    await franchiseProgressHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          action: 'sync_exam_state',
          learnerKey: readyKey,
          activeExamState: { phase: 'remediation', attemptId: 'forged_rem_20261229_01', questionIds: nqQs.map((q) => q.id), wrongIds: ['theory-1'], answers: {} },
        },
      },
      rForgeRem
    );
    assert.equal(rForgeRem.statusCode, 403, 'Client-forged remediation phase must be rejected');

    // 16e. markRemediationCertified returns ok:false when PATCH affects 0 rows
    global.customSupabaseFetch = async (url, opts = {}) => {
      if ((opts.method || 'GET').toUpperCase() === 'PATCH') {
        return { ok: true, status: 200, headers: { get: () => null }, text: async () => '[]' };
      }
      return baseMock(url, opts);
    };
    const rZeroPatch = await markRemediationCertified('nonexistent_attempt_2026', 'NOONE01', new Date().toISOString());
    assert.equal(rZeroPatch.ok, false, '0-row PATCH must return ok:false');
    global.customSupabaseFetch = baseMock;

    // 16f. kynangsale email length > 254 -> 400; feedback safeInt clamp (1e15 -> 100000) & untrusted page_url -> null
    const rLongEmail = createMockRes();
    await knsQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          attemptId: 'kns_longem_20261229_01',
          learnerName: 'Long Email',
          learnerEmail: `${'a'.repeat(250)}@b.vn`,
          testQuestions: knsQs.map((q) => q.id),
          testAnswers: makeKnsAnsCount(50),
          startedAt: new Date(nowMs - 60000).toISOString(),
          submittedAt: new Date(nowMs).toISOString(),
          durationSeconds: 60,
        },
      },
      rLongEmail
    );
    assert.equal(rLongEmail.statusCode, 400, 'learnerEmail > 254 chars must return 400');

    const rClampFb = createMockRes();
    await qfbHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: {
          learnerName: 'Clamp',
          stableId: 'HN-CLAMP',
          questionText: 'Q?',
          feedbackText: 'Test clamp',
          displayNumber: 1e15,
          pageUrl: 'https://evil.example/phish',
        },
      },
      rClampFb
    );
    assert.equal(rClampFb.statusCode, 200);
    const clampedRow = store.edu_question_feedbacks[store.edu_question_feedbacks.length - 1];
    assert.equal(clampedRow.display_number, 100000, 'displayNumber 1e15 must be clamped to 100000');
    assert.equal(clampedRow.page_url, null, 'Untrusted external page_url must be dropped to null');
    console.log('  [PASS] 16. Round 6: cross-portal 409, FK-safe write order, phase guards, 0-row PATCH, email cap, clamp/page_url');

    // 17. Round 7 surgical patch: impossible calendar date, boolean learnerKey, empty Host+xfh:localhost, remediation downgrade 409, delayed retry no overwrite, no raw DB error leak
    assert.equal(isValidIsoTimestamp('2026-02-31T00:00:00Z'), false, 'Impossible calendar date must fail validation');
    const rBadDate = createMockRes();
    await quizResultHandler(
      { method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: { ...hnBody, attemptId: 'hn_baddate_20261229_1', startedAt: '2026-02-31T00:00:00Z', submittedAt: '2026-02-31T00:01:00Z', durationSeconds: 60 } },
      rBadDate
    );
    assert.equal(rBadDate.statusCode, 400);

    assert.equal(normalizeLearnerKey(true), null);
    assert.equal(normalizeLearnerKey(false), null);
    const rBoolKey = createMockRes();
    await franchiseProgressHandler(
      { method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: { action: 'sync_study', learnerKey: true, studyMasteredIds: [] } },
      rBoolKey
    );
    assert.equal(rBoolKey.statusCode, 400);

    const rEmptyHostLocal = createMockRes();
    await franchiseProgressHandler(
      { method: 'POST', headers: { 'x-forwarded-host': 'localhost', origin: 'http://localhost:3000' }, body: {} },
      rEmptyHostLocal
    );
    assert.equal(rEmptyHostLocal.statusCode, 403, 'Empty Host + x-forwarded-host: localhost must return 403');

    // Stale sync_exam_state (phase=exam, same attemptId) during remediation -> 409
    const rRemDown = createMockRes();
    const remProgRow = store.franchise_learner_progress.get(nqKey);
    remProgRow.phase = 'remediation';
    remProgRow.active_exam_state = { phase: 'remediation', attemptId: nqIdemId, wrongIds: [nqQs[24].id] };
    await franchiseProgressHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: { action: 'sync_exam_state', learnerKey: nqKey, activeExamState: { phase: 'exam', attemptId: nqIdemId, questionIds: nqQs.map((q) => q.id), answers: {} } },
      },
      rRemDown
    );
    assert.equal(rRemDown.statusCode, 409, 'Stale exam sync during remediation must return 409');

    // Delayed retry of older attempt_1 must NOT overwrite newer latest_attempt_id = attempt_2
    const oldAttempt = 'nq_old_retry_20261229_1';
    const newAttempt = 'nq_new_curr_20261229_02';
    const retryKey = 'RETRYOLD01';
    store.franchise_learner_progress.set(retryKey, {
      learner_key: retryKey,
      phase: 'remediation',
      study_mastered_ids: nqQuestions.map((q) => q.id),
      latest_attempt_id: newAttempt,
      latest_score: 26,
      active_exam_state: { phase: 'remediation', attemptId: newAttempt, wrongIds: [nqQs[26].id] },
    });
    store.franchise_exam_attempts.set(oldAttempt, {
      attempt_id: oldAttempt,
      learner_key: retryKey,
      learner_name: 'Retry Old',
      store_address: '',
      question_ids: nqQs.map((q) => q.id),
      answers: nqAns24,
      wrong_ids: nqQs.slice(24).map((q) => q.id),
      score: 24,
      total: 30,
      threshold: 20,
      passed_floor: true,
      certified: false,
      started_at: new Date(nowMs - 120000).toISOString(),
      submitted_at: new Date(nowMs - 60000).toISOString(),
      duration_seconds: 60,
    });
    global.franchiseQuizResultCache.clear();
    const rOldRetry = createMockRes();
    await franchiseQuizResultHandler(
      {
        method: 'POST',
        headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' },
        body: { attemptId: oldAttempt, learnerKey: retryKey, learnerName: 'Retry Old', testQuestions: nqQs.map((q) => q.id), testAnswers: nqAns24, startedAt: new Date(nowMs - 120000).toISOString(), submittedAt: new Date(nowMs - 60000).toISOString(), durationSeconds: 60 },
      },
      rOldRetry
    );
    assert.equal(rOldRetry.statusCode, 200);
    assert.equal(store.franchise_learner_progress.get(retryKey).latest_attempt_id, newAttempt, 'Delayed retry must NOT overwrite newer attempt');

    // No raw PostgREST error leaked on 502
    forceFail = true;
    global.quizResultCache.clear();
    global.kynangsaleQuizResultCache.clear();
    const rLeakHn = createMockRes();
    await quizResultHandler({ method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: { ...hnBody, attemptId: 'hn_noleak_20261229_01' } }, rLeakHn);
    assert.equal(rLeakHn.statusCode, 502);
    assert.equal(rLeakHn.body.error.includes('Mock DB error'), false, 'quiz-result must NOT echo raw DB error');
    const rLeakKns = createMockRes();
    await knsQuizResultHandler({ method: 'POST', headers: { host: 'daotao.banhmimahai.vn', origin: 'https://daotao.banhmimahai.vn' }, body: { attemptId: 'kns_noleak_20261229_1', learnerName: 'X', learnerEmail: 'x@b.vn', testQuestions: knsQs.map((q) => q.id), testAnswers: makeKnsAnsCount(50), startedAt: new Date(nowMs - 60000).toISOString(), submittedAt: new Date(nowMs).toISOString(), durationSeconds: 60 } }, rLeakKns);
    assert.equal(rLeakKns.statusCode, 502);
    assert.equal(rLeakKns.body.error.includes('Mock DB error'), false, 'kynangsale-quiz-result must NOT echo raw DB error');
    forceFail = false;
    console.log('  [PASS] 17. Round 7: impossible ISO date, bool key, empty Host, remediation 409, delayed retry safe, no DB error leak');

    console.log('\nALL 17 SUPABASE EDU API & ADVERSARIAL TEST SUITES PASSED 100% (0% Notion dependency).');
  } finally {
    if (savedUrl !== undefined) process.env.SUPABASE_URL = savedUrl;
    else delete process.env.SUPABASE_URL;
    if (savedKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = savedKey;
    else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    global.customSupabaseFetch = savedFetch;
  }
}

runTests().catch((err) => {
  console.error('TEST FAIL:', err);
  process.exit(1);
});
