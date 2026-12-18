function app() {
    const DATASET_VERSION = 'franchise-v1.0';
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
                sectionName: (q.sectionName && q.sectionNo >= 9) ? q.sectionName : (FRANCHISE_SECTION_TITLES[secNo - 1] || "Chính sách & Quy định Hợp tác – Vận hành")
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
        const shuffled = fisherYatesShuffle(q.options.map(opt => ({ ...opt })));
        const oldToNew = {};
        shuffled.forEach((opt, idx) => {
            oldToNew[String(opt.key || '').toLowerCase()] = DISPLAY_KEYS[idx];
        });
        const mappedOptions = shuffled.map((opt, idx) => {
            const displayKey = DISPLAY_KEYS[idx];
            let text = String(opt.text || '');
            const isAllAbove = /^(?:tất\s+cả|cả\s+(?:ba|3))\b/i.test(text) && !/đều\s+sai/i.test(text);
            if (isAllAbove) {
                if (idx < 3 && !/\bcòn\s+lại\b/i.test(text)) {
                    text = text.replace(/\btrên\b/i, 'còn lại');
                }
            } else {
                const combMatch = text.match(/^(đáp\s+án|cả(?:\s+hai|\s+2)?(?:\s+ý)?)\s*([a-d])(\)?)\s*(và|&)\s*([a-d])(\)?)(.*)$/i);
                if (combMatch) {
                    const r1 = oldToNew[combMatch[2].toLowerCase()] || combMatch[2].toLowerCase();
                    const r2 = oldToNew[combMatch[5].toLowerCase()] || combMatch[5].toLowerCase();
                    const [n1, n2] = [r1, r2].sort();
                    text = `${combMatch[1]} ${n1}${combMatch[3]} ${combMatch[4]} ${n2}${combMatch[6]}${combMatch[7]}`;
                }
            }
            return {
                ...opt,
                key: opt.key,
                displayKey,
                text
            };
        });
        return { ...q, options: mappedOptions };
    }
    return {
        // App State
        currentView: 'gate', // 'gate', 'study', 'test', 'result'
        showGuide: false,
        lightboxImage: null,
        showConfirmSubmit: false,
        
        // Learner State
        learnerName: '',
        storeAddress: '', // Địa chỉ điểm bán
        
        // Questions Data
        allQuestions: [],
        sections: [], // { no, title, total, answered, progress, questions }
        
        // Study Mode State
        activeSectionIndex: 0,
        studyIndex: 0,
        studyProgress: {}, // maps question ID to selected answer key
        
        // Test Mode State
        testQuestions: [], // 30 selected questions
        testAnswers: {}, // maps question ID to selected answer key
        testCurrentIndex: 0,
        testTimer: 1800, // 30 minutes in seconds
        testTimerInterval: null,
        testStartTime: null,
        testAttemptId: '',
        
        // Result State
        resultScore: 0,
        resultPassed: false,
        resultThreshold: 20, // 20/30 correct answers to pass
        resultTimeSpent: '',
        resultWrongQuestions: [], // questions answered incorrectly in test
        resultUnansweredCount: 0,
        resultSendingStatus: 'idle', // 'idle', 'sending', 'success', 'error'
        resultErrorMessage: '',
        isSubmittingResult: false,
        
        // Feedback State & Micro-interactions
        feedbackTexts: {}, // maps question ID to text
        feedbackStatuses: {}, // maps question ID to 'idle', 'sending', 'success', 'error'
        showUnsentGuard: false,
        pendingNavigationFn: null,
        showSuccessOverlay: false,
        isGuardSubmitting: false,
        guardErrorText: '',
        previouslyFocusedElement: null,
        successOverlayTimer: null,
        downloadingCertificate: false,
        resultSaved: false,
        certificateDownloadFailed: false,
        
        // Init
        init() {
            // Load questions from window.HOINHAP_QUESTIONS
            const rawQuestions = window.HOINHAP_QUESTIONS || [];
            
            // Map questions dynamically by prefix/sectionNo (supports Section 9 policy-*)
            this.allQuestions = rawQuestions.map((q, index) => {
                const resolved = resolveFranchiseSection(q, index);
                return {
                    ...q,
                    sectionNo: resolved.sectionNo,
                    sectionName: resolved.sectionName
                };
            });

            // Preload question images in the background for instant rendering
            this.allQuestions.forEach(q => {
                if (q.image) {
                    const img = new Image();
                    img.src = q.image;
                }
            });
            
            // Load learner info from localStorage
            this.learnerName = localStorage.getItem('nhuongquyen:learnerName') || '';
            this.storeAddress = localStorage.getItem('nhuongquyen:storeAddress') || '';
            
            // Check dataset version in localStorage
            const savedVersion = localStorage.getItem('nhuongquyen:datasetVersion');
            if (savedVersion !== DATASET_VERSION) {
                localStorage.removeItem('nhuongquyen:studyProgress');
                localStorage.removeItem('nhuongquyen:lastResult');
                localStorage.setItem('nhuongquyen:datasetVersion', DATASET_VERSION);
                this.studyProgress = {};
            } else {
                // Load study progress from localStorage
                try {
                    const savedProgress = localStorage.getItem('nhuongquyen:studyProgress');
                    if (savedProgress) {
                        this.studyProgress = JSON.parse(savedProgress);
                    }
                } catch (e) {
                    console.error('Failed to parse study progress', e);
                }
            }
            
            // Initialize sections list
            this.updateSections();
            
            // Auto-select first section if available
            if (this.sections.length > 0) {
                this.activeSectionIndex = 0;
            }

            // Auto-resend pending quiz result if browser closed/refreshed after error
            try {
                const rawPending = localStorage.getItem('nhuongquyen:pendingQuizResult');
                if (rawPending) {
                    const pendingPayload = JSON.parse(rawPending);
                    if (pendingPayload && pendingPayload.attemptId) {
                        this.postQuizResult(pendingPayload).catch(() => {});
                    }
                }
            } catch (e) {}
            
            // Watch changes to adjust certificate text sizes
            this.$watch('learnerName', () => this.adjustCertLayout());
            this.$watch('storeAddress', () => this.adjustCertLayout());
            this.$watch('currentView', (view) => {
                if (view === 'result') {
                    const delays = [50, 150, 300, 600, 1000, 2000];
                    delays.forEach(delay => {
                        setTimeout(() => this.adjustCertLayout(), delay);
                    });
                    if (document.fonts) {
                        document.fonts.ready.then(() => {
                            this.adjustCertLayout();
                        });
                    }
                }
            });

            // Set initialization flag and hide fallback UI
            window.alpineInitialized = true;
            document.documentElement.classList.add('alpine-ready');
            const fallbackEl = document.getElementById('app-fallback');
            if (fallbackEl) {
                fallbackEl.style.display = 'none';
            }
        },

        // Helper: Shuffle array (unbiased Fisher-Yates)
        shuffle(arr) {
            return fisherYatesShuffle(arr);
        },

        // Update Sections list progress
        updateSections() {
            const map = new Map();
            this.allQuestions.forEach(q => {
                if (!map.has(q.sectionNo)) {
                    map.set(q.sectionNo, {
                        no: q.sectionNo,
                        title: FRANCHISE_SECTION_TITLES[q.sectionNo - 1] || q.sectionName,
                        questions: []
                    });
                }
                map.get(q.sectionNo).questions.push(q);
            });
            
            this.sections = [...map.values()]
                .sort((a, b) => a.no - b.no)
                .map(sec => {
                    const total = sec.questions.length;
                    const answered = sec.questions.filter(q => this.studyProgress[q.id] !== undefined).length;
                    const progress = total > 0 ? Math.round((answered / total) * 100) : 0;
                    return {
                        ...sec,
                        total,
                        answered,
                        progress
                    };
                });
        },

        // Helper: Check if question has unsent non-empty feedback
        hasUnsentFeedback(qId) {
            if (!qId) return false;
            const currentText = (this.feedbackTexts[qId] || '').trim();
            return currentText.length > 0;
        },

        getCurrentActiveQuestion() {
            if (this.currentView === 'study') return this.currentStudyQuestion;
            if (this.currentView === 'test') return this.currentTestQuestion;
            return null;
        },

        guardNavigation(targetFn) {
            const currentQ = this.getCurrentActiveQuestion();
            if (currentQ && this.hasUnsentFeedback(currentQ.id)) {
                this.previouslyFocusedElement = document.activeElement;
                this.pendingNavigationFn = targetFn;
                this.guardErrorText = '';
                this.showUnsentGuard = true;
                return;
            }
            if (typeof targetFn === 'function') {
                targetFn();
            }
        },

        cancelGuard() {
            if (this.isGuardSubmitting || this.showSuccessOverlay) return;
            this.showUnsentGuard = false;
            this.guardErrorText = '';
            this.pendingNavigationFn = null;
            if (this.previouslyFocusedElement && typeof this.previouslyFocusedElement.focus === 'function' && document.body.contains(this.previouslyFocusedElement)) {
                this.previouslyFocusedElement.focus();
            }
            this.previouslyFocusedElement = null;
        },

        confirmDiscardGuard() {
            if (this.isGuardSubmitting || this.showSuccessOverlay) return;
            const fn = this.pendingNavigationFn;
            this.showUnsentGuard = false;
            this.guardErrorText = '';
            this.pendingNavigationFn = null;
            this.previouslyFocusedElement = null;
            if (typeof fn === 'function') {
                fn();
                this.focusActiveQuestionTarget();
            }
        },

        async confirmSendGuard() {
            if (this.isGuardSubmitting) return;
            const currentQ = this.getCurrentActiveQuestion();
            if (!currentQ) return;

            this.isGuardSubmitting = true;
            this.guardErrorText = '';
            const mode = this.currentView === 'test' ? 'test' : 'practice';

            try {
                await this.submitFeedback(currentQ, mode, { fromGuard: true });
            } finally {
                this.isGuardSubmitting = false;
            }
        },

        handleGuardTab(e) {
            if (!this.showUnsentGuard) return;
            const focusables = [this.$refs.guardDiscardBtn, this.$refs.guardSendBtn].filter(Boolean);
            if (focusables.length === 0) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];

            if (e.shiftKey) {
                if (document.activeElement === first || !focusables.includes(document.activeElement)) {
                    e.preventDefault();
                    last.focus();
                }
            } else {
                if (document.activeElement === last || !focusables.includes(document.activeElement)) {
                    e.preventDefault();
                    first.focus();
                }
            }
        },

        scrollToTopOrActiveQuestion() {
            this.$nextTick(() => {
                requestAnimationFrame(() => {
                    if (this.currentView === 'result' || this.currentView === 'gate') {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                        return;
                    }

                    let targetEl = null;
                    if (this.currentView === 'study') {
                        targetEl = this.$refs.practiceQuestionCard || document.getElementById('practice-question-card') || this.$refs.practiceQuestionHeading || document.getElementById('practice-question-heading');
                    } else if (this.currentView === 'test') {
                        targetEl = this.$refs.testQuestionCard || document.getElementById('test-question-card') || this.$refs.testQuestionHeading || document.getElementById('test-question-heading');
                    }
                    
                    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
                        const rect = targetEl.getBoundingClientRect();
                        const isMobile = window.innerWidth < 640;
                        const headerOffset = isMobile ? 78 : 94;
                        const elementPosition = rect.top + window.pageYOffset;
                        const offsetPosition = Math.max(0, elementPosition - headerOffset);
                        window.scrollTo({
                            top: offsetPosition,
                            behavior: 'smooth'
                        });
                    } else {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                });
            });
        },

        focusActiveQuestionTarget() {
            this.scrollToTopOrActiveQuestion();
        },

        // Study Mode: select section
        selectSection(index) {
            this.guardNavigation(() => {
                this.activeSectionIndex = index;
                this.studyIndex = 0;
                this.scrollToTopOrActiveQuestion();
            });
        },

        // Study Mode: get current question
        get currentStudyQuestion() {
            const sec = this.sections[this.activeSectionIndex];
            if (!sec || !sec.questions) return null;
            return sec.questions[this.studyIndex];
        },

        // Study Mode: select answer
        selectStudyAnswer(optionKey) {
            const q = this.currentStudyQuestion;
            if (!q || this.studyProgress[q.id] !== undefined) return;
            
            // Save answer
            this.studyProgress[q.id] = optionKey;
            localStorage.setItem('nhuongquyen:studyProgress', JSON.stringify(this.studyProgress));
            
            // Update sections progress
            this.updateSections();
        },

        // Study Mode: navigation
        prevStudyQuestion() {
            this.guardNavigation(() => {
                this.studyIndex = Math.max(0, this.studyIndex - 1);
                this.scrollToTopOrActiveQuestion();
            });
        },
        nextStudyQuestion() {
            this.guardNavigation(() => {
                const sec = this.sections[this.activeSectionIndex];
                if (sec && this.studyIndex < sec.questions.length - 1) {
                    this.studyIndex++;
                    this.scrollToTopOrActiveQuestion();
                }
            });
        },

        // Study Mode: Styling helpers
        getStudyOptionClass(option) {
            const q = this.currentStudyQuestion;
            if (!q) return '';
            const answeredKey = this.studyProgress[q.id];
            if (answeredKey === undefined) {
                return 'border-slate-100 bg-white hover:border-primary/30 hover:bg-slate-50';
            }
            if (option.key === q.correctAnswer) {
                return 'border-emerald-200 bg-emerald-50 text-emerald-900 border-2';
            }
            if (option.key === answeredKey) {
                return 'border-error/20 bg-error/10 text-error border-2';
            }
            return 'border-slate-200 bg-white text-slate-500';
        },
        getStudyLetterClass(option) {
            const q = this.currentStudyQuestion;
            if (!q) return '';
            const answeredKey = this.studyProgress[q.id];
            if (answeredKey === undefined) {
                return 'bg-slate-50 text-slate-400 group-hover:bg-primary group-hover:text-white';
            }
            if (option.key === q.correctAnswer) {
                return 'bg-emerald-600 text-white';
            }
            if (option.key === answeredKey) {
                return 'bg-error text-white';
            }
            return 'bg-slate-100 text-slate-400';
        },

        // Study Mode stats helper
        get currentSectionProgress() {
            const sec = this.sections[this.activeSectionIndex];
            return sec ? sec.progress : 0;
        },
        get currentSectionRemaining() {
            const sec = this.sections[this.activeSectionIndex];
            return sec ? (sec.total - sec.answered) : 0;
        },
        get roadProgress() {
            const total = this.allQuestions.length;
            const answered = Object.keys(this.studyProgress).length;
            return total > 0 ? Math.round((answered / total) * 100) : 0;
        },
        get roadCompletedSections() {
            return this.sections.filter(sec => sec.progress === 100).length;
        },

        // Dynamic helper to find the first section with progress < 100
        get shouldContinueSectionIndex() {
            return this.sections.findIndex(sec => sec.progress < 100);
        },

        // Evaluates the CSS classes of a section card dynamically
        getSectionCardClass(idx, activeSectionIndex) {
            const sec = this.sections[idx];
            if (!sec) return '';
            
            let base = 'relative p-4 rounded-2xl cursor-pointer transition-all focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none border-2 ';
            
            if (activeSectionIndex === idx) {
                // Active Card: Orange border, light orange tint
                base += 'border-primary bg-primary/5 ring-1 ring-primary/35 ';
            } else {
                // Learning Status Card
                if (sec.progress === 100) {
                    // Đã học xong: Emerald border, light emerald tint
                    base += 'border-emerald-200 bg-emerald-50/50 text-slate-800';
                } else if (idx === this.shouldContinueSectionIndex || sec.progress > 0) {
                    // Đang học / nên tiếp tục: Primary border (orange), white bg
                    base += 'border-primary/40 bg-white text-slate-800';
                } else {
                    // Chưa học: Gray border, white background
                    base += 'border-slate-100 bg-white text-slate-500 hover:border-slate-200';
                }
            }
            return base;
        },

        // Test Mode: Pick 30 random questions (pins Section 9 policy questions when present)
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
                    ...this.shuffle(policyQs).slice(0, policyCount),
                    ...this.shuffle(theoryQs).slice(0, theoryCount),
                    ...this.shuffle(practiceQs).slice(0, practiceCount)
                ];
            } else {
                finalSet = [
                    ...this.shuffle(theoryQs).slice(0, TEST_SAMPLING_CONFIG.fallbackTheoryTarget),
                    ...this.shuffle(practiceQs).slice(0, TEST_SAMPLING_CONFIG.fallbackPracticeTarget)
                ];
            }

            return this.shuffle(finalSet).map(q => shuffleQuestionOptionsForTest(q));
        },

        // Test Mode: Start test
        startTest() {
            const name = this.learnerName.trim();
            const address = this.storeAddress.trim();

            if (!name || name.length > 100) {
                alert('Vui lòng nhập họ tên (từ 1 đến 100 ký tự) trên màn hình chính trước khi bắt đầu bài thi.');
                this.currentView = 'gate';
                return;
            }

            if (!address || address.length > 200) {
                alert('Vui lòng nhập địa chỉ điểm bán trên màn hình chính trước khi bắt đầu bài thi.');
                this.currentView = 'gate';
                return;
            }

            // Save info
            localStorage.setItem('nhuongquyen:learnerName', name);
            localStorage.setItem('nhuongquyen:storeAddress', address);

            // Generate stable attemptId for this attempt
            if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
                this.testAttemptId = crypto.randomUUID();
            } else {
                this.testAttemptId = 'attempt_nq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
            }
            
            this.resultSaved = false;
            this.certificateDownloadFailed = false;
            
            // Initialize test state
            this.testQuestions = this.pickTest();
            this.testAnswers = {};
            this.testCurrentIndex = 0;
            this.testTimer = 1800; // 30 minutes
            const now = new Date();
            this.testStartTime = now;
            this.testStartedAtISO = now.toISOString();
            this.resultSendingStatus = 'idle';
            this.resultErrorMessage = '';
            
            // Launch timer
            if (this.testTimerInterval) clearInterval(this.testTimerInterval);
            this.testTimerInterval = setInterval(() => {
                if (this.currentView === 'test') {
                    const elapsed = Math.floor((Date.now() - this.testStartTime.getTime()) / 1000);
                    this.testTimer = 1800 - elapsed;
                    if (this.testTimer <= 0) {
                        this.testTimer = 0;
                        clearInterval(this.testTimerInterval);
                        this.submitTest(true);
                    }
                }
            }, 1000);
            
            this.currentView = 'test';
            this.scrollToTopOrActiveQuestion();
        },

        // Test Mode: get current question
        get currentTestQuestion() {
            return this.testQuestions[this.testCurrentIndex];
        },

        // Test Mode: select option
        selectTestAnswer(optionKey) {
            const q = this.currentTestQuestion;
            if (!q) return;
            this.testAnswers[q.id] = optionKey;
        },

        // Test Mode: navigation
        prevTestQuestion() {
            this.guardNavigation(() => {
                this.testCurrentIndex = Math.max(0, this.testCurrentIndex - 1);
                this.scrollToTopOrActiveQuestion();
            });
        },
        nextTestQuestion() {
            this.guardNavigation(() => {
                if (this.testCurrentIndex < 29) {
                    this.testCurrentIndex++;
                    this.scrollToTopOrActiveQuestion();
                } else {
                    this.showConfirmSubmit = true;
                }
            });
        },
        jumpToTestQuestion(index) {
            this.guardNavigation(() => {
                this.testCurrentIndex = index;
                this.scrollToTopOrActiveQuestion();
            });
        },

        // Helper to format seconds to mm:ss
        formatTime(sec) {
            const m = Math.floor(sec / 60);
            const s = sec % 60;
            return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        },

        // Test Mode: Submit test
        async submitTest(auto = false) {
            if (!auto) {
                const unansweredCount = 30 - Object.keys(this.testAnswers).length;
                if (unansweredCount > 0 && !confirm(`Bạn còn ${unansweredCount} câu chưa trả lời. Vẫn nộp bài?`)) {
                    this.showConfirmSubmit = false;
                    return;
                }
            }
            
            this.showConfirmSubmit = false;
            if (this.testTimerInterval) clearInterval(this.testTimerInterval);
            
            // Pre-calculate score
            let correct = 0;
            let unanswered = 0;
            const wrong = [];
            this.testQuestions.forEach((q, idx) => {
                const ans = this.testAnswers[q.id];
                if (ans === undefined || ans === null || ans === '') {
                    unanswered++;
                    wrong.push({
                        question: q,
                        index: idx,
                        selectedAnswer: null
                    });
                } else if (ans === q.correctAnswer) {
                    correct++;
                } else {
                    wrong.push({
                        question: q,
                        index: idx,
                        selectedAnswer: ans
                    });
                }
            });
            
            const threshold = 20; // Hardcoded threshold for Franchise
            this.resultScore = correct;
            this.resultPassed = correct >= threshold;
            this.resultThreshold = threshold;
            this.resultUnansweredCount = unanswered;
            this.resultWrongQuestions = wrong;
            
            // Calculate time spent & timing contract fields
            const startMs = this.testStartTime ? this.testStartTime.getTime() : Date.now();
            let elapsedSecs = Math.max(1, Math.round((Date.now() - startMs) / 1000));
            
            let diffSecs = auto ? 1800 : elapsedSecs;
            if (diffSecs > 1800) {
                diffSecs = 1800;
                auto = true;
            }
            
            const submittedAtDate = new Date(startMs + diffSecs * 1000);
            const submittedAtISO = submittedAtDate.toISOString();
            const startedAtISO = new Date(startMs).toISOString();
            
            this.resultTimeSpent = this.formatTime(diffSecs);
            this.testStartedAtISO = startedAtISO;
            this.testSubmittedAtISO = submittedAtISO;
            this.testDurationSeconds = diffSecs;

            // Build initial payload with timing contract fields
            const initialPayload = {
                attemptId: this.testAttemptId,
                learnerName: this.learnerName.trim(),
                storeAddress: this.storeAddress.trim(),
                testAnswers: this.testAnswers,
                testQuestions: this.testQuestions.map(q => q.id),
                pageUrl: window.location.href,
                startedAt: this.testStartedAtISO,
                submittedAt: this.testSubmittedAtISO,
                durationSeconds: this.testDurationSeconds
            };
            
            try {
                localStorage.setItem('nhuongquyen:pendingQuizResult', JSON.stringify(initialPayload));
            } catch (e) {}
            
            // Save last result
            localStorage.setItem('nhuongquyen:lastResult', JSON.stringify({
                name: this.learnerName.trim(),
                storeAddress: this.storeAddress.trim(),
                correct,
                pass: this.resultPassed,
                threshold,
                at: new Date().toISOString()
            }));
            
            this.currentView = 'result';
            this.scrollToTopOrActiveQuestion();

            // Post result to server
            await this.postQuizResult(initialPayload);
        },

        async postQuizResult(overridePayload = null) {
            if (this.isSubmittingResult) return;
            this.isSubmittingResult = true;

            let payload = overridePayload;
            if (!payload) {
                try {
                    const pendingStr = localStorage.getItem('nhuongquyen:pendingQuizResult');
                    if (pendingStr) payload = JSON.parse(pendingStr);
                } catch (e) {}
            }

            if (!payload) {
                this.isSubmittingResult = false;
                return;
            }

            try {
                localStorage.setItem('nhuongquyen:pendingQuizResult', JSON.stringify(payload));
            } catch (e) {}

            try {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 10000);
                const res = await fetch('/api/franchise-quiz-result/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: controller.signal
                });
                clearTimeout(timer);
                const data = await res.json();
                if (data.ok) {
                    if (typeof data.score === 'number') this.resultScore = data.score;
                    if (typeof data.passed === 'boolean') this.resultPassed = data.passed;
                    if (typeof data.threshold === 'number') this.resultThreshold = data.threshold;
                    this.resultSendingStatus = 'success';
                    this.resultSaved = true;
                    this.resultAutoRetryAttempt = 0;
                    try {
                        localStorage.removeItem('nhuongquyen:pendingQuizResult');
                    } catch (e) {}
                } else {
                    this.resultSendingStatus = 'error';
                    this.resultErrorMessage = data.error || 'Không thể lưu kết quả thi.';
                    this.scheduleClientAutoRetry(payload);
                }
            } catch (err) {
                this.resultSendingStatus = 'error';
                this.resultErrorMessage = 'Không thể kết nối đến máy chủ.';
                this.scheduleClientAutoRetry(payload);
            } finally {
                this.isSubmittingResult = false;
            }
        },

        scheduleClientAutoRetry(payload) {
            if (!this.resultAutoRetryAttempt) this.resultAutoRetryAttempt = 0;
            if (this.resultAutoRetryAttempt >= 3) return;
            this.resultAutoRetryAttempt++;
            const backoffMs = Math.min(5000 * Math.pow(2, this.resultAutoRetryAttempt - 1), 20000);
            setTimeout(() => {
                const rawPending = localStorage.getItem('nhuongquyen:pendingQuizResult');
                if (rawPending && this.resultSendingStatus === 'error') {
                    this.postQuizResult(payload).catch(() => {});
                }
            }, backoffMs);
        },

        openImageLightbox(src) {
            this.lightboxImage = src;
        },

        closeImageLightbox() {
            this.lightboxImage = null;
        },

        handleImageError(e) {
            if (e && e.target) {
                e.target.style.display = 'none';
                if (e.target.parentElement) {
                    e.target.parentElement.style.display = 'none';
                }
            }
        },

        // Study Mode: Enter study view
        startStudy() {
            const name = this.learnerName.trim();
            const address = this.storeAddress.trim();
            if (!name) {
                alert('Vui lòng nhập họ tên trước khi bắt đầu.');
                return;
            }
            
            // Save info
            localStorage.setItem('nhuongquyen:learnerName', name);
            if (address) {
                localStorage.setItem('nhuongquyen:storeAddress', address);
            }
            
            this.currentView = 'study';
            this.scrollToTopOrActiveQuestion();
        },

        async submitFeedback(q, mode, options = {}) {
            const text = (this.feedbackTexts[q.id] || '').trim();
            if (!text || text.length > 1000) return;
            if (this.feedbackStatuses[q.id] === 'sending') return;

            this.feedbackStatuses[q.id] = 'sending';
            if (options.fromGuard) {
                this.guardErrorText = '';
            }

            const payload = {
                learnerName: this.learnerName,
                storeAddress: this.storeAddress,
                stableId: q.stableId || q.id,
                displayNumber: q.displayNumber || 0,
                sectionNo: q.sectionNo,
                sectionName: this.sections.find(s => s.no === q.sectionNo)?.title || '',
                questionText: q.question,
                selectedAnswer: mode === 'test' ? this.testAnswers[q.id] : this.studyProgress[q.id],
                correctAnswer: q.correctAnswer,
                mode: mode,
                feedbackText: text,
                pageUrl: window.location.href,
                submittedAt: new Date().toISOString()
            };

            try {
                const res = await fetch('/api/franchise-question-feedback/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (data.ok) {
                    this.feedbackStatuses[q.id] = 'success';
                    this.feedbackTexts[q.id] = '';
                    this.showUnsentGuard = false;
                    this.guardErrorText = '';

                    if (this.successOverlayTimer) {
                        clearTimeout(this.successOverlayTimer);
                        this.successOverlayTimer = null;
                    }

                    this.showSuccessOverlay = true;
                    this.$nextTick(() => {
                        if (this.$refs.successOverlayBox) {
                            this.$refs.successOverlayBox.focus();
                        }
                    });

                    this.successOverlayTimer = setTimeout(() => {
                        this.showSuccessOverlay = false;
                        this.successOverlayTimer = null;
                        this.feedbackStatuses[q.id] = 'idle';

                        if (options.fromGuard && typeof this.pendingNavigationFn === 'function') {
                            const fn = this.pendingNavigationFn;
                            this.pendingNavigationFn = null;
                            this.previouslyFocusedElement = null;
                            fn();
                            this.focusActiveQuestionTarget();
                        } else {
                            this.$nextTick(() => {
                                const textareas = Array.from(document.querySelectorAll('textarea[data-feedback-qid]'));
                                const target = textareas.find(el => el.dataset.feedbackQid === q.id && el.offsetParent !== null && !el.disabled);
                                if (target && typeof target.focus === 'function') {
                                    target.focus();
                                } else {
                                    this.focusActiveQuestionTarget();
                                }
                            });
                        }
                    }, 800);
                } else {
                    this.feedbackStatuses[q.id] = 'error';
                    if (options.fromGuard) {
                        this.guardErrorText = 'Gửi thất bại, vui lòng thử lại';
                    }
                    setTimeout(() => {
                        if (this.feedbackStatuses[q.id] === 'error') this.feedbackStatuses[q.id] = 'idle';
                    }, 4000);
                }
            } catch (err) {
                this.feedbackStatuses[q.id] = 'error';
                if (options.fromGuard) {
                    this.guardErrorText = 'Gửi thất bại, vui lòng thử lại';
                }
                setTimeout(() => {
                    if (this.feedbackStatuses[q.id] === 'error') this.feedbackStatuses[q.id] = 'idle';
                }, 4000);
            }
        },

        adjustCertLayout(retryCount = 0) {
            this.$nextTick(() => {
                const nameEl = document.getElementById('certificate-name');
                const addrEl = document.getElementById('certificate-address');
                if (nameEl) {
                    // Retry layout computation if element has 0 width (not rendered yet)
                    if (nameEl.scrollWidth === 0 && retryCount < 10) {
                        setTimeout(() => this.adjustCertLayout(retryCount + 1), 50);
                        return;
                    }
                    nameEl.style.whiteSpace = 'nowrap';
                    nameEl.style.fontSize = '64px';
                    if (nameEl.scrollWidth > 955) {
                        nameEl.style.fontSize = '52px';
                    }
                    if (nameEl.scrollWidth > 955) {
                        nameEl.style.fontSize = '40px';
                    }
                    if (nameEl.scrollWidth > 955) {
                        nameEl.style.fontSize = '32px';
                        nameEl.style.whiteSpace = 'normal';
                    }
                }
                if (addrEl) {
                    addrEl.style.whiteSpace = 'nowrap';
                    addrEl.style.fontSize = '22px';
                    if (addrEl.scrollWidth > 955) {
                        addrEl.style.fontSize = '20px';
                    }
                    if (addrEl.scrollWidth > 955) {
                        addrEl.style.fontSize = '18px';
                        addrEl.style.whiteSpace = 'normal';
                    }
                }
            });
        },

        async downloadCertificate() {
            if (this.downloadingCertificate) return;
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
                
                // Save original styles to disable scale transform temporarily during capture
                const originalTransform = scaleWrapper.style.transform;
                const originalMarginBottom = scaleWrapper.style.marginBottom;
                
                scaleWrapper.style.transform = 'none';
                scaleWrapper.style.marginBottom = '0px';
                
                // Force browser reflow to settle layout at 1:1 scale
                void scaleWrapper.offsetHeight;
                
                const canvas = await html2canvas(element, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: "#ffffff",
                    logging: false
                });
                
                // Restore scale transform immediately
                scaleWrapper.style.transform = originalTransform;
                scaleWrapper.style.marginBottom = originalMarginBottom;
                
                const link = document.createElement('a');
                link.download = `chung-nhan-${this.testAttemptId}.png`;
                link.href = canvas.toDataURL('image/png');
                link.click();
            } catch (err) {
                console.error('Error generating certificate image:', err);
                this.certificateDownloadFailed = true;
                alert('Có lỗi xảy ra khi tạo ảnh chứng nhận. Kết quả thi đã được lưu thành công trên hệ thống. Chúng tôi sẽ chuyển sang chế độ In dự phòng để thay thế.');
                window.print();
            } finally {
                this.downloadingCertificate = false;
            }
        }
        }
    }
