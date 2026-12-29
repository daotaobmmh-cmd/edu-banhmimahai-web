function app() {
    const DATASET_VERSION = 'franchise-v2.0';
    const STORAGE_PREFIX = 'nhuongquyen:v2:';
    const LAST_KEY_STORAGE = 'nhuongquyen:v2:lastKey';
    const COOLDOWN_MS = 1500;

    const FRANCHISE_SECTION_TITLES = [
        "Nhập môn Má Hải & Chuẩn bị khai trương",
        "Bí quyết bán hàng & Quản lý tiền nong",
        "Công thức làm bánh & Kỹ năng phục vụ",
        "Quản lý nguyên liệu & Quảng bá điểm bán",
        "Giữ gìn vệ sinh & An toàn xe đẩy",
        "Quy trình nhập hàng & Kiểm hàng",
        "Bày trí quầy kệ & Kỹ thuật chiên chả",
        "Thực hành làm bánh & Xử lý tình huống",
        "Chính sách & Quy định Hợp tác – Vận hành"
    ];

    const TEST_SAMPLING_CONFIG = {
        total: 30,
        policyTarget: 8,
        practiceTarget: 8,
        fallbackTheoryTarget: 20,
        fallbackPracticeTarget: 10
    };

    function resolveFranchiseSection(q, index) {
        const id = String(q.id || '');
        if (id.startsWith('policy-') || (typeof q.sectionNo === 'number' && q.sectionNo >= 9)) {
            const secNo = (typeof q.sectionNo === 'number' && q.sectionNo >= 9) ? q.sectionNo : 9;
            return {
                sectionNo: secNo,
                sectionName: (q.sectionName && q.sectionNo >= 9)
                    ? q.sectionName
                    : (FRANCHISE_SECTION_TITLES[secNo - 1] || "Chính sách & Quy định Hợp tác – Vận hành")
            };
        }
        const theoryMatch = id.match(/^theory-(\d+)$/);
        if (theoryMatch) {
            const num = parseInt(theoryMatch[1], 10);
            const secNo = Math.min(5, Math.max(1, Math.ceil(num / 20)));
            return { sectionNo: secNo, sectionName: FRANCHISE_SECTION_TITLES[secNo - 1] };
        }
        const practiceMatch = id.match(/^practice-(\d+)$/);
        if (practiceMatch) {
            const num = parseInt(practiceMatch[1], 10);
            const secNo = 5 + Math.min(3, Math.max(1, Math.ceil(num / 10)));
            return { sectionNo: secNo, sectionName: FRANCHISE_SECTION_TITLES[secNo - 1] };
        }
        const fallbackNo = index < 100
            ? Math.min(5, Math.floor(index / 20) + 1)
            : Math.min(8, 6 + Math.floor((index - 100) / 10));
        return { sectionNo: fallbackNo, sectionName: FRANCHISE_SECTION_TITLES[fallbackNo - 1] };
    }

    function fisherYatesShuffle(arr) {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    function shuffleQuestionOptionsForTest(q) {
        if (!q || !Array.isArray(q.options) || q.options.length !== 4) {
            return { ...q };
        }
        const DISPLAY_KEYS = ['a', 'b', 'c', 'd'];
        const COMB_RE = /^(đáp\s+án|cả(?:\s+hai|\s+2)?(?:\s+ý)?)\s*([a-d])(\)?)\s*(và|&)\s*([a-d])(\)?)(.*)$/i;
        const ALL_ABOVE_RE = /^(?:tất\s+cả|cả\s+(?:ba|3))(?=\s|$)/i;

        const cloned = q.options.map(opt => ({ ...opt }));
        const combIndices = [];
        cloned.forEach((opt, i) => {
            if (COMB_RE.test(String(opt.text || '').trim())) {
                combIndices.push(i);
            }
        });

        let shuffled;
        if (combIndices.length === 1) {
            const combOpt = cloned[combIndices[0]];
            const combMatch = String(combOpt.text || '').trim().match(COMB_RE);
            const r1 = combMatch[2].toLowerCase();
            const r2 = combMatch[5].toLowerCase();
            const others = cloned.filter((_, i) => i !== combIndices[0]);
            const shuffledOthers = fisherYatesShuffle(others);
            const idx1 = shuffledOthers.findIndex(o => String(o.key || '').toLowerCase() === r1);
            const idx2 = shuffledOthers.findIndex(o => String(o.key || '').toLowerCase() === r2);
            const maxRefIdx = Math.max(idx1, idx2);
            const minInsert = Math.min(3, Math.max(0, maxRefIdx + 1));
            const allowedSlots = [];
            for (let s = minInsert; s <= 3; s++) allowedSlots.push(s);
            const insertAt = allowedSlots[Math.floor(Math.random() * allowedSlots.length)];
            shuffledOthers.splice(insertAt, 0, combOpt);
            shuffled = shuffledOthers;
        } else {
            shuffled = fisherYatesShuffle(cloned);
        }

        const oldToNew = {};
        shuffled.forEach((opt, idx) => {
            oldToNew[String(opt.key || '').toLowerCase()] = DISPLAY_KEYS[idx];
        });
        const mappedOptions = shuffled.map((opt, idx) => {
            const displayKey = DISPLAY_KEYS[idx];
            let text = String(opt.text || '');
            const isAllAbove = ALL_ABOVE_RE.test(text.trim()) && !/đều\s+sai/i.test(text);
            if (isAllAbove) {
                if (idx < 3 && !/còn\s+lại/i.test(text)) {
                    text = text.replace(/(^|\s)trên(?=\s|$|[.,!?])/gi, '$1còn lại');
                }
            } else {
                const combMatch = text.trim().match(COMB_RE);
                if (combMatch) {
                    const r1 = oldToNew[combMatch[2].toLowerCase()] || combMatch[2].toLowerCase();
                    const r2 = oldToNew[combMatch[5].toLowerCase()] || combMatch[5].toLowerCase();
                    const [n1, n2] = [r1, r2].sort();
                    text = `${combMatch[1]} ${n1.toUpperCase()}${combMatch[3]} ${combMatch[4]} ${n2.toUpperCase()}${combMatch[6]}${combMatch[7]}`;
                }
            }
            return {
                ...opt,
                key: opt.key,
                displayKey,
                text
            };
        });
        let explanation = String(q.explanation || '');
        if (explanation) {
            explanation = explanation.replace(/(cả\s+(?:3|ba|2|hai)\s+[^.,!?;:]{2,28}?)\s+trên(?=\s|$|[.,!?])/gi, '$1 này');
        }
        return { ...q, options: mappedOptions, explanation };
    }

    function normalizeLearnerKeyClient(raw) {
        if (raw === undefined || raw === null) return '';
        const cleaned = String(raw)
            .trim()
            .replace(/[\s.\-_\/]/g, '')
            .toUpperCase();
        if (!/^[A-Z0-9]{4,24}$/.test(cleaned)) return '';
        return cleaned;
    }

    function buildStudyChunks(allQuestions) {
        const bySection = new Map();
        allQuestions.forEach(q => {
            const secNo = q.sectionNo || 1;
            if (!bySection.has(secNo)) {
                bySection.set(secNo, {
                    sectionNo: secNo,
                    sectionName: FRANCHISE_SECTION_TITLES[secNo - 1] || q.sectionName || '',
                    questions: []
                });
            }
            bySection.get(secNo).questions.push(q);
        });

        const sortedSections = [...bySection.values()].sort((a, b) => a.sectionNo - b.sectionNo);
        const chunks = [];
        sortedSections.forEach(sec => {
            const qs = sec.questions;
            if (qs.length <= 15) {
                chunks.push({
                    sectionNo: sec.sectionNo,
                    sectionName: sec.sectionName,
                    questionIds: qs.map(q => q.id),
                    questions: qs
                });
            } else {
                for (let i = 0; i < qs.length; i += 10) {
                    const slice = qs.slice(i, i + 10);
                    if (slice.length < 5 && chunks.length > 0 && chunks[chunks.length - 1].sectionNo === sec.sectionNo) {
                        chunks[chunks.length - 1].questions.push(...slice);
                        chunks[chunks.length - 1].questionIds.push(...slice.map(q => q.id));
                    } else {
                        chunks.push({
                            sectionNo: sec.sectionNo,
                            sectionName: sec.sectionName,
                            questionIds: slice.map(q => q.id),
                            questions: slice
                        });
                    }
                }
            }
        });
        return chunks.map((ch, idx) => ({ ...ch, index: idx }));
    }

    function uniqueIds(arr, validSet) {
        if (!Array.isArray(arr)) return [];
        const out = [];
        const seen = new Set();
        arr.forEach(raw => {
            const id = String(raw || '').trim();
            if (!id || seen.has(id)) return;
            if (validSet && !validSet.has(id)) return;
            seen.add(id);
            out.push(id);
        });
        return out;
    }

    return {
        // View & UI State
        currentView: 'gate', // 'gate', 'study', 'exam_ready', 'test', 'remediation', 'result'
        gateStep: 'code', // 'code' | 'profile'
        gateCodeInput: '',
        gateError: '',
        gateLoading: false,
        showGuide: false,
        showRoadmap: false,
        lightboxImage: null,
        lightboxLoading: false,
        preloadedImages: {},
        showConfirmSubmit: false,
        showUnansweredJump: false,
        studyNotice: '',
        syncStatus: 'idle', // 'idle' | 'syncing' | 'synced' | 'offline'

        // Learner State
        learnerKey: '',
        learnerName: '',
        storeAddress: '',
        phase: 'study', // 'study' | 'exam_ready' | 'exam' | 'remediation' | 'certified'

        // Questions Data
        allQuestions: [],
        questionsById: {},
        chunks: [],

        // Linear Study State
        studyMasteredIds: [],
        studyRetryQueue: [],
        chunkWrongIds: [],
        studyChunkIndex: 0,
        studyQueue: [],
        currentStudyShuffled: null,
        studyAnsweredKey: null,
        studyLastAnswerCorrect: null,
        studyNextCooldownMs: 0,
        studyCooldownTimer: null,
        studyChunkComplete: false,
        isCurrentStudyRetry: false,

        // Test Mode State
        testQuestions: [],
        testAnswers: {},
        testCurrentIndex: 0,
        testTimer: 1800,
        testTimerInterval: null,
        testStartTime: null,
        testStartedAtISO: '',
        testSubmittedAtISO: '',
        testDurationSeconds: 0,
        testAttemptId: '',
        examSyncTimeout: null,

        // Remediation Mode State (mandatory fix for wrong exam questions when 20 <= score < 30)
        showRemediationIntro: false,
        remediationWrongIds: [],
        remediationQueueIds: [],
        remediationMasteredIds: [],
        remediationAnswers: {},
        currentRemediationShuffled: null,
        remediationAnsweredKey: null,
        remediationLastAnswerCorrect: null,
        remediationNextCooldownMs: 0,
        remediationCooldownTimer: null,
        remediationError: '',
        remediationSubmitting: false,

        // Result & Certificate State
        resultScore: 0,
        resultPassed: false,
        resultThreshold: 20,
        resultTimeSpent: '',
        resultWrongQuestions: [],
        resultUnansweredCount: 0,
        resultSendingStatus: 'idle', // 'idle' | 'sending' | 'success' | 'error'
        resultErrorMessage: '',
        isSubmittingResult: false,
        resultAutoRetryAttempt: 0,
        isCertified: false,
        certifiedAt: '',
        certificateCode: '',
        downloadingCertificate: false,
        resultSaved: false,
        certificateDownloadFailed: false,
        confettiRafId: null,
        certScale: 0.85,
        certResizeObserver: null,
        studySyncTimeout: null,

        init() {
            const rawQuestions = window.HOINHAP_QUESTIONS || [];
            this.allQuestions = rawQuestions.map((q, index) => {
                const resolved = resolveFranchiseSection(q, index);
                return {
                    ...q,
                    sectionNo: resolved.sectionNo,
                    sectionName: resolved.sectionName
                };
            });

            const map = {};
            this.allQuestions.forEach(q => {
                map[q.id] = q;
            });
            this.questionsById = map;
            this.chunks = buildStudyChunks(this.allQuestions);

            // Watch certificate layout
            if (typeof this.$watch === 'function') {
                this.$watch('learnerName', () => this.scheduleCertLayout());
                this.$watch('storeAddress', () => this.scheduleCertLayout());
                this.$watch('isCertified', (val) => {
                    if (val) this.scheduleCertLayout();
                });
                this.$watch('currentView', (view) => {
                    if (view === 'result' && this.isCertified) {
                        this.scheduleCertLayout();
                    }
                });
            }

            // Read deep-link URL params (?code=...&name=...&address=...)
            let urlCode = '';
            let urlName = '';
            let urlAddress = '';
            if (typeof window !== 'undefined' && window.location && window.location.search) {
                try {
                    const params = new URLSearchParams(window.location.search);
                    urlCode = params.get('code') || params.get('ma') || params.get('sdt') || '';
                    urlName = (params.get('name') || params.get('ten') || '').trim();
                    urlAddress = (params.get('address') || params.get('diachi') || '').trim();
                } catch (e) {}
            }

            if (urlName) this.learnerName = urlName.slice(0, 100);
            if (urlAddress) this.storeAddress = urlAddress.slice(0, 200);

            if (urlCode) {
                this.gateCodeInput = urlCode;
                const norm = normalizeLearnerKeyClient(urlCode);
                if (norm) {
                    this.submitGateCode(true);
                }
            } else {
                const lastKey = this.safeGetStorage(LAST_KEY_STORAGE);
                if (lastKey) {
                    this.gateCodeInput = lastKey;
                    const localSaved = this.loadLocalLearner(lastKey);
                    if (localSaved && localSaved.learnerName && String(localSaved.learnerName).trim()) {
                        this.submitGateCode(true);
                    }
                }
            }

            if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
                window.addEventListener('keydown', (e) => this.handleKeydown(e));
                window.addEventListener('resize', () => this.updateCertScale());
            }

            // Auto-retry pending quiz result if any
            try {
                const rawPending = this.safeGetStorage('nhuongquyen:pendingQuizResult');
                if (rawPending) {
                    const pendingPayload = JSON.parse(rawPending);
                    if (pendingPayload && pendingPayload.attemptId) {
                        this.postQuizResult(pendingPayload).catch(() => {});
                    }
                }
            } catch (e) {}

            if (typeof window !== 'undefined') {
                window.alpineInitialized = true;
            }
            if (typeof document !== 'undefined') {
                document.documentElement.classList.add('alpine-ready');
                const fallbackEl = document.getElementById('app-fallback');
                if (fallbackEl) fallbackEl.style.display = 'none';
            }
        },

        // ===== Safe LocalStorage Helpers =====
        safeGetStorage(key) {
            try {
                return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
            } catch (e) {
                return null;
            }
        },
        safeSetStorage(key, val) {
            try {
                if (typeof localStorage !== 'undefined') {
                    localStorage.setItem(key, val);
                }
            } catch (e) {}
        },
        safeRemoveStorage(key) {
            try {
                if (typeof localStorage !== 'undefined') {
                    localStorage.removeItem(key);
                }
            } catch (e) {}
        },
        learnerStorageKey(key) {
            return `${STORAGE_PREFIX}learner:${key}`;
        },
        loadLocalLearner(key) {
            const raw = this.safeGetStorage(this.learnerStorageKey(key));
            if (!raw) return null;
            try {
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' ? parsed : null;
            } catch (e) {
                return null;
            }
        },
        saveLocalLearner() {
            if (!this.learnerKey) return;
            const snapshot = {
                learnerKey: this.learnerKey,
                learnerName: this.learnerName.trim(),
                storeAddress: this.storeAddress.trim(),
                datasetVersion: DATASET_VERSION,
                phase: this.phase,
                studyMasteredIds: this.studyMasteredIds,
                studyRetryQueue: this.studyRetryQueue,
                chunkWrongIds: this.chunkWrongIds,
                studyChunkIndex: this.studyChunkIndex,
                activeExamState: this.buildActiveExamSnapshot(),
                latestAttemptId: this.testAttemptId,
                latestScore: this.resultScore,
                isCertified: this.isCertified,
                certifiedAt: this.certifiedAt,
                certificateCode: this.certificateCode,
                updatedAt: new Date().toISOString()
            };
            this.safeSetStorage(this.learnerStorageKey(this.learnerKey), JSON.stringify(snapshot));
            this.safeSetStorage(LAST_KEY_STORAGE, this.learnerKey);
        },

        buildActiveExamSnapshot() {
            if (this.currentView === 'test' && this.testQuestions.length === 30) {
                return {
                    phase: 'exam',
                    attemptId: this.testAttemptId,
                    questionIds: this.testQuestions.map(q => q.id),
                    answers: { ...this.testAnswers },
                    remediationAnswers: {},
                    startedAt: this.testStartedAtISO || new Date().toISOString(),
                    wrongIds: [],
                    remediationMasteredIds: [],
                    remediationQueueIds: [],
                    score: null
                };
            }
            if (this.currentView === 'remediation' && this.remediationWrongIds.length > 0) {
                return {
                    phase: 'remediation',
                    attemptId: this.testAttemptId,
                    questionIds: this.testQuestions.map(q => q.id),
                    answers: { ...this.testAnswers },
                    remediationAnswers: { ...this.remediationAnswers },
                    startedAt: this.testStartedAtISO || new Date().toISOString(),
                    wrongIds: [...this.remediationWrongIds],
                    remediationMasteredIds: [...this.remediationMasteredIds],
                    remediationQueueIds: [...this.remediationQueueIds],
                    score: this.resultScore
                };
            }
            return null;
        },

        // ===== Computed Properties =====
        get validIdSet() {
            return new Set(this.allQuestions.map(q => q.id));
        },
        get totalQuestionsCount() {
            return this.allQuestions.length;
        },
        get masteredCount() {
            return this.studyMasteredIds.length;
        },
        get displayMasteredCount() {
            const alreadyCountedCurrent = this.studyAnsweredKey !== null && this.studyLastAnswerCorrect === true ? 1 : 0;
            return Math.max(0, this.studyMasteredIds.length - alreadyCountedCurrent);
        },
        get isStudyComplete() {
            return this.allQuestions.length > 0 && this.studyMasteredIds.length >= this.allQuestions.length;
        },
        get studyProgressPercent() {
            if (this.allQuestions.length === 0) return 0;
            return Math.min(100, Math.round((this.studyMasteredIds.length / this.allQuestions.length) * 100));
        },
        get globalProgressPercent() {
            if (this.isCertified || this.currentView === 'result' && this.isCertified) return 100;
            if (this.currentView === 'remediation') {
                const total = this.remediationWrongIds.length || 1;
                return Math.round((this.remediationMasteredIds.length / total) * 100);
            }
            if (this.currentView === 'test') {
                return Math.round((Object.keys(this.testAnswers).length / 30) * 100);
            }
            if (this.currentView === 'exam_ready') return 100;
            return this.studyProgressPercent;
        },
        get globalProgressBarClass() {
            if (this.isCertified) return 'bg-emerald-500';
            if (this.currentView === 'test') return 'bg-secondary';
            if (this.currentView === 'remediation') return 'bg-amber-500';
            return 'bg-primary';
        },
        get currentChunk() {
            return this.chunks[this.studyChunkIndex] || null;
        },
        get currentChunkNumber() {
            return this.studyChunkIndex + 1;
        },
        get totalChunks() {
            return this.chunks.length;
        },
        get currentChunkMasteredCount() {
            const ch = this.currentChunk;
            if (!ch) return 0;
            const mastered = new Set(this.studyMasteredIds);
            return ch.questionIds.filter(id => mastered.has(id)).length;
        },
        get currentChunkDisplayNumber() {
            const ch = this.currentChunk;
            if (!ch) return 1;
            const activeId = this.currentStudyShuffled ? this.currentStudyShuffled.id : null;
            if (activeId) {
                const idx = ch.questionIds.indexOf(activeId);
                if (idx >= 0) return idx + 1;
            }
            const total = ch.questionIds.length;
            const alreadyCountedCurrent = this.studyAnsweredKey !== null && this.studyLastAnswerCorrect === true ? 1 : 0;
            return Math.min(total, Math.max(1, this.currentChunkMasteredCount + 1 - alreadyCountedCurrent));
        },
        get currentChunkSegments() {
            const ch = this.currentChunk;
            if (!ch) return [];
            const mastered = new Set(this.studyMasteredIds);
            const retrySet = new Set(this.studyRetryQueue);
            const activeId = this.currentStudyShuffled ? this.currentStudyShuffled.id : null;
            return ch.questionIds.map(id => {
                if (mastered.has(id)) return { id, state: 'mastered' };
                if (id === activeId && !this.studyChunkComplete) return { id, state: 'current' };
                if (retrySet.has(id)) return { id, state: 'retry' };
                return { id, state: 'pending' };
            });
        },
        get nextChunkPreview() {
            return this.chunks[this.studyChunkIndex + 1] || null;
        },
        get nextChunkLabel() {
            const next = this.nextChunkPreview;
            if (!next) return '';
            if (this.currentChunk && next.sectionName === this.currentChunk.sectionName) {
                return `${next.sectionName} (phần tiếp theo)`;
            }
            return next.sectionName;
        },
        get chunkFirstTryCorrectCount() {
            const ch = this.currentChunk;
            if (!ch) return 0;
            const wrongSet = new Set(this.chunkWrongIds);
            return Math.max(0, ch.questionIds.length - ch.questionIds.filter(id => wrongSet.has(id)).length);
        },
        get roadmapChunks() {
            const mastered = new Set(this.studyMasteredIds);
            return this.chunks.map((ch, idx) => {
                const doneCount = ch.questionIds.filter(id => mastered.has(id)).length;
                const total = ch.questionIds.length;
                let status = 'locked';
                if (doneCount >= total) status = 'done';
                else if (idx === this.studyChunkIndex || doneCount > 0) status = 'active';
                const displayName = (idx > 0 && this.chunks[idx - 1].sectionName === ch.sectionName)
                    ? `${ch.sectionName} (phần tiếp theo)`
                    : ch.sectionName;
                return {
                    number: idx + 1,
                    sectionName: displayName,
                    mastered: doneCount,
                    total,
                    status
                };
            });
        },
        get syncStatusLabel() {
            if (this.syncStatus === 'synced') return 'Đã lưu';
            if (this.syncStatus === 'syncing') return 'Đang lưu...';
            if (this.syncStatus === 'offline') return 'Lưu trên máy';
            return '';
        },
        get currentTestQuestion() {
            return this.testQuestions[this.testCurrentIndex] || null;
        },
        get unansweredTestIndices() {
            const list = [];
            this.testQuestions.forEach((q, idx) => {
                if (!this.testAnswers[q.id]) list.push(idx);
            });
            return list;
        },
        get formattedCertificateCode() {
            const raw = String(this.certificateCode || this.testAttemptId || '').trim();
            if (/^MH-\d{4}-[A-Z0-9]{8}$/.test(raw)) return raw;
            const d = this.certifiedAt ? new Date(this.certifiedAt) : new Date();
            const year = isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
            const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || '00000000';
            return `MH-${year}-${cleaned}`;
        },
        get formattedCertifiedDate() {
            const d = this.certifiedAt ? new Date(this.certifiedAt) : new Date();
            if (isNaN(d.getTime())) return new Date().toLocaleDateString('vi-VN');
            return d.toLocaleDateString('vi-VN');
        },
        get nextButtonCooldownActive() {
            return this.studyNextCooldownMs > 0;
        },
        get remediationCooldownActive() {
            return this.remediationNextCooldownMs > 0;
        },

        // ===== Gate & Cross-Device Merge =====
        async submitGateCode(fromAutoInit = false) {
            this.gateError = '';
            const norm = normalizeLearnerKeyClient(this.gateCodeInput);
            if (!norm) {
                this.gateError = 'Anh chị vui lòng nhập đúng mã đối tác hoặc số điện thoại (từ 4 đến 24 chữ hoặc số).';
                return;
            }

            this.gateLoading = true;
            this.learnerKey = norm;

            const localData = this.loadLocalLearner(norm);
            let serverData = null;
            let hasAuthoritativeServer = false;

            if (typeof fetch === 'function') {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 6000);
                try {
                    const res = await fetch(`/api/franchise-progress/?code=${encodeURIComponent(norm)}`, {
                        method: 'GET',
                        signal: controller.signal
                    });
                    clearTimeout(timer);
                    if (res.ok) {
                        const json = await res.json().catch(() => null);
                        if (json && json.ok && json.dbConfigured !== false) {
                            this.syncStatus = 'synced';
                            hasAuthoritativeServer = true;
                            if (json.found && json.progress) {
                                serverData = json.progress;
                            }
                        } else {
                            this.syncStatus = 'offline';
                        }
                    } else {
                        this.syncStatus = 'offline';
                    }
                } catch (e) {
                    clearTimeout(timer);
                    this.syncStatus = 'offline';
                }
            }

            this.mergeLearnerState(localData, serverData, hasAuthoritativeServer);
            this.gateLoading = false;

            if (this.learnerName && this.learnerName.trim().length > 0) {
                this.saveLocalLearner();
                this.resumeFlow();
            } else {
                this.gateStep = 'profile';
                if (!fromAutoInit) {
                    this.$nextTick && this.$nextTick(() => {
                        const el = typeof document !== 'undefined' && document.getElementById('profile-name-input');
                        if (el && typeof el.focus === 'function') el.focus();
                    });
                }
            }
        },

        mergeLearnerState(localData, serverData, hasAuthoritativeServer = false) {
            const validSet = this.validIdSet;
            const localMastered = localData ? uniqueIds(localData.studyMasteredIds, validSet) : [];
            const serverMastered = serverData ? uniqueIds(serverData.studyMasteredIds, validSet) : [];
            this.studyMasteredIds = uniqueIds([...serverMastered, ...localMastered], validSet);

            // Name & address prefer non-empty server, then URL/current, then local
            const candidateName =
                (serverData && serverData.learnerName) ||
                this.learnerName ||
                (localData && localData.learnerName) ||
                '';
            const candidateAddr =
                (serverData && serverData.storeAddress) ||
                this.storeAddress ||
                (localData && localData.storeAddress) ||
                '';
            this.learnerName = String(candidateName).trim().slice(0, 100);
            this.storeAddress = String(candidateAddr).trim().slice(0, 200);

            const localRetry = localData ? uniqueIds(localData.studyRetryQueue, validSet) : [];
            const serverRetry = serverData ? uniqueIds(serverData.studyRetryQueue, validSet) : [];
            const masteredSet = new Set(this.studyMasteredIds);
            this.studyRetryQueue = uniqueIds([...serverRetry, ...localRetry], validSet).filter(id => !masteredSet.has(id));
            const localChunkWrong = localData ? uniqueIds(localData.chunkWrongIds, validSet) : [];
            this.chunkWrongIds = uniqueIds([...localChunkWrong, ...this.studyRetryQueue], validSet);

            // Certified state: authoritative server overrides stale/forged localStorage
            const serverCertified = Boolean(serverData && (serverData.phase === 'certified' || serverData.certifiedAt));
            const localCertified = !hasAuthoritativeServer && Boolean(localData && (localData.phase === 'certified' || localData.isCertified));

            if (serverCertified || localCertified) {
                this.isCertified = true;
                this.phase = 'certified';
                this.certifiedAt = (serverData && serverData.certifiedAt) || (localData && localData.certifiedAt) || new Date().toISOString();
                this.certificateCode = (serverData && serverData.certificateCode) || (localData && localData.certificateCode) || (serverData && serverData.latestAttemptId) || (localData && localData.latestAttemptId) || '';
                this.testAttemptId = this.certificateCode;
                this.resultScore = (serverData && typeof serverData.latestScore === 'number')
                    ? serverData.latestScore
                    : (localData && typeof localData.latestScore === 'number' ? localData.latestScore : 30);
                this.resultPassed = true;
                return;
            }

            // Active exam or remediation state (prefer newer updatedAt)
            let chosenExam = null;
            if (serverData && serverData.activeExamState && localData && localData.activeExamState) {
                const sTime = Date.parse(serverData.updatedAt || '') || 0;
                const lTime = Date.parse(localData.updatedAt || '') || 0;
                chosenExam = sTime >= lTime ? serverData.activeExamState : localData.activeExamState;
            } else {
                chosenExam = (serverData && serverData.activeExamState) || (localData && localData.activeExamState) || null;
            }

            if (chosenExam && chosenExam.phase === 'remediation' && Array.isArray(chosenExam.wrongIds) && chosenExam.wrongIds.length > 0) {
                this.phase = 'remediation';
                this.testAttemptId = chosenExam.attemptId || '';
                this.resultScore = typeof chosenExam.score === 'number' ? chosenExam.score : 20;
                this.resultPassed = true;
                this.testAnswers = chosenExam.answers || {};
                this.testQuestions = this.hydrateQuestionsFromIds(chosenExam.questionIds);
                this.remediationWrongIds = uniqueIds(chosenExam.wrongIds, validSet);
                this.remediationMasteredIds = uniqueIds(chosenExam.remediationMasteredIds, validSet);
                const restoredRemAnswers = {};
                if (chosenExam.remediationAnswers && typeof chosenExam.remediationAnswers === 'object' && !Array.isArray(chosenExam.remediationAnswers)) {
                    Object.entries(chosenExam.remediationAnswers).forEach(([qId, ans]) => {
                        const cleanAns = String(ans || '').trim().toLowerCase();
                        if (validSet.has(qId) && ['a', 'b', 'c', 'd'].includes(cleanAns)) {
                            restoredRemAnswers[qId] = cleanAns;
                        }
                    });
                }
                this.remediationMasteredIds.forEach(qId => {
                    if (!restoredRemAnswers[qId] && this.questionsById[qId] && this.questionsById[qId].correctAnswer) {
                        restoredRemAnswers[qId] = this.questionsById[qId].correctAnswer;
                    }
                });
                this.remediationAnswers = restoredRemAnswers;
                const remMastered = new Set(this.remediationMasteredIds);
                const rawQ = uniqueIds(chosenExam.remediationQueueIds, validSet).filter(id => !remMastered.has(id));
                this.remediationQueueIds = rawQ.length > 0
                    ? rawQ
                    : this.remediationWrongIds.filter(id => !remMastered.has(id));
                return;
            }

            if (chosenExam && chosenExam.phase === 'exam' && Array.isArray(chosenExam.questionIds) && chosenExam.questionIds.length === 30) {
                this.phase = 'exam';
                this.testAttemptId = chosenExam.attemptId || this.generateAttemptId();
                this.testQuestions = this.hydrateQuestionsFromIds(chosenExam.questionIds);
                this.testAnswers = chosenExam.answers || {};
                this.testStartedAtISO = chosenExam.startedAt || new Date().toISOString();
                this.testStartTime = new Date(this.testStartedAtISO);
                return;
            }

            if (this.isStudyComplete) {
                this.phase = 'exam_ready';
            } else {
                this.phase = 'study';
            }
        },

        hydrateQuestionsFromIds(ids) {
            if (!Array.isArray(ids)) return [];
            return ids
                .map(id => this.questionsById[id])
                .filter(Boolean)
                .map(q => shuffleQuestionOptionsForTest(q));
        },

        submitGateProfile() {
            this.gateError = '';
            const name = this.learnerName.trim();
            if (!name || name.length > 100) {
                this.gateError = 'Anh chị vui lòng nhập họ và tên để in lên chứng nhận.';
                return;
            }
            if (this.storeAddress.trim().length > 200) {
                this.gateError = 'Địa chỉ điểm bán hơi dài, anh chị vui lòng ghi gọn lại nhé.';
                return;
            }
            this.learnerName = name;
            this.storeAddress = this.storeAddress.trim();
            this.saveLocalLearner();
            this.syncStudyToServer(true);
            this.resumeFlow();
        },

        switchAccount() {
            this.clearTimers();
            this.safeRemoveStorage(LAST_KEY_STORAGE);
            this.showRoadmap = false;
            this.gateStep = 'code';
            this.gateError = '';
            this.studyNotice = '';
            this.learnerName = '';
            this.storeAddress = '';
            this.learnerKey = '';
            this.gateCodeInput = '';
            this.studyMasteredIds = [];
            this.studyRetryQueue = [];
            this.chunkWrongIds = [];
            this.studyQueue = [];
            this.studyChunkComplete = false;
            this.isCertified = false;
            this.certifiedAt = '';
            this.certificateCode = '';
            this.showRemediationIntro = false;
            this.remediationWrongIds = [];
            this.remediationQueueIds = [];
            this.remediationMasteredIds = [];
            this.remediationAnswers = {};
            this.testQuestions = [];
            this.testAnswers = {};
            this.currentView = 'gate';
            this.scrollToTop();
        },

        resumeFlow() {
            this.studyNotice = '';
            if (this.isCertified || this.phase === 'certified') {
                this.phase = 'certified';
                this.currentView = 'result';
                this.scheduleCertLayout();
                this.scrollToTop();
                return;
            }
            if (this.phase === 'remediation' && this.remediationQueueIds.length > 0) {
                this.showRemediationIntro = this.remediationMasteredIds.length === 0;
                this.currentView = 'remediation';
                this.loadCurrentRemediationQuestion();
                this.scrollToTop();
                return;
            }
            if (this.phase === 'exam' && this.testQuestions.length === 30) {
                const startMs = this.testStartTime ? this.testStartTime.getTime() : Date.now();
                const elapsed = Math.floor((Date.now() - startMs) / 1000);
                if (elapsed >= 1800) {
                    this.testTimer = 0;
                    this.currentView = 'test';
                    this.submitTest(true);
                    return;
                }
                this.testTimer = 1800 - elapsed;
                this.currentView = 'test';
                this.startExamTimer();
                this.scrollToTop();
                return;
            }
            if (this.isStudyComplete) {
                this.phase = 'exam_ready';
                this.currentView = 'exam_ready';
                this.scrollToTop();
                return;
            }
            this.initStudyQueueFromProgress();
            this.phase = 'study';
            this.currentView = 'study';
            this.scrollToTop();
        },

        // ===== Linear Micro-Chunked Study Mode =====
        initStudyQueueFromProgress() {
            const mastered = new Set(this.studyMasteredIds);
            const firstIncompleteIdx = this.chunks.findIndex(ch =>
                ch.questionIds.some(id => !mastered.has(id))
            );
            if (firstIncompleteIdx === -1) {
                this.studyChunkIndex = Math.max(0, this.chunks.length - 1);
                this.studyQueue = [];
                this.studyChunkComplete = false;
                this.phase = 'exam_ready';
                return;
            }
            this.studyChunkIndex = firstIncompleteIdx;
            const ch = this.chunks[firstIncompleteIdx];
            const chIdSet = new Set(ch.questionIds);
            this.chunkWrongIds = uniqueIds([...this.chunkWrongIds, ...this.studyRetryQueue], chIdSet);
            const remaining = ch.questionIds.filter(id => !mastered.has(id));
            // Push saved retry IDs (within this chunk) toward the back so learner sees fresh items first
            const retrySet = new Set(this.studyRetryQueue.filter(id => remaining.includes(id)));
            const fresh = remaining.filter(id => !retrySet.has(id));
            const retries = remaining.filter(id => retrySet.has(id));
            this.studyQueue = [...fresh, ...retries];
            this.studyChunkComplete = false;
            this.loadCurrentStudyQuestion();
        },

        loadCurrentStudyQuestion() {
            this.clearStudyCooldown();
            this.clearActiveFocus();
            this.studyAnsweredKey = null;
            this.studyLastAnswerCorrect = null;
            if (this.studyQueue.length === 0) {
                this.currentStudyShuffled = null;
                return;
            }
            const qId = this.studyQueue[0];
            const rawQ = this.questionsById[qId];
            if (!rawQ) {
                this.studyQueue.shift();
                this.loadCurrentStudyQuestion();
                return;
            }
            this.isCurrentStudyRetry = this.studyRetryQueue.includes(qId);
            this.currentStudyShuffled = shuffleQuestionOptionsForTest(rawQ);
            this.preloadUpcomingImages(this.studyQueue.slice(0, 3));
        },

        selectStudyAnswer(optionKey) {
            const q = this.currentStudyShuffled;
            if (!q || this.studyAnsweredKey !== null) return;

            this.studyAnsweredKey = optionKey;
            const isCorrect = optionKey === q.correctAnswer;
            this.studyLastAnswerCorrect = isCorrect;

            if (isCorrect) {
                if (!this.studyMasteredIds.includes(q.id)) {
                    this.studyMasteredIds = [...this.studyMasteredIds, q.id];
                }
                this.studyRetryQueue = this.studyRetryQueue.filter(id => id !== q.id);
                this.studyNextCooldownMs = 0;
            } else {
                if (!this.studyRetryQueue.includes(q.id)) {
                    this.studyRetryQueue = [...this.studyRetryQueue, q.id];
                }
                if (!this.chunkWrongIds.includes(q.id)) {
                    this.chunkWrongIds = [...this.chunkWrongIds, q.id];
                }
                this.startStudyCooldown(COOLDOWN_MS);
            }

            if (this.isStudyComplete) {
                this.phase = 'exam_ready';
            }
            this.saveLocalLearner();
            this.scheduleStudySync();
        },

        nextStudyQuestion() {
            if (this.studyAnsweredKey === null || this.studyNextCooldownMs > 0) return;

            const currentId = this.studyQueue.shift();
            if (currentId && !this.studyLastAnswerCorrect) {
                // Re-queue wrong question at the end of this chunk
                this.studyQueue.push(currentId);
            }

            if (this.studyQueue.length === 0) {
                if (this.isStudyComplete) {
                    this.studyChunkComplete = false;
                    this.phase = 'exam_ready';
                    this.currentView = 'exam_ready';
                    this.saveLocalLearner();
                    this.syncStudyToServer(true);
                    this.launchConfetti('soft');
                    this.scrollToTop();
                    return;
                }
                this.studyChunkComplete = true;
                this.currentStudyShuffled = null;
                this.studyAnsweredKey = null;
                this.studyLastAnswerCorrect = null;
                this.saveLocalLearner();
                this.syncStudyToServer(true);
                this.launchConfetti('soft');
                this.scrollToTop();
                return;
            }

            this.loadCurrentStudyQuestion();
            this.scrollToTop();
        },

        advanceToNextStudyChunk() {
            this.clearActiveFocus();
            this.studyChunkComplete = false;
            this.initStudyQueueFromProgress();
            if (this.isStudyComplete) {
                this.phase = 'exam_ready';
                this.currentView = 'exam_ready';
            }
            this.saveLocalLearner();
            this.scrollToTop();
        },

        startStudyCooldown(ms) {
            this.clearStudyCooldown();
            this.studyNextCooldownMs = ms;
            const started = Date.now();
            this.studyCooldownTimer = setInterval(() => {
                const remain = Math.max(0, ms - (Date.now() - started));
                this.studyNextCooldownMs = remain;
                if (remain <= 0) {
                    this.clearStudyCooldown();
                }
            }, 100);
        },

        clearStudyCooldown() {
            if (this.studyCooldownTimer) {
                clearInterval(this.studyCooldownTimer);
                this.studyCooldownTimer = null;
            }
            this.studyNextCooldownMs = 0;
        },

        scheduleStudySync() {
            if (this.studySyncTimeout) clearTimeout(this.studySyncTimeout);
            this.studySyncTimeout = setTimeout(() => {
                this.syncStudyToServer(false);
            }, 600);
        },

        async syncStudyToServer(immediate = false) {
            if (this.studySyncTimeout && immediate) {
                clearTimeout(this.studySyncTimeout);
                this.studySyncTimeout = null;
            }
            if (!this.learnerKey || typeof fetch !== 'function') return;

            this.syncStatus = 'syncing';
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 8000);
            try {
                const res = await fetch('/api/franchise-progress/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'sync_study',
                        learnerKey: this.learnerKey,
                        learnerName: this.learnerName.trim(),
                        storeAddress: this.storeAddress.trim(),
                        studyMasteredIds: this.studyMasteredIds,
                        studyRetryQueue: this.studyRetryQueue,
                        studyChunkIndex: this.studyChunkIndex
                    }),
                    signal: controller.signal
                });
                clearTimeout(timer);
                if (res.ok) {
                    const data = await res.json();
                    this.syncStatus = data && data.dbConfigured && data.synced ? 'synced' : 'offline';
                } else {
                    this.syncStatus = 'offline';
                }
            } catch (e) {
                clearTimeout(timer);
                this.syncStatus = 'offline';
            }
        },

        // Study Option Styling (Unified emerald-600 / red-600 + WCAG AA unselected contrast)
        getStudyOptionClass(option, q, answeredKey) {
            if (!q) return '';
            if (answeredKey === null || answeredKey === undefined) {
                return 'border-slate-200 bg-white text-slate-800 hover:border-primary/60 hover:bg-orange-50/40';
            }
            if (option.key === q.correctAnswer) {
                return 'border-emerald-600 bg-emerald-50/70 text-slate-900 font-medium';
            }
            if (option.key === answeredKey) {
                return 'border-red-600 bg-red-50/70 text-red-700 font-medium';
            }
            return 'border-slate-200 bg-white text-slate-600 opacity-75';
        },
        getStudyLetterClass(option, q, answeredKey) {
            if (!q) return '';
            if (answeredKey === null || answeredKey === undefined) {
                return 'bg-slate-100 text-slate-700 group-hover:bg-primary group-hover:text-white';
            }
            if (option.key === q.correctAnswer) {
                return 'bg-emerald-600 text-white';
            }
            if (option.key === answeredKey) {
                return 'bg-red-600 text-white';
            }
            return 'bg-slate-100 text-slate-600';
        },

        // ===== Official Exam Mode (Hard-Locked Until Study Complete) =====
        pickTest() {
            const policyQs = this.allQuestions.filter(q => String(q.id || '').startsWith('policy-') || q.sectionNo >= 9);
            const theoryQs = this.allQuestions.filter(q => String(q.id || '').startsWith('theory-'));
            const practiceQs = this.allQuestions.filter(q => String(q.id || '').startsWith('practice-'));

            let finalSet = [];
            if (policyQs.length > 0) {
                const policyCount = Math.min(TEST_SAMPLING_CONFIG.policyTarget, policyQs.length);
                const practiceCount = Math.min(TEST_SAMPLING_CONFIG.practiceTarget, practiceQs.length);
                const theoryCount = Math.max(0, TEST_SAMPLING_CONFIG.total - policyCount - practiceCount);
                finalSet = [
                    ...fisherYatesShuffle(policyQs).slice(0, policyCount),
                    ...fisherYatesShuffle(theoryQs).slice(0, theoryCount),
                    ...fisherYatesShuffle(practiceQs).slice(0, practiceCount)
                ];
            } else {
                finalSet = [
                    ...fisherYatesShuffle(theoryQs).slice(0, TEST_SAMPLING_CONFIG.fallbackTheoryTarget),
                    ...fisherYatesShuffle(practiceQs).slice(0, TEST_SAMPLING_CONFIG.fallbackPracticeTarget)
                ];
            }

            return fisherYatesShuffle(finalSet).map(q => shuffleQuestionOptionsForTest(q));
        },

        generateAttemptId() {
            if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
                return crypto.randomUUID();
            }
            return 'attempt_nq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
        },

        startTest() {
            if (!this.learnerKey || !this.learnerName.trim()) {
                this.currentView = 'gate';
                return;
            }
            if (!this.isStudyComplete) {
                this.studyNotice = `Anh chị ôn xong hết ${this.allQuestions.length} câu rồi hãy làm bài kiểm tra nhé (đã xong ${this.studyMasteredIds.length}/${this.allQuestions.length} câu).`;
                this.initStudyQueueFromProgress();
                this.phase = 'study';
                this.currentView = 'study';
                this.scrollToTop();
                return;
            }

            if (this.studySyncTimeout) {
                clearTimeout(this.studySyncTimeout);
                this.studySyncTimeout = null;
            }
            this.studyNotice = '';
            this.showUnansweredJump = false;
            this.showConfirmSubmit = false;
            this.showRemediationIntro = false;
            this.stopConfetti();
            this.testAttemptId = this.generateAttemptId();
            this.resultSaved = false;
            this.certificateDownloadFailed = false;
            this.isCertified = false;

            this.testQuestions = this.pickTest();
            this.testAnswers = {};
            this.testCurrentIndex = 0;
            this.testTimer = 1800;
            const now = new Date();
            this.testStartTime = now;
            this.testStartedAtISO = now.toISOString();
            this.resultSendingStatus = 'idle';
            this.resultErrorMessage = '';
            this.phase = 'exam';
            this.currentView = 'test';

            this.startExamTimer();
            this.preloadUpcomingImages(this.testQuestions.slice(0, 3).map(q => q.id));
            this.saveLocalLearner();
            this.syncExamStateToServer(true);
            this.scrollToTop();
        },

        startExamTimer() {
            if (this.testTimerInterval) clearInterval(this.testTimerInterval);
            this.testTimerInterval = setInterval(() => {
                if (this.currentView === 'test') {
                    const startMs = this.testStartTime ? this.testStartTime.getTime() : Date.now();
                    const elapsed = Math.floor((Date.now() - startMs) / 1000);
                    this.testTimer = 1800 - elapsed;
                    if (this.testTimer <= 0) {
                        this.testTimer = 0;
                        clearInterval(this.testTimerInterval);
                        this.testTimerInterval = null;
                        this.submitTest(true);
                    }
                }
            }, 1000);
        },

        selectTestAnswer(optionKey) {
            const q = this.currentTestQuestion;
            if (!q) return;
            this.testAnswers = { ...this.testAnswers, [q.id]: optionKey };
            this.saveLocalLearner();
            this.scheduleExamStateSync();
        },

        prevTestQuestion() {
            this.clearActiveFocus();
            this.testCurrentIndex = Math.max(0, this.testCurrentIndex - 1);
            this.preloadUpcomingImages(this.testQuestions.slice(this.testCurrentIndex, this.testCurrentIndex + 3).map(q => q.id));
            this.scrollToTop();
        },

        nextTestQuestion() {
            this.clearActiveFocus();
            if (this.testCurrentIndex < this.testQuestions.length - 1) {
                this.testCurrentIndex++;
                this.preloadUpcomingImages(this.testQuestions.slice(this.testCurrentIndex, this.testCurrentIndex + 3).map(q => q.id));
                this.scrollToTop();
            } else {
                this.showConfirmSubmit = true;
            }
        },

        jumpToTestQuestion(index) {
            if (index >= 0 && index < this.testQuestions.length) {
                this.clearActiveFocus();
                this.testCurrentIndex = index;
                this.showUnansweredJump = false;
                this.preloadUpcomingImages(this.testQuestions.slice(this.testCurrentIndex, this.testCurrentIndex + 3).map(q => q.id));
                this.scrollToTop();
            }
        },

        scheduleExamStateSync() {
            if (this.examSyncTimeout) clearTimeout(this.examSyncTimeout);
            this.examSyncTimeout = setTimeout(() => {
                this.syncExamStateToServer(false);
            }, 800);
        },

        async syncExamStateToServer(immediate = false) {
            if (this.examSyncTimeout && immediate) {
                clearTimeout(this.examSyncTimeout);
                this.examSyncTimeout = null;
            }
            const activeExamState = this.buildActiveExamSnapshot();
            if (!activeExamState || !this.learnerKey || typeof fetch !== 'function') return;

            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 8000);
            try {
                await fetch('/api/franchise-progress/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'sync_exam_state',
                        learnerKey: this.learnerKey,
                        learnerName: this.learnerName.trim(),
                        storeAddress: this.storeAddress.trim(),
                        activeExamState
                    }),
                    signal: controller.signal
                });
                clearTimeout(timer);
            } catch (e) {
                clearTimeout(timer);
            }
        },

        formatTime(sec) {
            const safe = Math.max(0, sec);
            const m = Math.floor(safe / 60);
            const s = safe % 60;
            return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        },

        async submitTest(auto = false) {
            this.showConfirmSubmit = false;
            this.showUnansweredJump = false;
            if (this.examSyncTimeout) {
                clearTimeout(this.examSyncTimeout);
                this.examSyncTimeout = null;
            }
            if (this.testTimerInterval) {
                clearInterval(this.testTimerInterval);
                this.testTimerInterval = null;
            }

            let correct = 0;
            let unanswered = 0;
            const wrong = [];
            const wrongIds = [];
            this.testQuestions.forEach((q, idx) => {
                const ans = this.testAnswers[q.id];
                if (!ans) {
                    unanswered++;
                    wrongIds.push(q.id);
                    wrong.push({ question: q, index: idx, selectedAnswer: null });
                } else if (ans === q.correctAnswer) {
                    correct++;
                } else {
                    wrongIds.push(q.id);
                    wrong.push({ question: q, index: idx, selectedAnswer: ans });
                }
            });

            const threshold = 20;
            this.resultScore = correct;
            this.resultThreshold = threshold;
            this.resultPassed = correct >= threshold;
            this.resultUnansweredCount = unanswered;
            this.resultWrongQuestions = wrong;

            const startMs = this.testStartTime ? this.testStartTime.getTime() : Date.now();
            let diffSecs = auto ? 1800 : Math.max(1, Math.round((Date.now() - startMs) / 1000));
            if (diffSecs > 1800) diffSecs = 1800;

            this.resultTimeSpent = this.formatTime(diffSecs);
            this.testStartedAtISO = new Date(startMs).toISOString();
            this.testSubmittedAtISO = new Date(startMs + diffSecs * 1000).toISOString();
            this.testDurationSeconds = diffSecs;

            const payload = {
                attemptId: this.testAttemptId,
                learnerKey: this.learnerKey,
                learnerName: this.learnerName.trim(),
                storeAddress: this.storeAddress.trim(),
                testAnswers: this.testAnswers,
                testQuestions: this.testQuestions.map(q => q.id),
                pageUrl: typeof window !== 'undefined' ? window.location.href : '',
                startedAt: this.testStartedAtISO,
                submittedAt: this.testSubmittedAtISO,
                durationSeconds: this.testDurationSeconds
            };

            this.safeSetStorage('nhuongquyen:pendingQuizResult', JSON.stringify(payload));

            // Wait for server score confirmation when possible
            const serverResult = await this.postQuizResult(payload);

            // Fail-closed: when fetch exists and server failed, do NOT certify locally
            if (typeof fetch === 'function' && !serverResult) {
                this.isCertified = false;
                this.phase = 'exam_ready';
                this.currentView = 'result';
                this.saveLocalLearner();
                this.scrollToTop();
                return;
            }

            const finalScore = serverResult && typeof serverResult.score === 'number' ? serverResult.score : correct;
            const finalWrongIds = serverResult && Array.isArray(serverResult.wrongIds) ? serverResult.wrongIds : wrongIds;
            const finalPassedFloor = serverResult && typeof serverResult.passedFloor === 'boolean'
                ? serverResult.passedFloor
                : finalScore >= threshold;

            this.resultScore = finalScore;
            this.resultPassed = finalPassedFloor;

            if (finalScore === 30 || (finalPassedFloor && finalWrongIds.length === 0)) {
                this.isCertified = true;
                this.certifiedAt = (serverResult && serverResult.certifiedAt) || this.testSubmittedAtISO;
                this.certificateCode = this.testAttemptId;
                this.phase = 'certified';
                this.currentView = 'result';
                this.saveLocalLearner();
                this.scheduleCertLayout();
                this.launchConfetti('celebrate');
                this.scrollToTop();
                return;
            }

            if (finalPassedFloor && finalWrongIds.length > 0) {
                this.isCertified = false;
                this.phase = 'remediation';
                this.showRemediationIntro = true;
                this.remediationWrongIds = [...finalWrongIds];
                this.remediationQueueIds = [...finalWrongIds];
                this.remediationMasteredIds = [];
                this.remediationAnswers = {};
                this.remediationError = '';
                this.currentView = 'remediation';
                this.loadCurrentRemediationQuestion();
                this.saveLocalLearner();
                this.syncExamStateToServer(true);
                this.launchConfetti('soft');
                this.scrollToTop();
                return;
            }

            // Below 20/30 -> show score + wrong review + retake fresh 30-Q exam
            this.isCertified = false;
            this.phase = 'exam_ready';
            this.currentView = 'result';
            this.saveLocalLearner();
            this.scrollToTop();
        },

        clearPendingQuizIfMatches(attemptId) {
            try {
                const pendingStr = this.safeGetStorage('nhuongquyen:pendingQuizResult');
                if (!pendingStr) return;
                const parsed = JSON.parse(pendingStr);
                if (!attemptId || (parsed && parsed.attemptId === attemptId)) {
                    this.safeRemoveStorage('nhuongquyen:pendingQuizResult');
                }
            } catch (e) {
                this.safeRemoveStorage('nhuongquyen:pendingQuizResult');
            }
        },

        async postQuizResult(overridePayload = null) {
            let payload = overridePayload;
            if (!payload) {
                try {
                    const pendingStr = this.safeGetStorage('nhuongquyen:pendingQuizResult');
                    if (pendingStr) payload = JSON.parse(pendingStr);
                } catch (e) {}
            }
            if (!payload || typeof fetch !== 'function') {
                return null;
            }

            while (this._submittingAttemptPromise) {
                if (this._submittingAttemptId === payload.attemptId) {
                    return await this._submittingAttemptPromise;
                }
                await this._submittingAttemptPromise.catch(() => null);
            }

            const isCurrentAttempt = () => !this.testAttemptId || this.testAttemptId === payload.attemptId;

            const runSubmit = (async () => {
                this.isSubmittingResult = true;
                this._submittingAttemptId = payload.attemptId;
                if (isCurrentAttempt()) this.resultSendingStatus = 'sending';

                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 10000);
                try {
                    const res = await fetch('/api/franchise-quiz-result/', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                        signal: controller.signal
                    });
                    clearTimeout(timer);
                    const data = await res.json().catch(() => null);
                    const isSyncedOk = Boolean(res.ok && data && data.ok && data.dbSynced !== false);

                    if (isSyncedOk) {
                        this.clearPendingQuizIfMatches(payload.attemptId);
                        if (isCurrentAttempt()) {
                            this.resultSendingStatus = 'success';
                            this.resultSaved = true;
                            this.resultAutoRetryAttempt = 0;
                            if (typeof data.score === 'number') this.resultScore = data.score;
                            if (typeof data.passedFloor === 'boolean') this.resultPassed = data.passedFloor;
                            if (data.certified === true && this.currentView === 'result' && !this.isCertified) {
                                this.isCertified = true;
                                this.certifiedAt = data.certifiedAt || new Date().toISOString();
                                this.certificateCode = payload.attemptId;
                                this.phase = 'certified';
                                this.saveLocalLearner();
                                this.scheduleCertLayout();
                                this.launchConfetti('celebrate');
                            } else if (
                                data.passedFloor === true &&
                                Array.isArray(data.wrongIds) &&
                                data.wrongIds.length > 0 &&
                                this.currentView === 'result' &&
                                !this.isCertified
                            ) {
                                this.phase = 'remediation';
                                this.showRemediationIntro = true;
                                this.remediationWrongIds = [...data.wrongIds];
                                this.remediationQueueIds = [...data.wrongIds];
                                this.remediationMasteredIds = [];
                                this.remediationAnswers = {};
                                this.remediationError = '';
                                this.currentView = 'remediation';
                                this.loadCurrentRemediationQuestion();
                                this.saveLocalLearner();
                                this.syncExamStateToServer(true);
                                this.launchConfetti('soft');
                            }
                        }
                        return data;
                    }

                    if (res.status === 400 || res.status === 403 || res.status === 409) {
                        this.clearPendingQuizIfMatches(payload.attemptId);
                    }
                    if (isCurrentAttempt()) {
                        this.resultSendingStatus = 'error';
                        this.resultErrorMessage = (data && data.error) || 'Chưa lưu được kết quả do mạng yếu.';
                    }
                    return null;
                } catch (err) {
                    clearTimeout(timer);
                    if (isCurrentAttempt()) {
                        this.resultSendingStatus = 'error';
                        this.resultErrorMessage = 'Mạng đang chập chờn, chưa gửi được kết quả.';
                    }
                    return null;
                } finally {
                    this.isSubmittingResult = false;
                    this._submittingAttemptId = null;
                }
            })();

            this._submittingAttemptPromise = runSubmit;
            try {
                return await runSubmit;
            } finally {
                if (this._submittingAttemptPromise === runSubmit) {
                    this._submittingAttemptPromise = null;
                }
            }
        },

        // ===== Mandatory Remediation Loop (20..29/30 -> Fix 100% Wrong -> Certificate) =====
        startRemediationQuestions() {
            this.clearActiveFocus();
            this.showRemediationIntro = false;
            if (!this.currentRemediationShuffled && this.remediationQueueIds.length > 0) {
                this.loadCurrentRemediationQuestion();
            }
            this.scrollToTop();
        },

        loadCurrentRemediationQuestion() {
            this.clearRemediationCooldown();
            this.clearActiveFocus();
            this.remediationAnsweredKey = null;
            this.remediationLastAnswerCorrect = null;
            this.remediationError = '';
            if (this.remediationQueueIds.length === 0) {
                this.currentRemediationShuffled = null;
                return;
            }
            const qId = this.remediationQueueIds[0];
            const rawQ = this.questionsById[qId];
            if (!rawQ) {
                this.remediationQueueIds.shift();
                this.loadCurrentRemediationQuestion();
                return;
            }
            this.currentRemediationShuffled = shuffleQuestionOptionsForTest(rawQ);
            this.preloadUpcomingImages(this.remediationQueueIds.slice(0, 3));
        },

        selectRemediationAnswer(optionKey) {
            const q = this.currentRemediationShuffled;
            if (!q || this.remediationAnsweredKey !== null) return;

            this.remediationAnsweredKey = optionKey;
            const isCorrect = optionKey === q.correctAnswer;
            this.remediationLastAnswerCorrect = isCorrect;

            if (isCorrect) {
                this.remediationAnswers = { ...this.remediationAnswers, [q.id]: optionKey };
                if (!this.remediationMasteredIds.includes(q.id)) {
                    this.remediationMasteredIds = [...this.remediationMasteredIds, q.id];
                }
                this.remediationNextCooldownMs = 0;
                this.syncExamStateToServer(false);
            } else {
                this.startRemediationCooldown(COOLDOWN_MS);
            }
            this.saveLocalLearner();
        },

        async nextRemediationQuestion() {
            if (this.remediationAnsweredKey === null || this.remediationNextCooldownMs > 0) return;

            const currentId = this.remediationQueueIds.shift();
            if (currentId && !this.remediationLastAnswerCorrect) {
                this.remediationQueueIds.push(currentId);
            }

            if (this.remediationQueueIds.length === 0) {
                await this.finalizeRemediationCertification();
                return;
            }

            this.loadCurrentRemediationQuestion();
            this.saveLocalLearner();
            this.syncExamStateToServer(true);
            this.scrollToTop();
        },

        async finalizeRemediationCertification() {
            if (this.remediationSubmitting) return;
            this.remediationSubmitting = true;
            this.remediationError = '';

            if (typeof fetch === 'function') {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 10000);
                try {
                    const res = await fetch('/api/franchise-progress/', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            action: 'complete_remediation',
                            learnerKey: this.learnerKey,
                            attemptId: this.testAttemptId,
                            learnerName: this.learnerName.trim(),
                            storeAddress: this.storeAddress.trim(),
                            wrongIds: this.remediationWrongIds,
                            remediationAnswers: this.remediationAnswers
                        }),
                        signal: controller.signal
                    });
                    clearTimeout(timer);
                    const data = await res.json().catch(() => null);
                    if (res.ok && data && data.ok && data.certified) {
                        if (data.synced === false) {
                            this.remediationError = 'Chưa lưu được chứng nhận do mạng yếu. Anh chị bấm thử lại nhé.';
                            this.remediationSubmitting = false;
                            return;
                        }
                        this.isCertified = true;
                        this.certifiedAt = data.certifiedAt || new Date().toISOString();
                        this.certificateCode = data.certificateCode || this.testAttemptId;
                        this.phase = 'certified';
                        this.showRemediationIntro = false;
                        this.currentView = 'result';
                        this.saveLocalLearner();
                        this.remediationSubmitting = false;
                        this.scheduleCertLayout();
                        this.launchConfetti('celebrate');
                        this.scrollToTop();
                        return;
                    }
                    if (res.ok && data && Array.isArray(data.remainingWrongIds) && data.remainingWrongIds.length > 0) {
                        this.remediationQueueIds = [...data.remainingWrongIds];
                        this.remediationMasteredIds = this.remediationMasteredIds.filter(
                            id => !data.remainingWrongIds.includes(id)
                        );
                        this.loadCurrentRemediationQuestion();
                        this.remediationError = 'Vẫn còn câu chưa đúng, anh chị chọn lại nhé.';
                        this.remediationSubmitting = false;
                        return;
                    }
                    if (!res.ok) {
                        this.remediationError = (data && data.error) || 'Mạng đang chập chờn, chưa cấp chứng nhận được. Anh chị bấm thử lại nhé.';
                        this.remediationSubmitting = false;
                        return;
                    }
                    // Fail-closed: never issue local-only certification when fetch is active
                    this.remediationError = 'Mạng đang chập chờn, chưa cấp chứng nhận được. Anh chị bấm thử lại nhé.';
                    this.remediationSubmitting = false;
                    return;
                } catch (e) {
                    clearTimeout(timer);
                    this.remediationError = 'Mạng bị gián đoạn. Anh chị kiểm tra lại sóng rồi bấm thử lại nhé.';
                    this.remediationSubmitting = false;
                    return;
                }
            }

            // Local-only fallback when Supabase is not configured yet
            const allFixed = this.remediationWrongIds.every(qId => {
                const q = this.questionsById[qId];
                return q && this.remediationAnswers[qId] === q.correctAnswer;
            });
            if (!allFixed) {
                this.remediationQueueIds = this.remediationWrongIds.filter(qId => {
                    const q = this.questionsById[qId];
                    return !q || this.remediationAnswers[qId] !== q.correctAnswer;
                });
                this.loadCurrentRemediationQuestion();
                this.remediationSubmitting = false;
                return;
            }

            this.isCertified = true;
            this.certifiedAt = new Date().toISOString();
            this.certificateCode = this.testAttemptId;
            this.phase = 'certified';
            this.showRemediationIntro = false;
            this.currentView = 'result';
            this.saveLocalLearner();
            this.remediationSubmitting = false;
            this.scheduleCertLayout();
            this.launchConfetti('celebrate');
            this.scrollToTop();
        },

        startRemediationCooldown(ms) {
            this.clearRemediationCooldown();
            this.remediationNextCooldownMs = ms;
            const started = Date.now();
            this.remediationCooldownTimer = setInterval(() => {
                const remain = Math.max(0, ms - (Date.now() - started));
                this.remediationNextCooldownMs = remain;
                if (remain <= 0) {
                    this.clearRemediationCooldown();
                }
            }, 100);
        },

        clearRemediationCooldown() {
            if (this.remediationCooldownTimer) {
                clearInterval(this.remediationCooldownTimer);
                this.remediationCooldownTimer = null;
            }
            this.remediationNextCooldownMs = 0;
        },

        clearTimers() {
            this.clearStudyCooldown();
            this.clearRemediationCooldown();
            if (this.testTimerInterval) {
                clearInterval(this.testTimerInterval);
                this.testTimerInterval = null;
            }
            if (this.studySyncTimeout) {
                clearTimeout(this.studySyncTimeout);
                this.studySyncTimeout = null;
            }
            if (this.examSyncTimeout) {
                clearTimeout(this.examSyncTimeout);
                this.examSyncTimeout = null;
            }
            this.stopConfetti();
            if (this.certResizeObserver) {
                this.certResizeObserver.disconnect();
                this.certResizeObserver = null;
            }
        },

        handleKeydown(e) {
            if (!e) return;
            const tag = e.target && e.target.tagName ? String(e.target.tagName).toUpperCase() : '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (this.showGuide || this.showRoadmap || this.showConfirmSubmit || this.lightboxImage) return;

            const key = String(e.key || '').toLowerCase();
            const mapKeyToIdx = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };

            if (this.currentView === 'study' && !this.studyChunkComplete && this.currentStudyShuffled) {
                if (this.studyAnsweredKey === null && key in mapKeyToIdx) {
                    const opt = this.currentStudyShuffled.options[mapKeyToIdx[key]];
                    if (opt) {
                        e.preventDefault();
                        this.selectStudyAnswer(opt.key);
                    }
                } else if ((key === 'enter' || key === ' ') && this.studyAnsweredKey !== null && this.studyNextCooldownMs <= 0) {
                    e.preventDefault();
                    this.nextStudyQuestion();
                }
                return;
            }

            if (this.currentView === 'remediation' && !this.showRemediationIntro && this.currentRemediationShuffled) {
                if (this.remediationAnsweredKey === null && key in mapKeyToIdx) {
                    const opt = this.currentRemediationShuffled.options[mapKeyToIdx[key]];
                    if (opt) {
                        e.preventDefault();
                        this.selectRemediationAnswer(opt.key);
                    }
                } else if ((key === 'enter' || key === ' ') && this.remediationAnsweredKey !== null && this.remediationNextCooldownMs <= 0 && !this.remediationSubmitting) {
                    e.preventDefault();
                    this.nextRemediationQuestion();
                }
                return;
            }

            if (this.currentView === 'test' && this.currentTestQuestion) {
                if (key in mapKeyToIdx) {
                    const opt = this.currentTestQuestion.options[mapKeyToIdx[key]];
                    if (opt) {
                        e.preventDefault();
                        this.selectTestAnswer(opt.key);
                    }
                } else if (key === 'arrowright') {
                    e.preventDefault();
                    this.nextTestQuestion();
                } else if (key === 'arrowleft') {
                    e.preventDefault();
                    this.prevTestQuestion();
                }
            }
        },

        // ===== Utility / Media / Certificate =====
        stopConfetti() {
            if (this.confettiRafId !== null && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(this.confettiRafId);
            }
            this.confettiRafId = null;
            if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
                const existing = document.getElementById('confetti-overlay');
                if (existing && existing.parentElement) {
                    existing.parentElement.removeChild(existing);
                }
            }
        },

        launchConfetti(mode = 'soft') {
            if (typeof window === 'undefined' || typeof document === 'undefined' || typeof requestAnimationFrame !== 'function') {
                return;
            }
            if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                return;
            }
            this.stopConfetti();

            const w = window.innerWidth || 1280;
            const h = window.innerHeight || 800;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);

            const canvas = document.createElement('canvas');
            canvas.id = 'confetti-overlay';
            canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:5;';
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            document.body.appendChild(canvas);

            const ctx = canvas.getContext('2d');
            if (!ctx) {
                this.stopConfetti();
                return;
            }
            ctx.scale(dpr, dpr);

            const colors = ['#E07412', '#F59E0B', '#10B981', '#FBBF24', '#FB923C', '#FDE68A'];
            const particles = [];

            const addBurst = (originX, originY, count, baseAngle, spread, minSpeed, maxSpeed) => {
                for (let i = 0; i < count; i++) {
                    const angle = baseAngle + (Math.random() - 0.5) * spread;
                    const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
                    const vx = Math.cos(angle) * speed;
                    const vy = Math.sin(angle) * speed;
                    const pre = Math.random() * 4.5;
                    particles.push({
                        x: originX + vx * pre,
                        y: originY + vy * pre,
                        vx,
                        vy,
                        w: 6 + Math.random() * 5,
                        h: 3.5 + Math.random() * 4,
                        color: colors[Math.floor(Math.random() * colors.length)],
                        rot: Math.random() * Math.PI * 2,
                        vrot: (Math.random() - 0.5) * 0.28,
                        tilt: Math.random() * Math.PI * 2,
                        vtilt: 0.08 + Math.random() * 0.14,
                        wobble: Math.random() * Math.PI * 2
                    });
                }
            };

            const isCelebrate = mode === 'celebrate';
            const duration = isCelebrate ? 2800 : 2000;
            const fadeMs = isCelebrate ? 700 : 600;

            if (isCelebrate) {
                addBurst(w * 0.08, h * 0.72, 38, -Math.PI * 0.32, 0.9, 11, 20);
                addBurst(w * 0.92, h * 0.72, 38, -Math.PI * 0.68, 0.9, 11, 20);
                for (let i = 0; i < 24; i++) {
                    addBurst(w * (0.12 + Math.random() * 0.76), h * 0.06, 1, Math.PI * 0.5, 0.8, 3, 8);
                }
            } else {
                addBurst(w * 0.14, h * 0.38, 24, -Math.PI * 0.25, 0.9, 6, 13);
                addBurst(w * 0.86, h * 0.38, 24, -Math.PI * 0.75, 0.9, 6, 13);
            }

            const start = Date.now();
            const tick = () => {
                const elapsed = Date.now() - start;
                if (elapsed >= duration || !canvas.parentElement) {
                    this.stopConfetti();
                    return;
                }
                ctx.clearRect(0, 0, w, h);
                const alpha = elapsed > duration - fadeMs
                    ? Math.max(0, (duration - elapsed) / fadeMs)
                    : 1;
                ctx.globalAlpha = alpha;

                for (let i = 0; i < particles.length; i++) {
                    const p = particles[i];
                    p.vx *= 0.985;
                    p.vy = p.vy * 0.985 + 0.34;
                    p.wobble += 0.12;
                    p.x += p.vx + Math.sin(p.wobble) * 0.8;
                    p.y += p.vy;
                    p.rot += p.vrot;
                    p.tilt += p.vtilt;

                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.fillStyle = p.color;
                    const scaleY = Math.max(0.22, Math.abs(Math.cos(p.tilt)));
                    ctx.fillRect(-p.w / 2, (-p.h * scaleY) / 2, p.w, p.h * scaleY);
                    ctx.restore();
                }

                this.confettiRafId = requestAnimationFrame(tick);
            };
            this.confettiRafId = requestAnimationFrame(tick);
        },

        clearActiveFocus() {
            if (typeof document !== 'undefined' && document.activeElement && document.activeElement.tagName === 'BUTTON' && typeof document.activeElement.blur === 'function') {
                document.activeElement.blur();
            }
        },

        scrollToTop() {
            if (typeof this.$nextTick === 'function') {
                this.$nextTick(() => {
                    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                });
            }
        },

        preloadUpcomingImages(questionIds) {
            if (typeof Image === 'undefined' || !Array.isArray(questionIds)) return;
            questionIds.slice(0, 3).forEach(id => {
                const q = this.questionsById[id];
                if (q && q.image && !this.preloadedImages[q.image]) {
                    this.preloadedImages[q.image] = true;
                    const img = new Image();
                    img.src = q.image;
                }
            });
        },

        openImageLightbox(src) {
            if (!src) return;
            this.lightboxLoading = true;
            this.lightboxImage = src;
        },

        closeImageLightbox() {
            this.lightboxImage = null;
            this.lightboxLoading = false;
        },

        handleImageError(e) {
            if (e && e.target) {
                e.target.style.display = 'none';
                if (e.target.parentElement) {
                    e.target.parentElement.style.display = 'none';
                }
            }
        },

        applyCertFontFitNow() {
            if (typeof document === 'undefined') return false;
            const nameEl = document.getElementById('certificate-name');
            const addrEl = document.getElementById('certificate-address');
            if (!nameEl) return false;
            if (nameEl.scrollWidth === 0) return false;

            const MAX_WIDTH = 900;
            const nameSizes = [54, 48, 44, 40, 36];
            nameEl.style.whiteSpace = 'nowrap';
            nameEl.style.lineHeight = '1.34';
            let fitted = false;
            for (const size of nameSizes) {
                nameEl.style.fontSize = `${size}px`;
                if (nameEl.scrollWidth <= MAX_WIDTH) {
                    fitted = true;
                    break;
                }
            }
            if (!fitted) {
                nameEl.style.fontSize = '38px';
                nameEl.style.whiteSpace = 'normal';
                nameEl.style.lineHeight = '1.36';
            }

            if (addrEl && addrEl.scrollWidth > 0) {
                const addrSizes = [19, 17, 15];
                addrEl.style.whiteSpace = 'nowrap';
                addrEl.style.lineHeight = '1.45';
                let addrFitted = false;
                for (const size of addrSizes) {
                    addrEl.style.fontSize = `${size}px`;
                    if (addrEl.scrollWidth <= MAX_WIDTH) {
                        addrFitted = true;
                        break;
                    }
                }
                if (!addrFitted) {
                    addrEl.style.fontSize = '15px';
                    addrEl.style.whiteSpace = 'normal';
                    addrEl.style.lineHeight = '1.35';
                }
            }
            return true;
        },

        updateCertScale() {
            if (typeof document === 'undefined') return;
            const wrapper = document.getElementById('certificate-scale-wrapper');
            const parent = wrapper && wrapper.parentElement ? wrapper.parentElement : null;
            const vw = (typeof window !== 'undefined' && window.innerWidth) || 1000;
            const vh = (typeof window !== 'undefined' && window.innerHeight) || 900;
            const fallbackWidth = Math.min(vw - 32, 1000);
            const rawWidth = (parent && parent.clientWidth > 0) ? parent.clientWidth : fallbackWidth;
            const availableWidth = Math.max(240, rawWidth - 16);
            const widthScale = availableWidth / 1131;
            const maxHeightScale = vw >= 640 ? Math.max(0.55, (vh - 210) / 800) : 1;
            this.certScale = Math.min(widthScale, maxHeightScale, 1);
        },

        attachCertResizeObserver() {
            if (typeof document === 'undefined' || typeof ResizeObserver === 'undefined') return;
            const wrapper = document.getElementById('certificate-scale-wrapper');
            const parent = wrapper && wrapper.parentElement ? wrapper.parentElement : null;
            if (!parent) return;
            if (this.certResizeObserver) {
                this.certResizeObserver.disconnect();
                this.certResizeObserver = null;
            }
            this.certResizeObserver = new ResizeObserver(() => {
                if (typeof requestAnimationFrame === 'function') {
                    requestAnimationFrame(() => this.updateCertScale());
                } else {
                    this.updateCertScale();
                }
            });
            this.certResizeObserver.observe(parent);
        },

        scheduleCertLayout() {
            this.updateCertScale();
            this.attachCertResizeObserver();
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => {
                    this.updateCertScale();
                    this.applyCertFontFitNow();
                });
            }
            if (typeof this.$nextTick === 'function') {
                this.$nextTick(() => {
                    this.updateCertScale();
                    this.applyCertFontFitNow();
                });
            }
            [0, 80, 220, 600].forEach(delay => {
                setTimeout(() => {
                    this.updateCertScale();
                    this.applyCertFontFitNow();
                    this.attachCertResizeObserver();
                }, delay);
            });
            if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
                document.fonts.ready.then(() => {
                    this.updateCertScale();
                    this.applyCertFontFitNow();
                });
            }
        },

        adjustCertLayout(retryCount = 0) {
            if (typeof this.$nextTick !== 'function') return;
            this.$nextTick(() => {
                if (!this.applyCertFontFitNow() && retryCount < 10) {
                    setTimeout(() => this.adjustCertLayout(retryCount + 1), 50);
                }
            });
        },

        async downloadCertificate() {
            if (this.downloadingCertificate) return;
            this.stopConfetti();
            this.downloadingCertificate = true;
            this.certificateDownloadFailed = false;

            try {
                if (typeof html2canvas === 'undefined') {
                    throw new Error('html2canvas is not loaded');
                }
                const element = document.getElementById('certificate-print-area');
                const scaleWrapper = document.getElementById('certificate-scale-wrapper');
                if (!element || !scaleWrapper) {
                    throw new Error('Certificate elements not found');
                }
                const originalTransform = scaleWrapper.style.transform;
                const originalMarginBottom = scaleWrapper.style.marginBottom;
                scaleWrapper.style.transform = 'none';
                scaleWrapper.style.marginBottom = '0px';
                void scaleWrapper.offsetHeight;
                this.applyCertFontFitNow();
                void element.offsetHeight;

                const canvas = await html2canvas(element, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: '#FCF9F2',
                    logging: false
                });

                scaleWrapper.style.transform = originalTransform;
                scaleWrapper.style.marginBottom = originalMarginBottom;

                const link = document.createElement('a');
                link.download = `chung-nhan-${this.formattedCertificateCode}.png`;
                link.href = canvas.toDataURL('image/png');
                link.click();
            } catch (err) {
                console.error('Error generating certificate image:', err);
                this.certificateDownloadFailed = true;
                alert('Chưa lưu ảnh về máy được. Hệ thống sẽ mở mục In để anh chị lưu chứng nhận nhé.');
                window.print();
            } finally {
                this.downloadingCertificate = false;
            }
        }
    };
}

if (typeof window !== 'undefined') {
    window.app = app;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { app };
}
