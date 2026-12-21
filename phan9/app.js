(function (root) {
    const API_ENDPOINT = "/api/phan9-feedback";
    const DRAFT_KEY = "mahai-phan9-draft-v3";
    const NAME_KEY = "mahai-phan9-reviewer-name";
    const POW_PREFIX = "000";

    const SCOPE_ICONS = {
        all: { icon: "checklist", tone: "primary" },
        verify_only: { icon: "priority_high", tone: "secondary" },
        g1_3: { icon: "shopping_cart", tone: "slate" },
        g4_6: { icon: "support_agent", tone: "slate" },
        g7_8: { icon: "gavel", tone: "slate" },
        legacy_only: { icon: "edit_note", tone: "slate" }
    };

    const DECISION_LABELS = {
        giu: "Giữ nguyên",
        sua: "Cần chỉnh sửa",
        bo: "Đề xuất bỏ"
    };

    let DATA = { scopes: [], groups: [], legacyFixes: [] };
    let challengeToken = "";
    let reviewerName = "";
    let selectedScopeId = "all";
    let activeFilter = "all";
    let decisions = {};
    let comments = {};
    let generalPinChoice = "";
    let generalNotes = "";
    let lastSummaryText = "";
    let draftSaveTimer = null;
    let isSubmitting = false;

    function escapeHtml(text) {
        return String(text || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function showView(viewId) {
        document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
        const el = document.getElementById(viewId);
        if (el) el.classList.add("active");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function toggleGuideModal(show) {
        const modal = document.getElementById("guide-modal");
        if (!modal) return;
        modal.classList.toggle("hidden", !show);
    }

    function getScopeObj(scopeId) {
        return (DATA.scopes || []).find(s => s.id === scopeId) || (DATA.scopes || [])[0] || { id: "all", label: "Tất cả", shortLabel: "Tất cả", desc: "" };
    }

    function getItemsForScope(scopeId) {
        const groups = Array.isArray(DATA.groups) ? DATA.groups : [];
        const legacy = Array.isArray(DATA.legacyFixes) ? DATA.legacyFixes : [];
        const allGroupItems = groups.reduce((acc, g) => acc.concat(g.items || []), []);

        if (scopeId === "verify_only") return allGroupItems.filter(it => it.needsVerify);
        if (scopeId === "g1_3") return allGroupItems.filter(it => it.groupId >= 1 && it.groupId <= 3);
        if (scopeId === "g4_6") return allGroupItems.filter(it => it.groupId >= 4 && it.groupId <= 6);
        if (scopeId === "g7_8") return allGroupItems.filter(it => it.groupId >= 7 && it.groupId <= 8);
        if (scopeId === "legacy_only") return legacy.slice();
        return allGroupItems.concat(legacy);
    }

    function isItemTouched(itemId) {
        return Boolean(decisions[itemId]) || Boolean(comments[itemId] && comments[itemId].trim() !== "");
    }

    // --- Micro Proof-of-Work SHA-256 (vô hình với người thật, ~5-15ms) ---
    function bufferToHex(buf) {
        const bytes = new Uint8Array(buf);
        let hex = "";
        for (let i = 0; i < bytes.length; i++) {
            hex += bytes[i].toString(16).padStart(2, "0");
        }
        return hex;
    }

    async function sha256Hex(str) {
        if (window.crypto && window.crypto.subtle && typeof TextEncoder !== "undefined") {
            const bytes = new TextEncoder().encode(str);
            const hash = await window.crypto.subtle.digest("SHA-256", bytes);
            return bufferToHex(hash);
        }
        throw new Error("Trình duyệt không hỗ trợ Web Crypto SHA-256.");
    }

    async function solvePow(challenge, prefix) {
        let nonce = 0;
        while (nonce < 250000) {
            const digest = await sha256Hex(challenge + ":" + nonce);
            if (digest.startsWith(prefix)) {
                return String(nonce);
            }
            nonce++;
        }
        return "";
    }

    // --- Local Draft Persistence ---
    function saveDraftNow() {
        try {
            const nameInput = document.getElementById("reviewer-name-input");
            const payload = {
                reviewerName: reviewerName || (nameInput ? nameInput.value.trim() : ""),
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
            const badge = document.getElementById("sidebar-draft-badge");
            if (badge) {
                const now = new Date();
                const hh = String(now.getHours()).padStart(2, "0");
                const mm = String(now.getMinutes()).padStart(2, "0");
                badge.innerHTML = `<span class="material-symbols-outlined text-[14px]">cloud_done</span><span>Đã lưu nháp ${hh}:${mm}</span>`;
            }
        } catch (e) {
            // Bỏ qua lỗi quota / chế độ ẩn danh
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
                    const validIds = (DATA.scopes || []).map(s => s.id);
                    selectedScopeId = (parsed.selectedScopeId && validIds.includes(parsed.selectedScopeId)) ? parsed.selectedScopeId : "all";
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

    // --- Gate Scope Cards ---
    function renderScopeCards() {
        const grid = document.getElementById("scope-grid");
        if (!grid) return;

        grid.innerHTML = (DATA.scopes || []).map(scope => {
            const meta = SCOPE_ICONS[scope.id] || { icon: "list_alt", tone: "slate" };
            const isSelected = scope.id === selectedScopeId;
            const iconBox = meta.tone === "primary"
                ? "bg-primary/10 text-primary"
                : meta.tone === "secondary"
                    ? "bg-secondary/10 text-secondary"
                    : "bg-slate-100 text-slate-600";
            return `
                <button type="button" onclick="selectScope('${escapeHtml(scope.id)}')" class="scope-card${isSelected ? " selected" : ""} bento-card p-4 sm:p-5 text-left border-2 border-transparent hover:border-primary/60 transition-all flex items-start gap-3.5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
                    <div class="w-11 h-11 rounded-xl ${iconBox} flex items-center justify-center flex-shrink-0">
                        <span class="material-symbols-outlined text-[22px]">${meta.icon}</span>
                    </div>
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center justify-between gap-2 mb-1">
                            <span class="font-bold font-quicksand text-slate-900 text-sm sm:text-base leading-snug">${escapeHtml(scope.shortLabel)}</span>
                            <span class="material-symbols-outlined text-[19px] ${isSelected ? "text-primary" : "text-slate-300"}">${isSelected ? "radio_button_checked" : "radio_button_unchecked"}</span>
                        </div>
                        <p class="text-xs text-slate-500 leading-relaxed">${escapeHtml(scope.desc || scope.label)}</p>
                    </div>
                </button>
            `;
        }).join("");
    }

    function selectScope(scopeId) {
        selectedScopeId = scopeId;
        renderScopeCards();
        scheduleDraftSave();
    }

    // --- Sidebar Navigation ---
    function renderSidebarGroups(scopeItems) {
        const box = document.getElementById("sidebar-groups");
        if (!box) return;

        const map = new Map();
        scopeItems.forEach(it => {
            if (!map.has(it.groupId)) map.set(it.groupId, []);
            map.get(it.groupId).push(it);
        });

        let html = "";
        map.forEach((items, gid) => {
            const isLegacy = gid === 13;
            const meta = isLegacy ? null : (DATA.groups || []).find(g => g.id === gid);
            const title = isLegacy ? "3 câu cũ cần chỉnh" : (meta ? meta.title : "Nhóm " + gid);
            const doneCount = items.filter(it => Boolean(decisions[it.id])).length;
            const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
            const hasVerify = items.some(it => it.needsVerify);
            const isComplete = pct === 100;

            html += `
                <a href="#group-${gid}" class="flex-shrink-0 w-[230px] md:w-full snap-start flex flex-col justify-between p-3.5 rounded-2xl border ${isComplete ? "border-emerald-200 bg-emerald-50/40" : "border-slate-100 bg-slate-50/70 hover:bg-orange-50/50 hover:border-orange-200"} transition-all no-underline">
                    <div class="flex justify-between items-center mb-1">
                        <span class="font-bold font-quicksand text-[11px] uppercase tracking-wider text-slate-500 flex items-center gap-1">
                            ${isLegacy ? "Câu cũ" : "Nhóm " + gid}
                            ${hasVerify ? '<span class="inline-block w-2 h-2 rounded-full bg-primary" title="Có điểm cần xác nhận thực tế"></span>' : ""}
                        </span>
                        ${isComplete ? '<span class="material-symbols-outlined text-emerald-500 text-[17px]">check_circle</span>' : `<span class="text-[11px] font-bold text-slate-400">${doneCount}/${items.length}</span>`}
                    </div>
                    <div class="text-[12.5px] leading-snug font-semibold text-slate-700 mb-2 line-clamp-2">${escapeHtml(title)}</div>
                    <div class="w-full bg-slate-200/70 h-1 rounded-full overflow-hidden">
                        <div style="width:${pct}%" class="h-full ${isComplete ? "bg-emerald-500" : "bg-primary"} transition-all duration-300"></div>
                    </div>
                </a>
            `;
        });

        html += `
            <a href="#general-feedback-section" class="flex-shrink-0 w-[200px] md:w-full snap-start flex items-center gap-2 p-3.5 rounded-2xl border border-orange-200/80 bg-orange-50/50 hover:bg-orange-50 text-primary font-bold font-quicksand text-xs transition-all">
                <span class="material-symbols-outlined text-[18px]">forum</span>
                <span>Góp ý chung 22/12</span>
            </a>
        `;

        box.innerHTML = html;
    }

    // --- Checklist Items Rendering ---
    function renderChecklist() {
        const container = document.getElementById("checklist-container");
        if (!container) return;

        const scopeItems = getItemsForScope(selectedScopeId);
        renderSidebarGroups(scopeItems);

        const filtered = scopeItems.filter(it => {
            if (activeFilter === "verify") return Boolean(it.needsVerify);
            if (activeFilter === "touched") return isItemTouched(it.id);
            return true;
        });

        if (filtered.length === 0) {
            container.innerHTML = `
                <div class="bento-card p-8 text-center border border-dashed border-slate-200">
                    <span class="material-symbols-outlined text-slate-300 text-4xl mb-2">filter_list_off</span>
                    <p class="text-sm text-slate-500">Không có mục nào khớp bộ lọc hiện tại. Bấm <strong>Tất cả</strong> để xem lại danh sách.</p>
                </div>
            `;
            updateProgress();
            return;
        }

        const groupMap = new Map();
        filtered.forEach(it => {
            if (!groupMap.has(it.groupId)) groupMap.set(it.groupId, []);
            groupMap.get(it.groupId).push(it);
        });

        let html = "";
        groupMap.forEach((items, gid) => {
            const isLegacy = gid === 13;
            const meta = isLegacy ? null : (DATA.groups || []).find(g => g.id === gid);
            const heading = isLegacy
                ? "3 câu cũ trên web hiện hành dự kiến chỉnh cho khớp"
                : `${gid}. ${meta ? meta.title : "Nhóm " + gid}`;

            html += `<section class="group-section" id="group-${gid}">`;
            html += `
                <div class="flex items-baseline justify-between gap-3 mb-3 px-1">
                    <h2 class="text-lg sm:text-xl font-bold font-quicksand text-slate-900">${escapeHtml(heading)}</h2>
                    <span class="text-xs font-bold text-slate-400 whitespace-nowrap font-quicksand">${items.length} mục</span>
                </div>
                <div class="space-y-3.5">
            `;

            items.forEach(item => {
                const dec = decisions[item.id] || "";
                const comment = comments[item.id] || "";
                const accent = dec ? `item-card-${dec}` : (item.needsVerify ? "item-card-verify" : "");
                const expanded = Boolean(comment.trim() !== "" || dec === "sua" || dec === "bo" || item.needsVerify);
                const placeholder = item.needsVerify
                    ? "Nhập xác nhận thực tế hoặc góp ý chỉnh sửa..."
                    : "Ghi chú chỉnh sửa hoặc ca thực tế bổ sung (nếu có)...";

                html += `
                    <article class="bento-card p-4 sm:p-6 border border-slate-100 ${accent}" id="item-card-${escapeHtml(item.id)}">
                        <div class="flex flex-wrap items-center gap-2 mb-2">
                            <span class="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-bold font-quicksand">${escapeHtml(item.id)}</span>
                            <h3 class="text-[15px] sm:text-base font-bold font-quicksand text-slate-900">${escapeHtml(item.title)}</h3>
                            ${item.needsVerify ? '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-bold font-quicksand"><span class="material-symbols-outlined text-[13px]">priority_high</span>Cần xác nhận thực tế</span>' : ""}
                        </div>

                        <p class="text-[14px] sm:text-[15px] text-slate-600 leading-relaxed mb-2.5">${escapeHtml(item.detail)}</p>

                        ${item.sourceRef ? `
                            <div class="flex items-start gap-1.5 text-xs text-slate-500 mb-3.5">
                                <span class="material-symbols-outlined text-[15px] text-slate-400 mt-0.5 flex-shrink-0">description</span>
                                <span><strong>Nguồn văn bản:</strong> ${escapeHtml(item.sourceRef)}</span>
                            </div>
                        ` : ""}

                        ${item.needsVerify ? `
                            <div class="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 mb-3.5 text-xs sm:text-sm text-amber-900 font-medium flex items-start gap-2">
                                <span class="material-symbols-outlined text-amber-600 text-[18px] mt-0.5 flex-shrink-0">help</span>
                                <span><strong>Câu hỏi cần chốt:</strong> ${escapeHtml(item.verifyQuestion)}</span>
                            </div>
                        ` : ""}

                        <div class="grid grid-cols-3 gap-1.5 sm:gap-2 mb-2.5">
                            <button type="button" onclick="setItemDecision('${escapeHtml(item.id)}', 'giu')" class="status-btn${dec === "giu" ? " is-keep" : ""} py-2 px-1.5 sm:px-2 rounded-xl font-bold font-quicksand text-[11.5px] sm:text-sm inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap">
                                <span class="material-symbols-outlined text-[16px]">check</span>
                                <span>Giữ nguyên</span>
                            </button>
                            <button type="button" onclick="setItemDecision('${escapeHtml(item.id)}', 'sua')" class="status-btn${dec === "sua" ? " is-edit" : ""} py-2 px-1.5 sm:px-2 rounded-xl font-bold font-quicksand text-[11.5px] sm:text-sm inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap">
                                <span class="material-symbols-outlined text-[16px]">edit</span>
                                <span>Chỉnh sửa</span>
                            </button>
                            <button type="button" onclick="setItemDecision('${escapeHtml(item.id)}', 'bo')" class="status-btn${dec === "bo" ? " is-drop" : ""} py-2 px-1.5 sm:px-2 rounded-xl font-bold font-quicksand text-[11.5px] sm:text-sm inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap">
                                <span class="material-symbols-outlined text-[16px]">close</span>
                                <span>Đề xuất bỏ</span>
                            </button>
                        </div>

                        <textarea
                            id="comment-${escapeHtml(item.id)}"
                            maxlength="1000"
                            placeholder="${escapeHtml(placeholder)}"
                            oninput="saveItemComment('${escapeHtml(item.id)}', this.value)"
                            class="comment-input${expanded ? " expanded" : ""} w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:border-primary focus:ring-1 focus:ring-primary focus:bg-white text-sm text-slate-800 resize-y"
                        >${escapeHtml(comment)}</textarea>
                    </article>
                `;
            });

            html += `</div></section>`;
        });

        container.innerHTML = html;
        updateProgress();
    }

    function updateProgress() {
        const scopeItems = getItemsForScope(selectedScopeId);
        const decidedCount = scopeItems.filter(it => Boolean(decisions[it.id])).length;
        const commentCount = scopeItems.filter(it => comments[it.id] && comments[it.id].trim() !== "").length;
        const verifyCount = scopeItems.filter(it => it.needsVerify).length;

        const prog = document.getElementById("progress-text");
        if (prog) prog.textContent = `Đã rà ${decidedCount} / ${scopeItems.length} mục · ${commentCount} ghi chú`;

        const sProg = document.getElementById("sidebar-progress-text");
        if (sProg) sProg.textContent = `Đã rà ${decidedCount} / ${scopeItems.length} mục · ${commentCount} ghi chú`;

        const verifyBtn = document.getElementById("filter-verify");
        if (verifyBtn) {
            verifyBtn.textContent = `Cần xác nhận (${verifyCount})`;
            verifyBtn.style.display = verifyCount > 0 ? "inline-flex" : "none";
        }
    }

    function syncGeneralUI() {
        const map = { "8 câu": "pin-8", "10 câu": "pin-10", "Ý kiến khác": "pin-other" };
        Object.keys(map).forEach(label => {
            const btn = document.getElementById(map[label]);
            if (btn) btn.classList.toggle("active", generalPinChoice === label);
        });
        const notesEl = document.getElementById("general-notes-input");
        if (notesEl && notesEl.value !== generalNotes) {
            notesEl.value = generalNotes;
        }
    }

    function setSubmitError(msg) {
        const banner = document.getElementById("submit-error-banner");
        const text = document.getElementById("submit-error-text");
        if (!banner || !text) return;
        if (!msg) {
            banner.classList.add("hidden");
            text.textContent = "";
        } else {
            text.textContent = msg;
            banner.classList.remove("hidden");
        }
    }

    function setSubmitLoading(loading) {
        isSubmitting = loading;
        const btn = document.getElementById("submit-btn");
        const icon = document.getElementById("submit-btn-icon");
        const label = document.getElementById("submit-btn-label");
        if (btn) btn.disabled = loading;
        if (icon) {
            icon.className = loading ? "spinner" : "material-symbols-outlined text-[20px]";
            icon.textContent = loading ? "" : "send";
        }
        if (label) label.textContent = loading ? "Đang xác thực & gửi..." : "Gửi góp ý";
    }

    function buildSummaryText() {
        const scopeObj = getScopeObj(selectedScopeId);
        const lines = [
            "GÓP Ý PHẦN 9 — CHÍNH SÁCH & QUY ĐỊNH",
            `Người góp ý: ${reviewerName}`,
            `Phạm vi: ${scopeObj.shortLabel}`,
            ""
        ];
        const items = getItemsForScope(selectedScopeId).filter(it => isItemTouched(it.id));
        items.forEach(it => {
            const dec = decisions[it.id] ? DECISION_LABELS[decisions[it.id]] : "Ghi chú";
            const cmt = (comments[it.id] || "").trim();
            lines.push(`- ${it.id}: ${dec}${cmt ? " | " + cmt : ""}`);
        });
        if (generalPinChoice || generalNotes.trim()) {
            lines.push(`[Góp ý chung] Ghim đề 30 câu: ${generalPinChoice || "Chưa chọn"}`);
            if (generalNotes.trim()) lines.push(`  Ghi chú: ${generalNotes.trim()}`);
        }
        return lines.join("\n");
    }

    // --- Event Handlers ---
    function startPhan9Review() {
        const input = document.getElementById("reviewer-name-input");
        const nameVal = input ? input.value.trim() : "";
        if (nameVal.length < 2) {
            alert("Vui lòng nhập họ và tên của bạn (tối thiểu 2 ký tự).");
            if (input) input.focus();
            return;
        }

        reviewerName = nameVal;
        activeFilter = "all";
        setSubmitError("");

        const scopeObj = getScopeObj(selectedScopeId);
        const nameEl = document.getElementById("sidebar-reviewer-name");
        if (nameEl) nameEl.textContent = reviewerName;
        const scopeEl = document.getElementById("display-scope-title");
        if (scopeEl) scopeEl.textContent = scopeObj.shortLabel;

        ["all", "verify", "touched"].forEach(f => {
            const btn = document.getElementById("filter-" + f);
            if (btn) btn.classList.toggle("active", f === "all");
        });

        renderChecklist();
        syncGeneralUI();
        saveDraftNow();
        showView("review-view");
    }

    function setActiveFilter(name) {
        activeFilter = name;
        ["all", "verify", "touched"].forEach(f => {
            const btn = document.getElementById("filter-" + f);
            if (btn) btn.classList.toggle("active", f === name);
        });
        renderChecklist();
    }

    function setItemDecision(itemId, value) {
        if (decisions[itemId] === value) {
            delete decisions[itemId];
        } else {
            decisions[itemId] = value;
        }

        const current = decisions[itemId] || "";
        const itemObj = getItemsForScope(selectedScopeId).find(it => it.id === itemId);
        const card = document.getElementById("item-card-" + itemId);
        if (card) {
            card.classList.remove("item-card-giu", "item-card-sua", "item-card-bo", "item-card-verify");
            if (current) card.classList.add("item-card-" + current);
            else if (itemObj && itemObj.needsVerify) card.classList.add("item-card-verify");

            const btns = card.querySelectorAll(".status-btn");
            if (btns.length === 3) {
                btns[0].classList.toggle("is-keep", current === "giu");
                btns[1].classList.toggle("is-edit", current === "sua");
                btns[2].classList.toggle("is-drop", current === "bo");
            }
        }

        const ta = document.getElementById("comment-" + itemId);
        if (ta) {
            const open = Boolean(ta.value.trim() !== "" || current === "sua" || current === "bo" || (itemObj && itemObj.needsVerify));
            ta.classList.toggle("expanded", open);
        }

        renderSidebarGroups(getItemsForScope(selectedScopeId));
        updateProgress();
        scheduleDraftSave();
    }

    function saveItemComment(itemId, value) {
        comments[itemId] = value;
        const ta = document.getElementById("comment-" + itemId);
        if (ta && value.trim() !== "") ta.classList.add("expanded");
        updateProgress();
        scheduleDraftSave();
    }

    function selectPinChoice(label) {
        generalPinChoice = generalPinChoice === label ? "" : label;
        syncGeneralUI();
        scheduleDraftSave();
    }

    async function submitPhan9Review() {
        if (isSubmitting) return;
        setSubmitError("");

        if (!reviewerName || reviewerName.length < 2) {
            setSubmitError("Vui lòng quay lại màn hình đầu và nhập họ tên.");
            return;
        }

        const scopeItems = getItemsForScope(selectedScopeId);
        const hasItem = scopeItems.some(it => isItemTouched(it.id));
        const hasGeneral = Boolean(generalPinChoice) || Boolean(generalNotes && generalNotes.trim() !== "");

        if (!hasItem && !hasGeneral) {
            setSubmitError("Vui lòng đánh dấu ít nhất 1 mục (Giữ nguyên / Chỉnh sửa / Đề xuất bỏ) hoặc nhập ghi chú trước khi gửi.");
            return;
        }

        setSubmitLoading(true);
        lastSummaryText = buildSummaryText();

        try {
            const powNonce = await solvePow(challengeToken, POW_PREFIX);
            const hpInput = document.getElementById("company-website-hp");
            const hpVal = hpInput ? hpInput.value : "";

            const res = await fetch(API_ENDPOINT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    challenge: challengeToken,
                    powNonce,
                    companyWebsite: hpVal,
                    reviewerName,
                    scopeId: selectedScopeId,
                    decisions,
                    comments,
                    generalPinChoice,
                    generalNotes
                })
            });

            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json.ok) {
                setSubmitError(json.error || "Chưa gửi được góp ý lúc này. Vui lòng thử lại sau ít giây.");
                setSubmitLoading(false);
                return;
            }

            try {
                localStorage.removeItem(DRAFT_KEY);
            } catch (e) {}

            const cf = document.getElementById("copy-feedback-text");
            if (cf) cf.textContent = "";

            setSubmitLoading(false);
            showView("success-view");
        } catch (err) {
            setSubmitError("Lỗi kết nối mạng. Bản nháp của bạn vẫn đang được giữ an toàn trên máy, vui lòng thử gửi lại.");
            setSubmitLoading(false);
        }
    }

    function copySummaryToClipboard() {
        const text = lastSummaryText || buildSummaryText();
        const fb = document.getElementById("copy-feedback-text");
        if (!text) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                if (fb) fb.textContent = "Đã sao chép bản tóm tắt góp ý.";
            }).catch(() => fallbackCopy(text, fb));
        } else {
            fallbackCopy(text, fb);
        }
    }

    function fallbackCopy(text, fb) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand("copy");
            if (fb) fb.textContent = "Đã sao chép bản tóm tắt góp ý.";
        } catch (e) {
            if (fb) fb.textContent = "Không tự sao chép được, vui lòng thử lại.";
        }
        document.body.removeChild(ta);
    }

    function handleChangeScope() {
        saveDraftNow();
        renderScopeCards();
        showView("setup-view");
    }

    function goHeaderHome() {
        if (DATA && DATA.scopes && DATA.scopes.length > 0) {
            saveDraftNow();
            renderScopeCards();
            showView("setup-view");
        }
    }

    function goBackToSetup() {
        decisions = {};
        comments = {};
        generalPinChoice = "";
        generalNotes = "";
        setSubmitError("");
        renderScopeCards();
        syncGeneralUI();
        bootstrapPhan9();
    }

    async function bootstrapPhan9() {
        showView("loading-view");
        try {
            const res = await fetch(API_ENDPOINT, {
                method: "GET",
                headers: { "Accept": "application/json" },
                cache: "no-store"
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json.ok || !json.data || !json.challenge) {
                const errEl = document.getElementById("load-error-text");
                if (errEl) errEl.textContent = json.error || "Không thể xác thực phiên góp ý lúc này. Vui lòng thử lại.";
                showView("error-view");
                return;
            }
            DATA = json.data;
            challengeToken = json.challenge;
            loadSavedDraft();

            const nameEl = document.getElementById("reviewer-name-input");
            if (nameEl && reviewerName) nameEl.value = reviewerName;

            renderScopeCards();
            syncGeneralUI();
            showView("setup-view");
        } catch (e) {
            const errEl = document.getElementById("load-error-text");
            if (errEl) errEl.textContent = "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và bấm Tải lại trang.";
            showView("error-view");
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        const notesEl = document.getElementById("general-notes-input");
        if (notesEl) {
            notesEl.addEventListener("input", () => {
                generalNotes = notesEl.value;
                scheduleDraftSave();
            });
        }
        bootstrapPhan9();
    });

    root.bootstrapPhan9 = bootstrapPhan9;
    root.selectScope = selectScope;
    root.startPhan9Review = startPhan9Review;
    root.setActiveFilter = setActiveFilter;
    root.setItemDecision = setItemDecision;
    root.saveItemComment = saveItemComment;
    root.selectPinChoice = selectPinChoice;
    root.submitPhan9Review = submitPhan9Review;
    root.copySummaryToClipboard = copySummaryToClipboard;
    root.handleChangeScope = handleChangeScope;
    root.goHeaderHome = goHeaderHome;
    root.goBackToSetup = goBackToSetup;
    root.toggleGuideModal = toggleGuideModal;
})(window);
