import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.cwd());

const questions = require(path.join(ROOT, 'nhuongquyen', 'questions.js'));
const { app } = require(path.join(ROOT, 'nhuongquyen', 'app.js'));
const progressHandler = require(path.join(ROOT, 'api', 'franchise-progress.js'));
const quizResultHandler = require(path.join(ROOT, 'api', 'franchise-quiz-result.js'));

function createMockStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

function createAppInstance(customQuestions = questions, fetchImpl = null) {
  const origWindow = global.window;
  const origDoc = global.document;
  const origLS = global.localStorage;
  const origFetch = global.fetch;

  const ls = createMockStorage();
  global.localStorage = ls;
  global.window = {
    HOINHAP_QUESTIONS: customQuestions,
    location: { search: '', href: 'https://daotao.banhmimahai.vn/nhuongquyen/' },
    scrollTo: () => {},
  };
  global.document = {
    documentElement: { classList: { add: () => {} } },
    getElementById: () => null,
    fonts: { ready: Promise.resolve() },
  };
  if (fetchImpl) global.fetch = fetchImpl;

  const instance = app();
  instance.$nextTick = (fn) => fn();
  instance.$watch = () => {};
  instance.init();

  return {
    instance,
    ls,
    restore() {
      global.window = origWindow;
      global.document = origDoc;
      global.localStorage = origLS;
      global.fetch = origFetch;
    },
  };
}

function createMockRes() {
  const res = {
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
  return res;
}

function pickWrongKey(q) {
  return ['a', 'b', 'c', 'd'].find((k) => k !== q.correctAnswer);
}

async function runTests() {
  // ===== 1. Chunking on 130 real questions =====
  {
    const ctx = createAppInstance(questions);
    try {
      const { instance } = ctx;
      assert.equal(instance.allQuestions.length, 130);
      assert.equal(instance.chunks.length, 13, 'Expected 13 chunks of 10 questions for 130 real questions');
      assert.deepEqual(
        instance.chunks.map((c) => c.questionIds.length),
        [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]
      );
      console.log('  [PASS] 1. Real 130-question chunking = 13 micro-chunks of 10');
    } finally {
      ctx.restore();
    }
  }

  // ===== 2. Dynamic scaling with hypothetical Section 9 policy-* questions =====
  {
    const fakePolicies = Array.from({ length: 20 }, (_, i) => ({
      id: `policy-${i + 1}`,
      stableId: `policy-${i + 1}`,
      sectionNo: 9,
      sectionName: 'Chính sách & Quy định Hợp tác – Vận hành',
      question: `Câu chính sách ${i + 1}?`,
      options: [
        { key: 'a', text: 'A' },
        { key: 'b', text: 'B' },
        { key: 'c', text: 'C' },
        { key: 'd', text: 'D' },
      ],
      correctAnswer: 'a',
      explanation: 'Giải thích hợp lệ cho câu hỏi chính sách mẫu.',
    }));
    const ctx = createAppInstance([...questions, ...fakePolicies]);
    try {
      const { instance } = ctx;
      assert.equal(instance.allQuestions.length, 150);
      assert.equal(instance.chunks.length, 15, 'Expected 15 chunks when 20 policy-* questions are added');
      const sampleTest = instance.pickTest();
      assert.equal(sampleTest.length, 30);
      const pinnedPolicies = sampleTest.filter((q) => String(q.id).startsWith('policy-')).length;
      assert.equal(pinnedPolicies, 8, 'Expected 8 pinned Section 9 questions when policy-* exists');
      console.log('  [PASS] 2. Section 9 scaling (150 Qs -> 15 chunks, 8 pinned in exam)');
    } finally {
      ctx.restore();
    }
  }

  // ===== 3. Study mastery lock & wrong-answer re-queue =====
  {
    const ctx = createAppInstance(questions, async () => ({
      ok: true,
      json: async () => ({ ok: true, dbConfigured: false, found: false, progress: null }),
    }));
    try {
      const { instance } = ctx;
      instance.gateCodeInput = '0901 234 567';
      await instance.submitGateCode();
      assert.equal(instance.learnerKey, '0901234567');
      assert.equal(instance.gateStep, 'profile');

      instance.learnerName = 'Nguyễn Văn A';
      instance.submitGateProfile();
      assert.equal(instance.currentView, 'study');
      assert.equal(instance.studyQueue.length, 10);

      // Cannot start test prematurely
      instance.startTest();
      assert.equal(instance.currentView, 'study');
      assert.ok(instance.studyNotice.includes('130'));

      // Answer Q1 WRONG -> NOT mastered, pushed to end of chunk
      const firstId = instance.currentStudyShuffled.id;
      const wrongKey = pickWrongKey(instance.currentStudyShuffled);
      instance.selectStudyAnswer(wrongKey);
      assert.equal(instance.studyLastAnswerCorrect, false);
      assert.ok(!instance.studyMasteredIds.includes(firstId));
      assert.ok(instance.studyRetryQueue.includes(firstId));
      assert.ok(instance.studyNextCooldownMs > 0);
      // Clear cooldown to simulate waiting 1.5s
      instance.clearStudyCooldown();
      instance.nextStudyQuestion();
      assert.equal(instance.studyQueue[instance.studyQueue.length - 1], firstId);
      assert.equal(instance.studyQueue.length, 10);

      // Answer all remaining in chunk correctly (including retried Q1)
      let safety = 0;
      while (!instance.studyChunkComplete && safety < 20) {
        safety++;
        const q = instance.currentStudyShuffled;
        instance.selectStudyAnswer(q.correctAnswer);
        instance.clearStudyCooldown();
        instance.nextStudyQuestion();
      }
      assert.equal(instance.studyChunkComplete, true);
      assert.equal(instance.studyMasteredIds.length, 10);
      assert.equal(instance.studyRetryQueue.length, 0);

      // Complete all 13 chunks to unlock exam_ready (verify locked at 129/130 first)
      instance.studyMasteredIds = questions.slice(0, 129).map((q) => q.id);
      assert.equal(instance.isStudyComplete, false);
      instance.startTest();
      assert.equal(instance.currentView, 'study');

      instance.studyMasteredIds = questions.map((q) => q.id);
      assert.equal(instance.isStudyComplete, true);
      instance.advanceToNextStudyChunk();
      assert.equal(instance.currentView, 'exam_ready');

      instance.clearTimers();
      console.log('  [PASS] 3. Study lock (0/130, 129/130 blocked), wrong re-queue, 130/130 unlocks exam');
    } finally {
      ctx.restore();
    }
  }

  // ===== 4. Exam tiers: <20 fails, 20..29 -> remediation -> certify, 30/30 -> instant certify =====
  {
    const ctx = createAppInstance(questions, async (url, opts) => {
      const body = opts && opts.body ? JSON.parse(opts.body) : {};
      if (url.includes('/api/franchise-quiz-result/')) {
        const score = body.testQuestions.filter((id) => {
          const q = questions.find((x) => x.id === id);
          return q && body.testAnswers[id] === q.correctAnswer;
        }).length;
        const wrongIds = body.testQuestions.filter((id) => {
          const q = questions.find((x) => x.id === id);
          return !q || body.testAnswers[id] !== q.correctAnswer;
        });
        return {
          ok: true,
          json: async () => ({
            ok: true,
            score,
            wrongIds,
            passedFloor: score >= 20,
            certified: score === 30,
            certifiedAt: score === 30 ? new Date().toISOString() : null,
          }),
        };
      }
      if (url.includes('/api/franchise-progress/') && body.action === 'complete_remediation') {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            certified: true,
            certifiedAt: new Date().toISOString(),
            certificateCode: body.attemptId,
          }),
        };
      }
      return { ok: true, json: async () => ({ ok: true, dbConfigured: false }) };
    });
    try {
      const { instance } = ctx;
      instance.learnerKey = '260123';
      instance.learnerName = 'Trần Thị B';
      instance.studyMasteredIds = questions.map((q) => q.id);

      // Case A: 19/30 -> fail, no remediation, not certified
      instance.startTest();
      instance.testQuestions.forEach((q, idx) => {
        instance.testAnswers[q.id] = idx < 19 ? q.correctAnswer : pickWrongKey(q);
      });
      await instance.submitTest(false);
      assert.equal(instance.resultScore, 19);
      assert.equal(instance.isCertified, false);
      assert.equal(instance.currentView, 'result');

      // Case B: 25/30 -> enters remediation with 5 wrong IDs, wrong re-queues, fixing all certifies
      instance.startTest();
      instance.testQuestions.forEach((q, idx) => {
        instance.testAnswers[q.id] = idx < 25 ? q.correctAnswer : pickWrongKey(q);
      });
      await instance.submitTest(false);
      assert.equal(instance.resultScore, 25);
      assert.equal(instance.isCertified, false);
      assert.equal(instance.currentView, 'remediation');
      assert.equal(instance.showRemediationIntro, true, '20..29/30 must show Locked Certificate Bridge first');
      assert.equal(instance.remediationWrongIds.length, 5);

      instance.startRemediationQuestions();
      assert.equal(instance.showRemediationIntro, false, 'Clicking CTA must dismiss bridge into remediation questions');

      // Fail first remediation question once
      const remFirstId = instance.currentRemediationShuffled.id;
      instance.selectRemediationAnswer(pickWrongKey(instance.currentRemediationShuffled));
      instance.clearRemediationCooldown();
      await instance.nextRemediationQuestion();
      assert.equal(instance.remediationQueueIds.length, 5);
      assert.equal(instance.remediationQueueIds[4], remFirstId);

      // Fix all 5 correctly
      let remSafety = 0;
      while (instance.currentView === 'remediation' && remSafety < 10) {
        remSafety++;
        instance.selectRemediationAnswer(instance.currentRemediationShuffled.correctAnswer);
        instance.clearRemediationCooldown();
        await instance.nextRemediationQuestion();
      }
      assert.equal(instance.isCertified, true);
      assert.equal(instance.currentView, 'result');

      // Case C: 30/30 -> instant certification
      instance.startTest();
      instance.testQuestions.forEach((q) => {
        instance.testAnswers[q.id] = q.correctAnswer;
      });
      await instance.submitTest(false);
      assert.equal(instance.resultScore, 30);
      assert.equal(instance.isCertified, true);
      assert.equal(instance.currentView, 'result');

      instance.clearTimers();
      console.log('  [PASS] 4. Exam tiers: 19/30 retake, 25/30 remediation->certify, 30/30 instant certify');
    } finally {
      ctx.restore();
    }
  }

  // ===== 5. API handlers with Supabase unset (fail-closed 503) =====
  {
    const prevUrl = process.env.SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
      const resGet = createMockRes();
      await progressHandler(
        { method: 'GET', headers: { host: 'localhost:3000' }, query: { code: '0909 111 222' } },
        resGet
      );
      assert.equal(resGet.statusCode, 503);
      assert.equal(resGet.body.ok, false);
      assert.equal(resGet.body.dbConfigured, false);

      const resPost = createMockRes();
      await progressHandler(
        { method: 'POST', headers: { host: 'localhost:3000' }, body: { action: 'complete_remediation', learnerKey: '260999', attemptId: 'x'.repeat(20), wrongIds: ['theory-1'], remediationAnswers: {} } },
        resPost
      );
      assert.equal(resPost.statusCode, 503);
      assert.equal(resPost.body.ok, false);

      const resQuiz = createMockRes();
      await quizResultHandler(
        { method: 'POST', headers: { host: 'localhost:3000' }, body: {} },
        resQuiz
      );
      assert.equal(resQuiz.statusCode, 503);
      assert.equal(resQuiz.body.ok, false);

      console.log('  [PASS] 5. API fail-closed 503 when Supabase env unset (GET/POST progress + quiz-result)');
    } finally {
      if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
      if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    }
  }

  // ===== 6. API handlers full round-trip with mocked Supabase REST =====
  {
    const prevUrl = process.env.SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevSupaFetch = global.customSupabaseFetch;

    process.env.SUPABASE_URL = 'https://mock-proj.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock_service_role_key_not_real';

    const dbProgress = new Map();
    const dbAttempts = new Map();
    const dbEduAttempts = new Map();

    global.customSupabaseFetch = async (url, opts = {}) => {
      const method = (opts.method || 'GET').toUpperCase();
      const parsed = new URL(url);
      const table = parsed.pathname.split('/').pop();
      const body = opts.body ? JSON.parse(opts.body) : null;

      if (table === 'franchise_learner_progress') {
        if (method === 'GET') {
          const k = (parsed.searchParams.get('learner_key') || '').replace(/^eq\./, '');
          const row = dbProgress.get(k);
          return { ok: true, status: 200, text: async () => JSON.stringify(row ? [row] : []) };
        }
        if (method === 'POST') {
          const prev = dbProgress.get(body.learner_key) || {};
          const merged = { ...prev, ...body, updated_at: new Date().toISOString() };
          dbProgress.set(body.learner_key, merged);
          return { ok: true, status: 201, text: async () => JSON.stringify([merged]) };
        }
        if (method === 'PATCH') {
          const k = (parsed.searchParams.get('learner_key') || '').replace(/^eq\./, '');
          const prev = dbProgress.get(k) || { learner_key: k };
          const merged = { ...prev, ...body, updated_at: new Date().toISOString() };
          dbProgress.set(k, merged);
          return { ok: true, status: 200, text: async () => JSON.stringify([merged]) };
        }
      }

      if (table === 'franchise_exam_attempts') {
        if (method === 'GET') {
          const id = (parsed.searchParams.get('attempt_id') || '').replace(/^eq\./, '');
          const row = dbAttempts.get(id);
          return { ok: true, status: 200, text: async () => JSON.stringify(row ? [row] : []) };
        }
        if (method === 'POST') {
          dbAttempts.set(body.attempt_id, { ...body });
          return { ok: true, status: 201, text: async () => JSON.stringify([body]) };
        }
        if (method === 'PATCH') {
          const id = (parsed.searchParams.get('attempt_id') || '').replace(/^eq\./, '');
          const prev = dbAttempts.get(id) || {};
          const merged = { ...prev, ...body };
          dbAttempts.set(id, merged);
          return { ok: true, status: 200, text: async () => JSON.stringify([merged]) };
        }
      }

      if (table === 'edu_quiz_attempts') {
        if (method === 'GET') {
          const id = (parsed.searchParams.get('attempt_id') || '').replace(/^eq\./, '');
          const row = dbEduAttempts.get(id);
          return { ok: true, status: 200, text: async () => JSON.stringify(row ? [row] : []) };
        }
        if (method === 'POST') {
          dbEduAttempts.set(body.attempt_id, { ...body });
          return { ok: true, status: 201, text: async () => JSON.stringify([body]) };
        }
      }

      return { ok: false, status: 404, text: async () => '{}' };
    };

    try {
      const learnerKey = '260999';
      // 6a. sync_study union merge + cannot unlock exam_ready with only 5 Qs
      const r1 = createMockRes();
      await progressHandler(
        {
          method: 'POST',
          headers: { host: 'localhost:3000' },
          body: {
            action: 'sync_study',
            learnerKey,
            learnerName: 'Lê Văn C',
            studyMasteredIds: ['theory-1', 'theory-2', 'theory-3'],
          },
        },
        r1
      );
      assert.equal(r1.body.progress.phase, 'study');
      assert.equal(r1.body.progress.studyMasteredIds.length, 3);

      const r2 = createMockRes();
      await progressHandler(
        {
          method: 'POST',
          headers: { host: 'localhost:3000' },
          body: {
            action: 'sync_study',
            learnerKey,
            studyMasteredIds: ['theory-3', 'theory-4', 'invalid-id'],
          },
        },
        r2
      );
      assert.equal(r2.body.progress.studyMasteredIds.length, 4, 'Union merge should keep theory-1..4 and drop invalid-id');
      assert.equal(r2.body.progress.phase, 'study');

      // 6b. Full 130 mastered -> server upgrades phase to exam_ready
      const rAll = createMockRes();
      await progressHandler(
        {
          method: 'POST',
          headers: { host: 'localhost:3000' },
          body: {
            action: 'sync_study',
            learnerKey,
            studyMasteredIds: questions.map((q) => q.id),
          },
        },
        rAll
      );
      assert.equal(rAll.body.progress.phase, 'exam_ready');

      // 6c. Submit exam 27/30 -> server sets phase=remediation, stores attempt
      const attemptId = 'attempt_mock_20261227_0001';
      const examQs = questions.slice(0, 30);
      const answers = {};
      examQs.forEach((q, i) => {
        answers[q.id] = i < 27 ? q.correctAnswer : pickWrongKey(q);
      });
      const rExam = createMockRes();
      await quizResultHandler(
        {
          method: 'POST',
          headers: { host: 'localhost:3000' },
          body: {
            attemptId,
            learnerKey,
            learnerName: 'Lê Văn C',
            storeAddress: '',
            testQuestions: examQs.map((q) => q.id),
            testAnswers: answers,
            startedAt: new Date(Date.now() - 60000).toISOString(),
            submittedAt: new Date().toISOString(),
            durationSeconds: 60,
          },
        },
        rExam
      );
      assert.equal(rExam.statusCode, 200);
      assert.equal(rExam.body.score, 27);
      assert.equal(rExam.body.passedFloor, true);
      assert.equal(rExam.body.certified, false);
      assert.equal(rExam.body.wrongIds.length, 3);
      assert.equal(rExam.body.dbSynced, true);
      assert.equal(dbProgress.get(learnerKey).phase, 'remediation');
      assert.equal(dbEduAttempts.get(attemptId).portal, 'nhuongquyen');
      assert.equal(dbEduAttempts.get(attemptId).score, 27);

      // 6d. Forge wrong answer in complete_remediation -> rejected
      const rForge = createMockRes();
      const badFix = {};
      rExam.body.wrongIds.forEach((id) => {
        const q = questions.find((x) => x.id === id);
        badFix[id] = pickWrongKey(q);
      });
      await progressHandler(
        {
          method: 'POST',
          headers: { host: 'localhost:3000' },
          body: { action: 'complete_remediation', learnerKey, attemptId, remediationAnswers: badFix },
        },
        rForge
      );
      assert.equal(rForge.body.certified, false);
      assert.equal(rForge.body.remainingWrongIds.length, 3);

      // 6e. Fix all 3 correctly -> server certifies
      const rCert = createMockRes();
      const goodFix = {};
      rExam.body.wrongIds.forEach((id) => {
        const q = questions.find((x) => x.id === id);
        goodFix[id] = q.correctAnswer;
      });
      await progressHandler(
        {
          method: 'POST',
          headers: { host: 'localhost:3000' },
          body: { action: 'complete_remediation', learnerKey, attemptId, remediationAnswers: goodFix },
        },
        rCert
      );
      assert.equal(rCert.body.certified, true);
      assert.equal(rCert.body.synced, true);
      assert.equal(dbProgress.get(learnerKey).phase, 'certified');
      assert.equal(dbAttempts.get(attemptId).certified, true);

      // 6f. GET resume confirms certified state across devices
      const rResume = createMockRes();
      await progressHandler(
        { method: 'GET', headers: { host: 'localhost:3000' }, query: { code: '260999' } },
        rResume
      );
      assert.equal(rResume.body.found, true);
      assert.equal(rResume.body.progress.phase, 'certified');
      assert.equal(rResume.body.progress.certificateCode, attemptId);

      console.log('  [PASS] 6. Mocked Supabase round-trip (union merge, exam_ready gate, remediation anti-forge, certify)');

      // 6g. Header selection: opaque sb_secret_ omits Authorization; legacy 3-part JWT includes Bearer
      const capturedHeaders = [];
      global.customSupabaseFetch = async (url, opts = {}) => {
        capturedHeaders.push(opts.headers || {});
        return { ok: true, status: 200, text: async () => '[]' };
      };
      const { getLearnerProgress } = require(path.join(ROOT, 'api', '_supabase-franchise.js'));

      process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_mock_opaque_key';
      await getLearnerProgress('260999');
      assert.equal(capturedHeaders[0].apikey, 'sb_secret_mock_opaque_key');
      assert.equal('Authorization' in capturedHeaders[0], false, 'sb_secret_ must NOT send Authorization Bearer header');

      process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJ.eyJ.sig';
      await getLearnerProgress('260999');
      assert.equal(capturedHeaders[1].apikey, 'eyJ.eyJ.sig');
      assert.equal(capturedHeaders[1].Authorization, 'Bearer eyJ.eyJ.sig', 'legacy JWT must send Authorization Bearer header');
      console.log('  [PASS] 7. Supabase auth header: sb_secret uses apikey only; legacy JWT uses Bearer');
    } finally {
      if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
      else delete process.env.SUPABASE_URL;
      if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
      else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      global.customSupabaseFetch = prevSupaFetch;
    }
  }

  // ===== 8. Semantic-safe shuffling, auto-resume on reload & chunkWrongIds stats =====
  {
    const ctx = createAppInstance(questions, async () => ({
      ok: true,
      json: async () => ({ ok: true, dbConfigured: false, found: false, progress: null }),
    }));
    try {
      const { instance, ls } = ctx;

      // 8a. "Tất cả các ... trên" at A/B/C MUST become "còn lại" (100 trials each)
      for (const id of ['theory-1', 'theory-2', 'theory-6', 'theory-8']) {
        const rawQ = questions.find((x) => x.id === id);
        for (let t = 0; t < 100; t++) {
          instance.studyQueue = [id];
          instance.loadCurrentStudyQuestion();
          const shuffled = instance.currentStudyShuffled;
          const allOpt = shuffled.options.find((o) => /^(?:tất\s+cả|cả\s+(?:ba|3))(?=\s|$)/i.test(o.text.trim()));
          assert.ok(allOpt, `Missing all-above option in ${id}`);
          const pos = ['a', 'b', 'c', 'd'].indexOf(allOpt.displayKey);
          if (pos < 3) {
            assert.ok(!/(^|\s)trên(?=\s|$|[.,!?])/i.test(allOpt.text), `${id} left "trên" at ${allOpt.displayKey}: "${allOpt.text}"`);
            assert.ok(/còn\s+lại/i.test(allOpt.text), `${id} missing "còn lại" at ${allOpt.displayKey}: "${allOpt.text}"`);
          }
        }
      }

      // 8b. Combined-two option ("Cả a) và b) đều đúng" on theory-3) MUST stay strictly below both referenced options
      const t3 = questions.find((x) => x.id === 'theory-3');
      for (let t = 0; t < 100; t++) {
        instance.studyQueue = ['theory-3'];
        instance.loadCurrentStudyQuestion();
        const shuffled = instance.currentStudyShuffled;
        const combOpt = shuffled.options.find((o) => o.key === 'd'); // original key d
        const combPos = ['a', 'b', 'c', 'd'].indexOf(combOpt.displayKey);
        const refAPos = ['a', 'b', 'c', 'd'].indexOf(shuffled.options.find((o) => o.key === 'a').displayKey);
        const refBPos = ['a', 'b', 'c', 'd'].indexOf(shuffled.options.find((o) => o.key === 'b').displayKey);
        assert.ok(
          combPos > Math.max(refAPos, refBPos),
          `theory-3 combined option placed at ${combOpt.displayKey} above ref positions ${refAPos}, ${refBPos}`
        );
        const m = combOpt.text.match(/([a-d])\)?\s*(?:và|&)\s*([a-d])/i);
        assert.ok(m, `theory-3 combined text broken: "${combOpt.text}"`);
        assert.equal(m[1], m[1].toUpperCase(), `theory-3 first ref letter must be uppercase: "${combOpt.text}"`);
        assert.equal(m[2], m[2].toUpperCase(), `theory-3 second ref letter must be uppercase: "${combOpt.text}"`);
        const expectedPair = [
          shuffled.options.find((o) => o.key === 'a').displayKey,
          shuffled.options.find((o) => o.key === 'b').displayKey,
        ].sort();
        assert.deepEqual([m[1].toLowerCase(), m[2].toLowerCase()].sort(), expectedPair);
      }

      // 8c. Positional explanation sanitization + physical "trên" preservation
      for (const id of ['theory-1', 'theory-7', 'theory-49']) {
        instance.studyQueue = [id];
        instance.loadCurrentStudyQuestion();
        const expl = instance.currentStudyShuffled.explanation || '';
        assert.ok(!/cả\s+3\s+[^.,!?;:]{2,28}?\s+trên(?=\s|$|[.,!?])/i.test(expl), `${id} left directional "trên" in explanation: "${expl}"`);
        assert.ok(/này(?=\s|$|[.,!?])/i.test(expl), `${id} should rewrite directional "trên" to "này": "${expl}"`);
      }
      for (const [id, keep] of [['theory-53', 'trên xe'], ['practice-4', 'trên phiếu']]) {
        instance.studyQueue = [id];
        instance.loadCurrentStudyQuestion();
        assert.ok((instance.currentStudyShuffled.explanation || '').includes(keep), `${id} must preserve physical "${keep}"`);
      }

      // 8d. chunkWrongIds tracking, non-stalling currentChunkDisplayNumber & auto-resume on init()
      instance.learnerKey = 'RESUME01';
      instance.learnerName = 'Đối Tác Reload';
      instance.studyMasteredIds = [];
      instance.studyRetryQueue = [];
      instance.initStudyQueueFromProgress();
      const firstId = instance.currentStudyShuffled.id;
      assert.equal(instance.currentChunkDisplayNumber, 1, 'Q1 must display Câu 1/10');
      instance.selectStudyAnswer(pickWrongKey(instance.currentStudyShuffled));
      assert.deepEqual(instance.chunkWrongIds, [firstId]);
      assert.equal(instance.chunkFirstTryCorrectCount, 9);
      instance.clearStudyCooldown();
      instance.nextStudyQuestion();
      assert.equal(instance.currentChunkDisplayNumber, 2, 'Q2 must display Câu 2/10 even after missing Q1');
      // Navigate back to Q1 retry check via direct queue simulation
      instance.studyQueue = [firstId];
      instance.loadCurrentStudyQuestion();
      assert.equal(instance.currentChunkDisplayNumber, 1, 'Retried Q1 must show Câu 1/10 matching bar segment #1');
      instance.saveLocalLearner();

      // Simulate reload using same localStorage
      const ctx2 = createAppInstance(questions, async () => ({
        ok: true,
        json: async () => ({ ok: true, dbConfigured: false, found: false, progress: null }),
      }));
      try {
        // Seed localStorage from ctx1 and re-init
        ctx2.ls.setItem('nhuongquyen:v2:lastKey', ls.getItem('nhuongquyen:v2:lastKey'));
        ctx2.ls.setItem('nhuongquyen:v2:learner:RESUME01', ls.getItem('nhuongquyen:v2:learner:RESUME01'));
        ctx2.instance.init();
        // Wait microtasks for submitGateCode(true)
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(ctx2.instance.currentView, 'study', 'Reload with saved session must auto-resume straight to study');
        assert.equal(ctx2.instance.learnerName, 'Đối Tác Reload');
        assert.ok(ctx2.instance.chunkWrongIds.includes(firstId), 'Reload must preserve chunkWrongIds across F5');
        assert.equal(ctx2.instance.chunkFirstTryCorrectCount, 9, 'Đúng ngay lần đầu must remain 9/10 after F5');

        // Advancing to Chunk 2 clears chunkWrongIds from Chunk 1
        ctx2.instance.studyMasteredIds = questions.slice(0, 10).map((q) => q.id);
        ctx2.instance.studyRetryQueue = [];
        ctx2.instance.advanceToNextStudyChunk();
        assert.deepEqual(ctx2.instance.chunkWrongIds, [], 'Chunk 2 must start with clean chunkWrongIds');

        ctx2.instance.switchAccount();
        assert.equal(ctx2.ls.getItem('nhuongquyen:v2:lastKey'), null, 'switchAccount must clear lastKey');
        assert.equal(ctx2.instance.currentView, 'gate');
        ctx2.instance.clearTimers();
      } finally {
        ctx2.restore();
      }

      instance.clearTimers();
      console.log('  [PASS] 8. Semantic-safe shuffle (400+100 trials), chunkWrongIds stats, auto-resume on reload');
    } finally {
      ctx.restore();
    }
  }

  // ===== 9. v4.2 formattedCertificateCode, nextChunkLabel & no Mã đối tác on certificate =====
  {
    const ctx = createAppInstance(questions);
    try {
      const { instance } = ctx;
      // formattedCertificateCode formats UUID deterministically
      instance.certifiedAt = '2026-12-28T02:00:00.000Z';
      instance.certificateCode = '590d5360-7f12-4a9b-8cde-1234567890ab';
      assert.equal(instance.formattedCertificateCode, 'MH-2026-590D5360');

      // Already-formatted code stays idempotent
      instance.certificateCode = 'MH-2026-ABCDEF12';
      assert.equal(instance.formattedCertificateCode, 'MH-2026-ABCDEF12');

      // Empty code falls back cleanly
      instance.certificateCode = '';
      instance.testAttemptId = '';
      assert.equal(instance.formattedCertificateCode, 'MH-2026-00000000');

      // nextChunkLabel appends "(phần tiếp theo)" when same sectionName
      instance.studyChunkIndex = 0; // Section 1 (10 Qs)
      assert.equal(instance.nextChunkPreview.sectionName, instance.currentChunk.sectionName);
      assert.ok(instance.nextChunkLabel.endsWith('(phần tiếp theo)'), `Expected "(phần tiếp theo)" in "${instance.nextChunkLabel}"`);

      // nextChunkLabel does NOT append when section changes
      instance.studyChunkIndex = 1; // Section 1 second half -> next is Section 2
      assert.notEqual(instance.nextChunkPreview.sectionName, instance.currentChunk.sectionName);
      assert.equal(instance.nextChunkLabel, instance.nextChunkPreview.sectionName);

      // Verify certificate HTML omits "Mã đối tác" and uses formattedCertificateCode
      const html = fs.readFileSync(path.join(ROOT, 'nhuongquyen', 'index.html'), 'utf8');
      const certBlockMatch = html.match(/id="certificate-print-area"[\s\S]*?<!-- Fail Summary Card/);
      assert.ok(certBlockMatch, 'Could not locate certificate HTML block');
      const certVisibleHtml = certBlockMatch[0].replace(/<!--[\s\S]*?-->/g, '');
      assert.ok(!certVisibleHtml.includes('Mã đối tác'), 'Certificate MUST NOT display Mã đối tác');
      assert.ok(certVisibleHtml.includes('formattedCertificateCode'), 'Certificate must render formattedCertificateCode');
      assert.ok(certVisibleHtml.includes('#FCF9F2'), 'Certificate must use archival ivory #FCF9F2');
      assert.ok(certVisibleHtml.includes('Bánh Mì Má Hải</strong>.'), 'Trailing period must sit outside orange bold');
      assert.ok(certVisibleHtml.includes('margin-top: 28px;'), 'Heading divider must have 28px top margin');
      assert.ok(certVisibleHtml.includes('margin: 40px 0 12px auto;'), 'Signature divider must be right-aligned with 40px 0 12px auto margin');
      assert.ok(!certVisibleHtml.includes('Ban Đào Tạo'), 'Certificate MUST NOT display Ban Đào Tạo');
      assert.ok(!certVisibleHtml.includes('Vận Hành'), 'Certificate MUST NOT display Vận Hành');
      assert.ok(certVisibleHtml.includes('Đơn vị cấp chứng nhận'), 'Certificate must label Đơn vị cấp chứng nhận');

      // clearActiveFocus() handles undefined activeElement and blurs BUTTON activeElement
      instance.clearActiveFocus();
      let blurred = false;
      global.document.activeElement = { tagName: 'BUTTON', blur: () => { blurred = true; } };
      instance.clearActiveFocus();
      assert.equal(blurred, true, 'clearActiveFocus must blur active BUTTON');
      delete global.document.activeElement;

      // v4.2.3 lookahead preload + x-if Lightbox assertions
      const appJsSrc = fs.readFileSync(path.join(ROOT, 'nhuongquyen', 'app.js'), 'utf8');
      assert.ok(!/this\.allQuestions\.forEach\([^}]*new Image\(\)/.test(appJsSrc), 'app.js must NOT eagerly preload all question images on init');
      assert.equal(typeof instance.preloadUpcomingImages, 'function', 'preloadUpcomingImages must be defined');
      assert.ok(html.includes('<template x-if="lightboxImage">'), 'Lightbox must use <template x-if="lightboxImage">');

      // v4.2.5 partner-friendly copy hygiene assertions
      const combinedUi = html + '\n' + appJsSrc;
      for (const banned of ['Tiến độ tự động lưu', 'điểm sàn', 'Không thể tải tệp', 'máy chủ', 'Tải chứng nhận (PNG)', 'Phím tắt:']) {
        assert.ok(!combinedUi.includes(banned), `Legacy technical wording must be removed: ${banned}`);
      }
      assert.ok(html.includes('Cảm ơn anh chị đã đồng hành cùng Bánh Mì Má&nbsp;Hải'), 'Gate must use warm welcome blessing copy with anh chị and non-breaking Má Hải');
      const htmlOutsideCert = html.replace(/id="certificate-print-area"[\s\S]*?<!-- Fail Summary Card/, '');
      assert.ok(!htmlOutsideCert.includes('Anh/Chị'), 'UI outside certificate must use natural anh chị phrasing');
      assert.ok(!appJsSrc.includes('Anh/Chị'), 'app.js messages must use natural anh chị phrasing');
      assert.ok(html.includes('Lưu ảnh chứng nhận'), 'Download button must say Lưu ảnh chứng nhận');

      // v4.2.6 unified Be Vietnam Pro typography hygiene
      const stylesCss = fs.readFileSync(path.join(ROOT, 'nhuongquyen', 'styles.css'), 'utf8');
      assert.ok(!stylesCss.includes("font-feature-settings: 'cv02'"), 'styles.css must drop Inter cv02..cv11 feature settings');
      assert.ok(!/<body[^>]*antialiased/.test(html), 'body must drop antialiased for crisp 1x Windows ClearType');
      assert.ok(!html.includes('tracking-[-0.02em]'), 'UI headings must drop negative tracking');

      // v4.2.9 live-clear @input + distinct roadmap titles
      assert.ok(!instance.roadmapChunks[0].sectionName.endsWith('(phần tiếp theo)'), 'Chunk 1 roadmap title must NOT append (phần tiếp theo)');
      assert.ok(instance.roadmapChunks[1].sectionName.endsWith('(phần tiếp theo)'), 'Chunk 2 roadmap title MUST append (phần tiếp theo)');
      const clearInputMatches = html.match(/@input="gateError = ''"/g) || [];
      assert.equal(clearInputMatches.length, 3, 'All 3 gate/profile inputs must clear gateError on @input');

      // v4.3 locked certificate bridge, confetti safety & QA review badges
      assert.equal(typeof instance.launchConfetti, 'function', 'launchConfetti must be defined');
      assert.equal(typeof instance.stopConfetti, 'function', 'stopConfetti must be defined');
      instance.launchConfetti('soft');
      instance.launchConfetti('celebrate');
      instance.stopConfetti();
      assert.ok(appJsSrc.includes('z-index:5;'), 'Confetti canvas must stay behind main cards at z-index:5');
      assert.equal(typeof instance.updateCertScale, 'function', 'updateCertScale must live on app()');
      assert.ok(appJsSrc.includes('ResizeObserver') && html.includes('overflow-x-clip px-2 py-2') && html.includes("transform: scale(' + certScale"), 'Certificate scale wrapper must use app()-level ResizeObserver and breathing padding to prevent border clipping');
      const prevGetById = global.document.getElementById;
      const prevIW = global.window.innerWidth;
      const prevIH = global.window.innerHeight;
      try {
        global.window.innerWidth = 1280;
        global.window.innerHeight = 800;
        global.document.getElementById = (id) => id === 'certificate-scale-wrapper' ? { parentElement: { clientWidth: 1000 } } : null;
        instance.updateCertScale();
        assert.ok(Math.abs(instance.certScale - ((800 - 210) / 800)) < 0.0001, `Expected 1280x800 above-fold certScale 0.7375, got ${instance.certScale}`);
        global.window.innerWidth = 1440;
        global.window.innerHeight = 1080;
        instance.updateCertScale();
        assert.ok(Math.abs(instance.certScale - (984 / 1131)) < 0.0001, `Expected 1440x1080 certScale ~0.8700, got ${instance.certScale}`);
        global.window.innerWidth = 390;
        global.window.innerHeight = 844;
        global.document.getElementById = (id) => id === 'certificate-scale-wrapper' ? { parentElement: { clientWidth: 358 } } : null;
        instance.updateCertScale();
        assert.ok(Math.abs(instance.certScale - (342 / 1131)) < 0.0001, `Expected mobile certScale ~0.302, got ${instance.certScale}`);
      } finally {
        global.document.getElementById = prevGetById;
        global.window.innerWidth = prevIW;
        global.window.innerHeight = prevIH;
      }
      assert.ok(html.includes('<template x-if="gateError">'), 'gateError must unmount via x-if to prevent leftover error icon text');
      assert.ok(html.includes('placeholder="Ví dụ: 0901234567 hoặc MH2601"'), 'Gate placeholder must show alphanumeric example');
      assert.ok(/<textarea\s+id="profile-address-input"/.test(html), 'Profile address input must be a textarea');
      assert.ok(!stylesCss.includes('scrollbar-gutter: stable'), 'styles.css must drop scrollbar-gutter: stable to prevent modal backdrop right gap');
      assert.ok(/showRoadmap = true"[\s\S]{0,120}min-h-\[44px\]/.test(html), 'Roadmap trigger button must enforce >= 44px touch height');
      const wrongReviewBlock = html.slice(html.indexOf('wrong-questions-section'), html.indexOf('<!-- Read-Only Roadmap Modal -->'));
      assert.ok(wrongReviewBlock.includes('Làm lại bài kiểm tra (30 câu)'), 'Fail review must include bottom retry button');
      const p25 = questions.find((q) => q.id === 'practice-25');
      assert.ok(p25 && p25.question.includes('khăn tăm') && p25.question.includes('ni lông'), 'practice-25 must use exact wording khăn tăm and ni lông');
      assert.ok(!p25.question.includes('khăn tấm') && !p25.question.includes('nilong'), 'practice-25 must not retain old typos');
      const t7 = questions.find((q) => q.id === 'theory-7');
      assert.ok(t7 && !t7.options[0].text.includes(',...'), 'theory-7 option a must not contain ",..."');
      assert.ok(html.includes('Chứng nhận đang khóa'), 'Locked Certificate Bridge must render');
      assert.ok(html.includes('Đáp án đúng'), 'Fail review must label Đáp án đúng');
      assert.ok(html.includes('Anh chị đã chọn'), 'Fail review must label Anh chị đã chọn');
      assert.ok(html.includes('xe bánh&nbsp;mì chả cá'), 'Certificate must keep bánh mì together with &nbsp;');

      console.log('  [PASS] 9. v4.3 certificate, preload, copy, typography, locked bridge, confetti & badges');
    } finally {
      ctx.restore();
    }
  }

  // ===== 10. Round 5 hardening: remediationAnswers reload, fail-closed cert & postQuizResult queue =====
  {
    let fetchHandler = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, dbConfigured: false, found: false, progress: null }) });
    const ctx = createAppInstance(questions, (...args) => fetchHandler(...args));
    try {
      const { instance, ls } = ctx;
      instance.learnerKey = 'R5TEST01';
      instance.learnerName = 'Đối Tác R5';
      instance.syncStatus = 'synced';
      instance.studyMasteredIds = questions.map((q) => q.id);

      // 10a. remediationAnswers survive saveLocalLearner -> reload -> mergeLearnerState
      const remQs = questions.slice(0, 30);
      instance.testQuestions = remQs;
      instance.testAttemptId = 'r5_attempt_20261229_01';
      instance.resultScore = 27;
      instance.currentView = 'remediation';
      instance.phase = 'remediation';
      instance.remediationWrongIds = [remQs[27].id, remQs[28].id, remQs[29].id];
      instance.remediationMasteredIds = [remQs[27].id];
      instance.remediationQueueIds = [remQs[28].id, remQs[29].id];
      instance.remediationAnswers = { [remQs[27].id]: remQs[27].correctAnswer };
      instance.saveLocalLearner();

      const savedLocal = instance.loadLocalLearner('R5TEST01');
      assert.equal(savedLocal.activeExamState.remediationAnswers[remQs[27].id], remQs[27].correctAnswer);

      const ctxReload = createAppInstance(questions, fetchHandler);
      try {
        ctxReload.instance.mergeLearnerState(savedLocal, null);
        assert.equal(ctxReload.instance.phase, 'remediation');
        assert.equal(
          ctxReload.instance.remediationAnswers[remQs[27].id],
          remQs[27].correctAnswer,
          'Reload must restore remediationAnswers from activeExamState'
        );
        ctxReload.instance.clearTimers();
      } finally {
        ctxReload.restore();
      }

      // 10b. finalizeRemediationCertification MUST NOT fall back to local-only cert on 502, network error, or syncStatus='offline'
      instance.remediationAnswers = {
        [remQs[27].id]: remQs[27].correctAnswer,
        [remQs[28].id]: remQs[28].correctAnswer,
        [remQs[29].id]: remQs[29].correctAnswer,
      };
      instance.syncStatus = 'offline';
      fetchHandler = async () => ({
        ok: false,
        status: 502,
        json: async () => ({ ok: false, certified: false, error: 'DB down' }),
      });
      await instance.finalizeRemediationCertification();
      assert.equal(instance.isCertified, false, '502 must NOT certify locally even when syncStatus=offline');
      assert.ok(instance.remediationError.length > 0);

      // Network throw when syncStatus=offline -> MUST NOT certify locally when fetch exists
      fetchHandler = async () => { throw new Error('network dropped'); };
      await instance.finalizeRemediationCertification();
      assert.equal(instance.isCertified, false, 'Network throw must NOT certify locally');

      // 10b-2. submitTest with 30/30 when POST returns 502 MUST NOT certify locally; retry promotes to certified
      instance.isCertified = false;
      instance.testQuestions = remQs;
      instance.testAttemptId = 'r6_cert_fail_closed_01';
      remQs.forEach((q) => { instance.testAnswers[q.id] = q.correctAnswer; });
      fetchHandler = async () => ({ ok: false, status: 502, json: async () => ({ ok: false, dbSynced: false }) });
      await instance.submitTest(false);
      assert.equal(instance.isCertified, false, '30/30 with 502 MUST NOT certify locally');
      assert.ok(ls.getItem('nhuongquyen:pendingQuizResult'), '502 on 30/30 must keep pendingQuizResult');

      fetchHandler = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, dbSynced: true, score: 30, passedFloor: true, certified: true, wrongIds: [], certifiedAt: new Date().toISOString() }) });
      await instance.postQuizResult();
      assert.equal(instance.isCertified, true, 'Retry succeeding with certified:true must promote current attempt to certified');
      assert.equal(ls.getItem('nhuongquyen:pendingQuizResult'), null);

      // 10b-3. mergeLearnerState with authoritative server overrides stale/forged localCertified
      const ctxAuth = createAppInstance(questions, fetchHandler);
      try {
        ctxAuth.instance.mergeLearnerState(
          { learnerName: 'Forged', phase: 'certified', isCertified: true, studyMasteredIds: [] },
          { learnerKey: 'AUTH01', learnerName: 'Real', phase: 'study', studyMasteredIds: ['theory-1'], certifiedAt: null },
          true
        );
        assert.equal(ctxAuth.instance.isCertified, false, 'Authoritative server uncertified state must override localCertified');
        assert.equal(ctxAuth.instance.phase, 'study');
        ctxAuth.instance.clearTimers();
      } finally {
        ctxAuth.restore();
      }

      // 10c. postQuizResult queues newer submit behind in-flight pending retry & handles 502 vs 400
      const seenAttempts = [];
      fetchHandler = async (_url, opts) => {
        const body = JSON.parse(opts.body);
        seenAttempts.push(body.attemptId);
        if (body.attemptId === 'r5_old_pending_00001') {
          await new Promise((r) => setTimeout(r, 30));
          return { ok: false, status: 502, json: async () => ({ ok: false, dbSynced: false }) };
        }
        return { ok: true, status: 200, json: async () => ({ ok: true, dbSynced: true, score: 30 }) };
      };
      const oldPayload = { attemptId: 'r5_old_pending_00001' };
      const newPayload = { attemptId: 'r5_new_submit_000002' };
      ls.setItem('nhuongquyen:pendingQuizResult', JSON.stringify(oldPayload));
      const pOld = instance.postQuizResult(oldPayload);
      const pNew = instance.postQuizResult(newPayload);
      const [resOld, resNew] = await Promise.all([pOld, pNew]);
      assert.equal(resOld, null, '502 retry must fail and return null');
      assert.ok(resNew && resNew.ok && resNew.score === 30, 'Newer submit must be queued behind in-flight retry, not dropped');
      assert.deepEqual(seenAttempts, ['r5_old_pending_00001', 'r5_new_submit_000002']);

      // 502 keeps pendingQuizResult; 400 clears it
      fetchHandler = async () => ({ ok: false, status: 502, json: async () => ({ ok: false, dbSynced: false }) });
      ls.setItem('nhuongquyen:pendingQuizResult', JSON.stringify({ attemptId: 'r5_keep_502_0000001' }));
      await instance.postQuizResult({ attemptId: 'r5_keep_502_0000001' });
      assert.ok(ls.getItem('nhuongquyen:pendingQuizResult'), '502 must keep pendingQuizResult');

      fetchHandler = async () => ({ ok: false, status: 400, json: async () => ({ ok: false, error: 'bad' }) });
      ls.setItem('nhuongquyen:pendingQuizResult', JSON.stringify({ attemptId: 'r5_drop_400_0000001' }));
      await instance.postQuizResult({ attemptId: 'r5_drop_400_0000001' });
      assert.equal(ls.getItem('nhuongquyen:pendingQuizResult'), null, '400 must clear pendingQuizResult to avoid infinite retry');

      instance.clearTimers();
      console.log('  [PASS] 10. Round 5: remediationAnswers reload, fail-closed cert & queued postQuizResult');
    } finally {
      ctx.restore();
    }
  }

  console.log('\nALL 10 FRANCHISE LINEAR FLOW & API TEST SUITES PASSED.');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
