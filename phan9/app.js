(function (root) {
    // --- CẤU HÌNH WEBHOOK GOOGLE APPS SCRIPT HIỆN HÀNH (GIỐNG ../app.js) ---
    const SUBMIT_ENDPOINT = "https://script.google.com/macros/s/AKfycbxMCUPuXSNroPVQQtwgAZY9ddvcGZdpxbqevOMgQFg7fieH9MMCExkPr9XCPLW8nzcI/exec";
    const DRAFT_KEY = "mahai-phan9-draft-v1";
    const NAME_KEY = "mahai-phan9-reviewer-name";
    const FAILED_KEY = "mahai-phan9-failed-submissions";

    const DECISION_LABELS = {
        giu: "Giữ nguyên",
        sua: "Cần chỉnh sửa",
        bo: "Đề xuất bỏ"
    };

    const DATA = root.PHAN9_REVIEW_DATA || (typeof require === "function" ? require("./data.js") : { scopes: [], groups: [], legacyFixes: [] });

    // --- HÀM THUẦN ĐỂ TÁI SỬ DỤNG & KIỂM ĐỊNH ---
    function escapeHtml(text) {
        return String(text || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function getItemsForScope(scopeId, data = DATA) {
        const groups = Array.isArray(data.groups) ? data.groups : [];
        const legacy = Array.isArray(data.legacyFixes) ? data.legacyFixes : [];
        const allGroupItems = groups.reduce((acc, g) => acc.concat(g.items || []), []);

        if (scopeId === "verify_only") {
            return allGroupItems.filter(it => it.needsVerify);
        }
        if (scopeId === "g1_4") {
            return allGroupItems.filter(it => it.groupId >= 1 && it.groupId <= 4);
        }
        if (scopeId === "g5_8") {
            return allGroupItems.filter(it => it.groupId >= 5 && it.groupId <= 8);
        }
        if (scopeId === "g9_12") {
            return allGroupItems.filter(it => it.groupId >= 9 && it.groupId <= 12);
        }
        if (scopeId === "legacy_only") {
            return legacy.slice();
        }
        return allGroupItems.concat(legacy);
    }

    function buildSubmissionPayload({
        reviewerName,
        scopeId,
        scopeLabel,
        items,
        decisions,
        comments,
        generalPinChoice,
        generalNotes,
        now
    }) {
        const ts = typeof now === "number" ? now : Date.now();
        const safeDecisions = decisions || {};
        const safeComments = comments || {};
        const safePin = String(generalPinChoice || "").trim();
        const safeGeneralNotes = String(generalNotes || "").trim();
        const partId = "P9-" + String(scopeId || "all").toUpperCase();

        const answersObj = {};
        const commentsObj = {};
        const resultsObj = {};
        const questionsPayload = [];

        (items || []).forEach(item => {
            const dec = safeDecisions[item.id] || null;
            const decText = dec ? (DECISION_LABELS[dec] || dec) : "";
            const comment = String(safeComments[item.id] || "").trim();
            const isCorrect = dec ? (dec === "giu") : null;

            if (dec) {
                answersObj[item.id] = dec;
                resultsObj[item.id] = isCorrect;
            }
            if (comment !== "") {
                commentsObj[item.id] = comment;
            }

            questionsPayload.push({
                id: item.id,
                partId: partId,
                question: `[${item.id}] ${item.title}: ${item.detail}`,
                selectedAnswer: dec,
                selectedAnswerText: decText,
                correctAnswer: "giu",
                correctAnswerText: DECISION_LABELS.giu,
                isCorrect: isCorrect,
                explanation: item.needsVerify ? `Điểm cần xác nhận: ${item.verifyQuestion}` : "",
                comment: comment
            });
        });

        if (safePin || safeGeneralNotes) {
            const summaryId = "P9-CHUNG";
            if (safePin) {
                answersObj[summaryId] = safePin;
                resultsObj[summaryId] = true;
            }
            if (safeGeneralNotes) {
                commentsObj[summaryId] = safeGeneralNotes;
            }
            questionsPayload.push({
                id: summaryId,
                partId: partId,
                question: "[P9-CHUNG] Chốt tỷ lệ câu Phần 9 & góp ý bổ sung ngoài danh mục",
                selectedAnswer: safePin || null,
                selectedAnswerText: safePin,
                correctAnswer: "",
                correctAnswerText: "",
                isCorrect: safePin ? true : null,
                explanation: "Góp ý chung cho buổi họp ngày 22/12/2026",
                comment: safeGeneralNotes
            });
        }

        return {
            id: "sub_p9_" + ts,
            createdAt: new Date(ts).toISOString(),
            reviewerName: String(reviewerName || "").trim(),
            selectedPart: {
                partId: partId,
                title: "Phần 9 — " + String(scopeLabel || scopeId || "Tất cả"),
                questionRange: "Phần 9 · " + String(scopeLabel || scopeId || "Tất cả")
            },
            answers: answersObj,
            comments: commentsObj,
            results: resultsObj,
            questions: questionsPayload
        };
    }

    function buildPlainTextSummary(payload) {
        const lines = [];
        lines.push(`GÓP Ý PHẦN 9 — CHÍNH SÁCH & QUY ĐỊNH`);
        lines.push(`Người góp ý: ${payload.reviewerName}`);
        lines.push(`Phạm vi: ${payload.selectedPart.title}`);
        lines.push(`Thời gian: ${payload.createdAt}`);
        lines.push("");

        const touched = (payload.questions || []).filter(q => q.selectedAnswer || (q.comment && q.comment.trim() !== ""));
        if (touched.length === 0) {
            lines.push("(Chưa có mục nào được đánh dấu hoặc ghi chú.)");
        } else {
            touched.forEach(q => {
                if (q.id === "P9-CHUNG") {
                    lines.push(`[Góp ý chung] Số câu ghim: ${q.selectedAnswerText || "Chưa chọn"}`);
                    if (q.comment) lines.push(`  Ghi chú: ${q.comment}`);
                } else {
                    const label = q.selectedAnswerText || "Ghi chú";
                    lines.push(`- ${q.id}: ${label}${q.comment ? " | " + q.comment : ""}`);
                }
            });
        }
        return lines.join("\n");
    }

    // Export phục vụ kiểm thử hợp đồng bằng Node
    if (typeof module !== "undefined" && module.exports) {
        module.exports = {
            SUBMIT_ENDPOINT,
            DECISION_LABELS,
            getItemsForScope,
            buildSubmissionPayload,
            buildPlainTextSummary
        };
    }

    if (typeof document === "undefined") {
        return;
    }

    // --- TRẠNG THÁI GIAO DIỆN (STATE) ---
    let reviewerName = "";
    let selectedScopeId = "all";
    let activeFilter = "all";
    let decisions = {};
    let comments = {};
    let generalPinChoice = "";
    let generalNotes = "";
    let lastSummaryText = "";
    let draftSaveTimer = null;

    function getScopeObj(scopeId) {
        return (DATA.scopes || []).find(s => s.id === scopeId) || (DATA.scopes || [])[0] || { id: "all", label: "Tất cả", shortLabel: "Tất cả" };
    }

    function showView(viewId) {
        document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
        const el = document.getElementById(viewId);
        if (el) el.classList.add("active");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function saveDraftNow() {
        try {
            const payload = {
                reviewerName: reviewerName || (document.getElementById("reviewer-name-input").value || "").trim(),
                selectedScopeId,
                decisions,
                comments,
                generalPinChoice,
                generalNotes,
                updatedAt: Date.now()
            };
            localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
            if (payload.reviewerName) {
                localStorage.setItem(NAME_KEY, payload.reviewerName);
            }
            const badge = document.getElementById("draft-badge");
            if (badge) {
                const now = new Date();
                const hh = String(now.getHours()).padStart(2, "0");
                const mm = String(now.getMinutes()).padStart(2, "0");
                badge.textContent = `Đã lưu nháp ${hh}:${mm}`;
            }
        } catch (e) {
            // Bỏ qua nếu trình duyệt chặn localStorage
        }
    }

    function scheduleDraftSave() {
        if (draftSaveTimer) clearTimeout(draftSaveTimer);
        draftSaveTimer = setTimeout(saveDraftNow, 250);
    }

    function loadSavedDraft() {
        try {
            const savedName = localStorage.getItem(NAME_KEY) || "";
            const rawDraft = localStorage.getItem(DRAFT_KEY);
            if (rawDraft) {
                const parsed = JSON.parse(rawDraft);
                if (parsed && typeof parsed === "object") {
                    reviewerName = parsed.reviewerName || savedName;
                    selectedScopeId = parsed.selectedScopeId || "all";
                    decisions = parsed.decisions && typeof parsed.decisions === "object" ? parsed.decisions : {};
                    comments = parsed.comments && typeof parsed.comments === "object" ? parsed.comments : {};
                    generalPinChoice = parsed.generalPinChoice || "";
                    generalNotes = parsed.generalNotes || "";
                }
            } else {
                reviewerName = savedName;
            }
        } catch (e) {
            reviewerName = "";
        }
    }

    function populateScopeSelect() {
        const select = document.getElementById("scope-select");
        if (!select) return;
        select.innerHTML = (DATA.scopes || [])
            .map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`)
            .join("");
        select.value = getScopeObj(selectedScopeId).id;
    }

    function renderGroupJump(items) {
        const nav = document.getElementById("group-jump");
        if (!nav) return;

        const seenGroupIds = [];
        items.forEach(it => {
            if (!seenGroupIds.includes(it.groupId)) seenGroupIds.push(it.groupId);
        });

        let html = "";
        seenGroupIds.forEach(gid => {
            if (gid === 13) {
                html += `<a class="jump-pill" href="#group-13">3 câu cũ</a>`;
            } else {
                const group = (DATA.groups || []).find(g => g.id === gid);
                const hasVerify = group && (group.items || []).some(it => it.needsVerify);
                html += `<a class="jump-pill${hasVerify ? " has-verify" : ""}" href="#group-${gid}">Nhóm ${gid}${hasVerify ? " ★" : ""}</a>`;
            }
        });
        html += `<a class="jump-pill" href="#general-feedback-section">Góp ý chung</a>`;
        nav.innerHTML = html;
    }

    function isItemTouched(itemId) {
        return Boolean(decisions[itemId]) || Boolean(comments[itemId] && comments[itemId].trim() !== "");
    }

    function renderChecklist() {
        const container = document.getElementById("checklist-container");
        if (!container) return;

        const scopeItems = getItemsForScope(selectedScopeId);
        renderGroupJump(scopeItems);

        const filteredItems = scopeItems.filter(it => {
            if (activeFilter === "verify") return Boolean(it.needsVerify);
            if (activeFilter === "touched") return isItemTouched(it.id);
            return true;
        });

        if (filteredItems.length === 0) {
            container.innerHTML = `<div class="empty-filter">Không có đầu mục nào khớp bộ lọc hiện tại. Bấm "Tất cả" để xem lại toàn bộ phạm vi đang rà.</div>`;
            updateProgress();
            return;
        }

        const groupMap = new Map();
        filteredItems.forEach(it => {
            if (!groupMap.has(it.groupId)) groupMap.set(it.groupId, []);
            groupMap.get(it.groupId).push(it);
        });

        let html = "";
        groupMap.forEach((items, gid) => {
            const isLegacy = gid === 13;
            const groupMeta = isLegacy ? null : (DATA.groups || []).find(g => g.id === gid);
            const heading = isLegacy
                ? "3 câu cũ trên web hiện hành dự kiến chỉnh cho khớp"
                : `${gid}. ${groupMeta ? groupMeta.title : "Nhóm " + gid}`;

            html += `<section class="group-section" id="group-${gid}">`;
            html += `<div class="group-header"><h2 class="group-title">${escapeHtml(heading)}</h2><span class="group-count">${items.length} mục</span></div>`;

            items.forEach(item => {
                const dec = decisions[item.id] || "";
                const comment = comments[item.id] || "";
                const cardClasses = ["item-card"];
                if (dec) {
                    cardClasses.push("state-" + dec);
                } else if (item.needsVerify) {
                    cardClasses.push("needs-verify");
                }
                const shouldExpand = Boolean(comment.trim() !== "" || dec === "sua" || dec === "bo" || item.needsVerify);
                const placeholder = item.needsVerify
                    ? "Nhập câu trả lời xác nhận thực tế hoặc góp ý chỉnh sửa..."
                    : "Ghi chú chỉnh sửa hoặc ca thực tế bổ sung (nếu có)...";

                html += `
                    <article class="${cardClasses.join(" ")}" id="item-card-${escapeHtml(item.id)}">
                        <div class="item-head">
                            <span class="item-code">${escapeHtml(item.id)}</span>
                            <span class="item-title">${escapeHtml(item.title)}</span>
                            ${item.needsVerify ? '<span class="verify-badge">Cần xác nhận thực tế</span>' : ""}
                        </div>
                        <p class="item-detail">${escapeHtml(item.detail)}</p>
                        ${item.needsVerify ? `<div class="verify-callout">Câu hỏi cần chốt: ${escapeHtml(item.verifyQuestion)}</div>` : ""}
                        <div class="status-row">
                            <button type="button" class="status-btn${dec === "giu" ? " is-keep" : ""}" onclick="setItemDecision('${escapeHtml(item.id)}', 'giu')">Giữ nguyên</button>
                            <button type="button" class="status-btn${dec === "sua" ? " is-edit" : ""}" onclick="setItemDecision('${escapeHtml(item.id)}', 'sua')">Cần chỉnh sửa</button>
                            <button type="button" class="status-btn${dec === "bo" ? " is-drop" : ""}" onclick="setItemDecision('${escapeHtml(item.id)}', 'bo')">Đề xuất bỏ</button>
                        </div>
                        <textarea
                            class="comment-input${shouldExpand ? " expanded" : ""}"
                            id="comment-${escapeHtml(item.id)}"
                            placeholder="${escapeHtml(placeholder)}"
                            oninput="saveItemComment('${escapeHtml(item.id)}', this.value)"
                        >${escapeHtml(comment)}</textarea>
                    </article>
                `;
            });

            html += `</section>`;
        });

        container.innerHTML = html;
        updateProgress();
    }

    function updateProgress() {
        const scopeItems = getItemsForScope(selectedScopeId);
        const decidedCount = scopeItems.filter(it => Boolean(decisions[it.id])).length;
        const commentCount = scopeItems.filter(it => comments[it.id] && comments[it.id].trim() !== "").length;
        const verifyCount = scopeItems.filter(it => it.needsVerify).length;

        const progressEl = document.getElementById("progress-text");
        if (progressEl) {
            progressEl.textContent = `Đã rà ${decidedCount} / ${scopeItems.length} mục · ${commentCount} ghi chú`;
        }

        const verifyBtn = document.getElementById("filter-verify");
        if (verifyBtn) {
            verifyBtn.textContent = `Cần xác nhận (${verifyCount})`;
            verifyBtn.style.display = verifyCount > 0 ? "inline-flex" : "none";
        }
    }

    function syncGeneralUI() {
        const pinMap = {
            "8 câu": "pin-8",
            "10 câu": "pin-10",
            "Ý kiến khác": "pin-other"
        };
        Object.keys(pinMap).forEach(label => {
            const btn = document.getElementById(pinMap[label]);
            if (btn) btn.classList.toggle("active", generalPinChoice === label);
        });
        const notesEl = document.getElementById("general-notes-input");
        if (notesEl && notesEl.value !== generalNotes) {
            notesEl.value = generalNotes;
        }
    }

    function startPhan9Review() {
        const nameInput = document.getElementById("reviewer-name-input").value.trim();
        const scopeSelect = document.getElementById("scope-select").value || "all";

        if (!nameInput) {
            alert("Vui lòng nhập họ tên của bạn để bắt đầu góp ý.");
            document.getElementById("reviewer-name-input").focus();
            return;
        }

        reviewerName = nameInput;
        selectedScopeId = scopeSelect;
        activeFilter = "all";

        const scopeObj = getScopeObj(selectedScopeId);
        document.getElementById("display-reviewer-name").textContent = reviewerName;
        document.getElementById("display-scope-title").textContent = scopeObj.shortLabel;

        ["all", "verify", "touched"].forEach(f => {
            const el = document.getElementById("filter-" + f);
            if (el) el.classList.toggle("active", f === "all");
        });

        renderChecklist();
        syncGeneralUI();
        saveDraftNow();
        showView("review-view");
    }

    function setActiveFilter(filterName) {
        activeFilter = filterName;
        ["all", "verify", "touched"].forEach(f => {
            const el = document.getElementById("filter-" + f);
            if (el) el.classList.toggle("active", f === filterName);
        });
        renderChecklist();
    }

    function setItemDecision(itemId, value) {
        if (decisions[itemId] === value) {
            delete decisions[itemId];
        } else {
            decisions[itemId] = value;
        }

        const card = document.getElementById("item-card-" + itemId);
        if (card) {
            const itemObj = getItemsForScope(selectedScopeId).find(it => it.id === itemId);
            card.classList.remove("state-giu", "state-sua", "state-bo", "needs-verify");
            const current = decisions[itemId] || "";
            if (current) {
                card.classList.add("state-" + current);
            } else if (itemObj && itemObj.needsVerify) {
                card.classList.add("needs-verify");
            }

            const buttons = card.querySelectorAll(".status-btn");
            if (buttons.length === 3) {
                buttons[0].classList.toggle("is-keep", current === "giu");
                buttons[1].classList.toggle("is-edit", current === "sua");
                buttons[2].classList.toggle("is-drop", current === "bo");
            }

            const textarea = document.getElementById("comment-" + itemId);
            if (textarea) {
                const hasText = textarea.value.trim() !== "";
                const needsOpen = Boolean(hasText || current === "sua" || current === "bo" || (itemObj && itemObj.needsVerify));
                textarea.classList.toggle("expanded", needsOpen);
            }
        }

        updateProgress();
        scheduleDraftSave();
    }

    function saveItemComment(itemId, value) {
        comments[itemId] = value;
        const textarea = document.getElementById("comment-" + itemId);
        if (textarea && value.trim() !== "") {
            textarea.classList.add("expanded");
        }
        updateProgress();
        scheduleDraftSave();
    }

    function selectPinChoice(label) {
        generalPinChoice = (generalPinChoice === label) ? "" : label;
        syncGeneralUI();
        scheduleDraftSave();
    }

    function saveSubmissionLocal(key, data) {
        try {
            const raw = localStorage.getItem(key);
            const list = raw ? JSON.parse(raw) : [];
            const safeList = Array.isArray(list) ? list : [];
            safeList.push(data);
            localStorage.setItem(key, JSON.stringify(safeList));
        } catch (e) {
            // Bỏ qua lỗi quota trình duyệt
        }
    }

    function submitPhan9Review() {
        if (!reviewerName) {
            alert("Vui lòng quay lại màn hình đầu và nhập họ tên.");
            return;
        }

        const scopeItems = getItemsForScope(selectedScopeId);
        const hasAnyItemInteraction = scopeItems.some(it => isItemTouched(it.id));
        const hasGeneral = Boolean(generalPinChoice) || Boolean(generalNotes && generalNotes.trim() !== "");

        if (!hasAnyItemInteraction && !hasGeneral) {
            alert("Vui lòng chọn ít nhất một mục (Giữ nguyên / Cần chỉnh sửa / Đề xuất bỏ) hoặc nhập ghi chú trước khi gửi.");
            return;
        }

        const scopeObj = getScopeObj(selectedScopeId);
        const submission = buildSubmissionPayload({
            reviewerName,
            scopeId: scopeObj.id,
            scopeLabel: scopeObj.shortLabel,
            items: scopeItems,
            decisions,
            comments,
            generalPinChoice,
            generalNotes
        });

        lastSummaryText = buildPlainTextSummary(submission);
        const copyFeedback = document.getElementById("copy-feedback-text");
        if (copyFeedback) copyFeedback.textContent = "";

        const errorBanner = document.getElementById("error-fallback-banner");
        const successMsg = document.getElementById("success-message-text");
        if (errorBanner) errorBanner.style.display = "none";
        if (successMsg) successMsg.style.display = "block";

        try {
            localStorage.removeItem(DRAFT_KEY);
        } catch (e) {
            // Bỏ qua
        }

        showView("success-view");

        fetch(SUBMIT_ENDPOINT, {
            method: "POST",
            mode: "no-cors",
            body: JSON.stringify(submission)
        }).catch(() => {
            saveSubmissionLocal(FAILED_KEY, submission);
            if (errorBanner) errorBanner.style.display = "block";
            if (successMsg) successMsg.style.display = "none";
        });
    }

    function copySummaryToClipboard() {
        const text = lastSummaryText || "";
        const feedback = document.getElementById("copy-feedback-text");
        if (!text) return;

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                if (feedback) feedback.textContent = "Đã sao chép bản tóm tắt góp ý.";
            }).catch(() => fallbackCopy(text, feedback));
        } else {
            fallbackCopy(text, feedback);
        }
    }

    function fallbackCopy(text, feedback) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand("copy");
            if (feedback) feedback.textContent = "Đã sao chép bản tóm tắt góp ý.";
        } catch (e) {
            if (feedback) feedback.textContent = "Không tự sao chép được, vui lòng thử lại.";
        }
        document.body.removeChild(ta);
    }

    function handleChangeScope() {
        saveDraftNow();
        populateScopeSelect();
        showView("setup-view");
    }

    function goBackToSetup() {
        decisions = {};
        comments = {};
        generalPinChoice = "";
        generalNotes = "";
        populateScopeSelect();
        syncGeneralUI();
        showView("setup-view");
    }

    document.addEventListener("DOMContentLoaded", () => {
        loadSavedDraft();
        populateScopeSelect();

        const nameEl = document.getElementById("reviewer-name-input");
        if (nameEl && reviewerName) {
            nameEl.value = reviewerName;
        }

        const generalNotesEl = document.getElementById("general-notes-input");
        if (generalNotesEl) {
            generalNotesEl.addEventListener("input", () => {
                generalNotes = generalNotesEl.value;
                scheduleDraftSave();
            });
        }
    });

    root.startPhan9Review = startPhan9Review;
    root.setActiveFilter = setActiveFilter;
    root.setItemDecision = setItemDecision;
    root.saveItemComment = saveItemComment;
    root.selectPinChoice = selectPinChoice;
    root.submitPhan9Review = submitPhan9Review;
    root.copySummaryToClipboard = copySummaryToClipboard;
    root.handleChangeScope = handleChangeScope;
    root.goBackToSetup = goBackToSetup;
})(typeof window !== "undefined" ? window : globalThis);
