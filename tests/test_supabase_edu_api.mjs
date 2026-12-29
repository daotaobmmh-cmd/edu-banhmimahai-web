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
const qfbHandler = require(path.join(ROOT, 'api', 'question-feedback.js'));
const franchiseQfbHandler = require(path.join(ROOT, 'api', 'franchise-question-feedback.js'));
const knsQfbHandler = require(path.join(ROOT, 'api', 'kynangsale-question-feedback.js'));
const promptFbHandler = require(path.join(ROOT, 'api', 'prompt', 'feedback.js'));
const { buildSupabaseHeaders } = require(path.join(ROOT, 'api', '_supabase-edu.js'));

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
        store.franchise_learner_progress.set(body.learner_key, { ...body });
        return { ok: true, status: 201, headers: { get: () => null }, text: async () => JSON.stringify([body]) };
      }
    }

    if (table === 'franchise_exam_attempts' && method === 'POST') {
      store.franchise_exam_attempts.set(body.attempt_id, { ...body });
      return { ok: true, status: 201, headers: { get: () => null }, text: async () => JSON.stringify([body]) };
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

    // 1. Unset Supabase -> 503 on required endpoints
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    for (const [name, fn, headers] of [
      ['quiz-result', quizResultHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['question-feedback', qfbHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['franchise-question-feedback', franchiseQfbHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['kynangsale-question-feedback', knsQfbHandler, { host: 'localhost:3000', origin: 'http://localhost:3000' }],
      ['prompt/feedback', promptFbHandler, { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' }],
    ]) {
      const res = createMockRes();
      await fn({ method: 'POST', headers, body: {} }, res);
      assert.equal(res.statusCode, 503, `${name} must return 503 when Supabase unset`);
    }
    console.log('  [PASS] 1. All 5 required write routes return 503 when Supabase env unset');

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

    console.log('\nALL SUPABASE EDU API TESTS PASSED 100% (0% Notion dependency).');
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
