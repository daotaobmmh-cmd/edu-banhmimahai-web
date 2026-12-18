#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
scripts/lint_nhuongquyen_questions.py
L1 Deterministic Linter & Runtime Parity Gate for /nhuongquyen/
Enforces Sổ tay thực thi AI — 100 câu lý thuyết Má Hải (v2.1) & 1:1 Runtime Parity.
"""

import argparse
import json
import os
import re
import sys
from collections import Counter

if sys.platform.startswith("win"):
    sys.stdout.reconfigure(encoding="utf-8")

ENFORCED_RULE_IDS = ("RULE-NQ-V21-001", "RULE-NQ-PARITY-001")

ALL_ABOVE_RE = re.compile(
    r"(?:tất\s+cả|cả\s+(?:ba|3))\b.*?(?:trên|còn\s+lại|đều\s+đúng)",
    re.IGNORECASE,
)
ALL_WRONG_RE = re.compile(r"(?:tất\s+cả|cả\s+(?:ba|3))\s+đều\s+sai", re.IGNORECASE)
COMBINED_TWO_RE = re.compile(
    r"(?:đáp\s+án|cả(?:\s+hai|\s+2)?(?:\s+ý)?)\s*([a-d])\)?\s*(?:và|&)\s*([a-d])\)?",
    re.IGNORECASE,
)
NEG_STRICT_RE = re.compile(
    r"(?i:\bđâu\b|(?<!khi\s)\bnào\b).*?\bKHÔNG\s+(?i:đúng|nên|phù\s+hợp|đạt|còn\s+đạt|thuộc|được|phải|chính\s+xác)\b"
)
NEG_LOOSE_RE = re.compile(
    r"(?:\bđâu\b|(?<!khi\s)\bnào\b).*?\bkhông\s+(?:đúng|nên|phù\s+hợp|đạt|còn\s+đạt|thuộc|được|phải|chính\s+xác)\b",
    re.IGNORECASE,
)

# Tier 1 (L1 Hard Product Fact Errors -> exit 1)
# Keep persona/brand ('đối tác', 'VSF') in structural checks + undeniable product/operation facts below.
HARD_PRODUCT_FACT_ERRORS = [
    (r"\bchả\s+tươi\b", "Sai sự thật sản phẩm: dùng 'chả cá sợi'"),
    (r"\bchả\s+cá\s+tươi\b", "Sai sự thật sản phẩm: dùng 'chả cá sợi'"),
    (r"\bchả\s+cá\s+sợi\s+tươi\b", "Sai sự thật sản phẩm: dùng 'chả cá sợi'"),
]

# Tier 2 (Advisory Warnings -> non-blocking WARN_NQ_STYLE_OR_JARGON, exit 0)
# Never add everyday small-business Vietnamese words like 'hòa vốn', 'lâu dài' here.
ADVISORY_JARGON_TERMS = [
    # Group A: English loanwords with clear Vietnamese equivalents
    (r"\bchecklist\b", "Từ tiếng Anh 'checklist' — cân nhắc đổi sang tiếng Việt nếu người đọc chưa quen"),
    (r"\bfeedback\b", "Từ tiếng Anh 'feedback' — cân nhắc đổi sang 'góp ý/phản hồi'"),
    (r"\btip\b", "Từ tiếng Anh 'tip' — cân nhắc đổi sang 'mẹo'"),
    (r"\bdeal\b", "Từ tiếng Anh 'deal' — cân nhắc diễn đạt thuần Việt"),
    (r"\border\b", "Từ tiếng Anh 'order' — cân nhắc đổi sang 'đặt hàng'"),
    # Group B: Heavy academic finance jargon
    (r"biên\s+lợi\s+nhuận", "Thuật ngữ tài chính hàn lâm 'biên lợi nhuận' — cân nhắc diễn đạt đời thường"),
    (r"\bROI\b", "Thuật ngữ tài chính hàn lâm 'ROI' — cân nhắc diễn đạt đời thường"),
    (r"chuỗi\s+cung\s+ứng", "Thuật ngữ học thuật 'chuỗi cung ứng'"),
    (r"định\s+vị\s+thương\s+hiệu", "Thuật ngữ học thuật 'định vị thương hiệu'"),
    (r"vốn\s+lưu\s+động", "Thuật ngữ tài chính hàn lâm 'vốn lưu động'"),
    # Group C: Internal AI metaphors / jargon
    (r"tồn\s+kho\s+lá\s+chắn", "Thuật ngữ nội bộ 'tồn kho lá chắn'"),
    (r"chu\s+kỳ\s+chành\s+xe", "Thuật ngữ nội bộ 'chu kỳ chành xe'"),
    (r"bịt\s+mắt\s+tài\s+chính", "Ẩn dụ AI 'bịt mắt tài chính'"),
    (r"sức\s+khỏe\s+xe", "Ẩn dụ AI 'sức khỏe xe'"),
    (r"cặp\s+mắt\s+tài\s+chính", "Ẩn dụ AI 'cặp mắt tài chính'"),
]

ABBREVIATED_BANH_RE = re.compile(
    r"(?:^|[\s,.\"'(])(?:ổ|vỏ|ruột|làm|bán|đưa|gói|kẹp)\s+bánh(?!\s+(?:mì|xe)\b)",
    re.IGNORECASE,
)

CONTRAST_EXPLANATION_RE = re.compile(
    r"(?:các\s+cách\s+còn\s+lại\s+đều|ba\s+lựa\s+chọn\s+kia\s+đều|các\s+đáp\s+án\s+còn\s+lại\s+đều|các\s+phương\s+án\s+còn\s+lại\s+đều)",
    re.IGNORECASE,
)

HYGIENE_JUNK_RE = re.compile(
    r"(?:\*\*|<details|</details|<br\s*/?>|❌|💡|💬|xem\s+câu\s+\d+)",
    re.IGNORECASE,
)


def classify_v21_form(q, strict=True):
    qt = str(q.get("question", ""))
    opts = q.get("options", [])
    if strict:
        is_neg = bool(NEG_STRICT_RE.search(qt))
    else:
        is_neg = bool(NEG_LOOSE_RE.search(qt))

    if is_neg:
        return "NEGATIVE_KHONG"

    for o in opts:
        txt = str(o.get("text", ""))
        if ALL_ABOVE_RE.search(txt) and not ALL_WRONG_RE.search(txt):
            return "ALL_ABOVE"

    for o in opts:
        txt = str(o.get("text", ""))
        if COMBINED_TWO_RE.search(txt):
            return "COMBINED_TWO"

    return "ONE_RIGHT_THREE_WRONG"


def load_questions_from_file(file_path):
    ext = os.path.splitext(file_path)[1].lower()
    with open(file_path, "r", encoding="utf-8") as f:
        content = f.read()

    if ext == ".json":
        data = json.loads(content)
        if not isinstance(data, list):
            raise ValueError("JSON question bank must be an array")
        return data

    if ext == ".js":
        m = re.search(r"(?:const\s+QUESTIONS|window\.HOINHAP_QUESTIONS)\s*=\s*(\[.*\]);?", content, re.DOTALL)
        if not m:
            raise ValueError(f"Could not extract QUESTIONS array from {file_path}")
        return json.loads(m.group(1))

    if ext == ".md":
        return parse_markdown_v21(content)

    raise ValueError(f"Unsupported question bank extension: {ext}")


def parse_markdown_v21(text):
    pattern = re.compile(
        r"(?:^|\n)(?:###\s*)?(?:-\s*)?\*\*Câu\s*(\d+|N)\.\*\*\s*(.+?)(?=(?:\n(?:###\s*)?(?:-\s*)?\*\*Câu\s*(?:\d+|N)\.\*\*)|\Z)",
        re.DOTALL,
    )
    questions = []
    for idx, m in enumerate(pattern.finditer(text), 1):
        num = m.group(1)
        body = m.group(2).strip()
        lines = [ln.strip() for ln in body.splitlines() if ln.strip()]
        if not lines:
            continue

        q_prompt = lines[0]
        opts = []
        ans_key = ""
        exp_lines = []

        for ln in lines[1:]:
            opt_m = re.match(r"^(?:[*+-]\s*)?(?:\*\*)?([a-d])(?:\)|\.)(?:\*\*)?\s+(.+)$", ln, re.IGNORECASE)
            if opt_m and len(opts) < 4:
                opts.append({"key": opt_m.group(1).lower(), "text": opt_m.group(2).strip()})
                continue

            ans_m = re.match(
                r"^(?:>\s*)?(?:✅\s*)?\*\*Đáp án:\s*([a-d])\)\.\*\*\s*(.+)$",
                ln,
                re.IGNORECASE,
            )
            if ans_m:
                ans_key = ans_m.group(1).lower()
                exp_lines.append(ans_m.group(2).strip())
                continue

            if ans_key and not ln.startswith("---"):
                exp_lines.append(re.sub(r"^>\s*", "", ln))

        questions.append(
            {
                "id": f"md-{num}-{idx}",
                "stableId": f"md-{num}-{idx}",
                "sectionNo": 9,
                "sectionName": "Chính sách & Quy định Hợp tác – Vận hành",
                "question": q_prompt,
                "options": opts,
                "correctAnswer": ans_key,
                "explanation": "\n".join(exp_lines).strip(),
            }
        )
    return questions


def validate_single_question(q, strict=True):
    errors = []
    qid = str(q.get("id") or q.get("stableId") or "unknown")
    qt = str(q.get("question") or "")
    opts = q.get("options") or []
    ans = str(q.get("correctAnswer") or "").strip().lower()
    exp = str(q.get("explanation") or "")

    # 1. Structural invariants (always enforced)
    if not qt.strip():
        errors.append(("ERR_NQ_EMPTY_QUESTION", qid, "Câu hỏi không được để trống"))

    if len(opts) != 4 or [str(o.get("key", "")).lower() for o in opts] != ["a", "b", "c", "d"]:
        errors.append(("ERR_NQ_OPTIONS_STRUCTURE", qid, "Phải có đủ 4 phương án theo thứ tự a, b, c, d"))
    else:
        for o in opts:
            if not str(o.get("text", "")).strip():
                errors.append(("ERR_NQ_EMPTY_OPTION", qid, f"Phương án {o.get('key')} đang rỗng"))

    if ans not in {"a", "b", "c", "d"}:
        errors.append(("ERR_NQ_INVALID_ANSWER_KEY", qid, f"correctAnswer '{ans}' không hợp lệ"))

    if len(exp.strip()) < 15:
        errors.append(("ERR_NQ_EXPLANATION_TOO_SHORT", qid, "Giải thích quá ngắn (< 15 ký tự)"))

    full_text = " ".join([qt] + [str(o.get("text", "")) for o in opts] + [exp])

    if re.search(r"\bđối\s+tác\b", full_text, re.IGNORECASE):
        errors.append(("ERR_NQ_FORBIDDEN_PERSONA_OR_BRAND", qid, "Cấm dùng từ 'đối tác' trong đề; phải dùng 'anh chị'"))

    if re.search(r"\bVSF\b|Viet\s+Street\s+Food", full_text, re.IGNORECASE):
        errors.append(("ERR_NQ_FORBIDDEN_PERSONA_OR_BRAND", qid, "Cấm dùng 'VSF' / 'Viet Street Food' trong đề cho anh chị bán xe"))

    junk_m = HYGIENE_JUNK_RE.search(full_text)
    if junk_m:
        errors.append(("ERR_NQ_HYGIENE_JUNK", qid, f"Chứa ký tự/thẻ cấm '{junk_m.group(0)}'"))

    # Self-referential combined options and double-false paradox
    is_neg_loose = bool(NEG_LOOSE_RE.search(qt))
    all_above_keys = []
    combined_keys = []

    for o in opts:
        okey = str(o.get("key", "")).lower()
        otxt = str(o.get("text", ""))
        comb_m = COMBINED_TWO_RE.search(otxt)
        if comb_m:
            r1, r2 = comb_m.group(1).lower(), comb_m.group(2).lower()
            if r1 == okey or r2 == okey or r1 == r2:
                errors.append(("ERR_NQ_SELF_REF_COMBINED", qid, f"Phương án {okey} tự tham chiếu hoặc trùng chữ cái ({r1}, {r2})"))
            combined_keys.append(okey)

        if ALL_ABOVE_RE.search(otxt) and not ALL_WRONG_RE.search(otxt):
            all_above_keys.append(okey)
            if okey == "a" and re.search(r"\bý\s+trên\b|tất\s+cả\s+các\s+.*\s+trên", otxt, re.IGNORECASE):
                errors.append(("ERR_NQ_ALL_ABOVE_POSITION_WORDING", qid, "Phương án đặt ở vị trí a) không được viết 'ý trên'"))
            if strict and okey in {"b", "c"} and re.search(r"\bý\s+trên\b|tất\s+cả\s+các\s+.*\s+trên", otxt, re.IGNORECASE):
                errors.append(("ERR_NQ_ALL_ABOVE_POSITION_WORDING", qid, f"Phương án gộp đặt ở {okey}) phải viết 'ý còn lại' thay vì 'trên'"))

    if is_neg_loose and all_above_keys:
        errors.append(("ERR_NQ_DOUBLE_FALSE_PARADOX", qid, "Câu hỏi phủ định KHÔNG được chứa phương án 'Tất cả các ý trên'"))

    if not is_neg_loose:
        if len(all_above_keys) == 1 and ans != all_above_keys[0]:
            errors.append(("ERR_NQ_ALL_ABOVE_NOT_KEY", qid, f"Câu có phương án gộp toàn bộ ({all_above_keys[0]}) nhưng đáp án lại là '{ans}'"))
        if len(combined_keys) == 1 and ans != combined_keys[0]:
            errors.append(("ERR_NQ_COMBINED_NOT_KEY", qid, f"Câu có phương án gộp 2 ý ({combined_keys[0]}) nhưng đáp án lại là '{ans}'"))

    if not strict:
        return errors

    # 2. Strict Sổ tay v2.1 checks
    if is_neg_loose and not NEG_STRICT_RE.search(qt):
        errors.append(("ERR_NQ_KHONG_NOT_UPPERCASE", qid, "Câu hỏi phủ định phải viết IN HOA chữ 'KHÔNG'"))

    q_form = classify_v21_form(q, strict=True)
    if q_form == "ONE_RIGHT_THREE_WRONG":
        errors.append(("ERR_NQ_FORBIDDEN_1_RIGHT_3_WRONG", qid, "Cấm cấu trúc 1 đúng 3 sai; chỉ dùng 3 dạng chuẩn v2.1"))

    if any(ALL_WRONG_RE.search(str(o.get("text", ""))) for o in opts):
        errors.append(("ERR_NQ_FORBIDDEN_ALL_WRONG", qid, "Cấm bẫy 'Tất cả đều sai' theo Sổ tay v2.1"))

    if ";" in full_text or "—" in full_text or re.search(r"(?:^|\s)–(?:\s|$)", full_text):
        errors.append(("ERR_NQ_FORBIDDEN_PUNCTUATION", qid, "Cấm dấu chấm phẩy (;) và gạch ngang dài (—/–) trong đề và giải thích"))

    if CONTRAST_EXPLANATION_RE.search(exp):
        errors.append(("ERR_NQ_EXPLANATION_OPTION_CONTRAST", qid, "Cấm kết giải thích bằng câu đối chiếu máy móc các lựa chọn còn lại"))

    for pat, reason in HARD_PRODUCT_FACT_ERRORS:
        m = re.search(pat, full_text, re.IGNORECASE)
        if m:
            errors.append(("ERR_NQ_PROHIBITED_PRODUCT_FACT", qid, f"Phát hiện sai sự thật sản phẩm '{m.group(0)}': {reason}"))

    banh_m = ABBREVIATED_BANH_RE.search(full_text)
    if banh_m:
        errors.append(("ERR_NQ_ABBREVIATED_BANH", qid, f"Phải viết đủ 'bánh mì', không rút gọn thành 'bánh' ('{banh_m.group(0).strip()}')"))

    if "\n" in exp.strip():
        errors.append(("ERR_NQ_EXPLANATION_MULTIPARA", qid, "Giải thích chỉ được là 1 đoạn duy nhất"))

    sentence_count = len([s for s in re.split(r"[.!?]+", exp.strip()) if s.strip()])
    if sentence_count > 6:
        errors.append(("ERR_NQ_EXPLANATION_TOO_LONG", qid, f"Giải thích quá dài ({sentence_count} câu > 6 câu)"))

    return errors


def collect_style_warnings(q):
    """Non-blocking advisory warnings for English loanwords, heavy finance jargon & AI metaphors."""
    warnings = []
    qid = str(q.get("id") or q.get("stableId") or "unknown")
    qt = str(q.get("question") or "")
    opts = q.get("options") or []
    exp = str(q.get("explanation") or "")
    full_text = " ".join([qt] + [str(o.get("text", "")) for o in opts] + [exp])
    for pat, reason in ADVISORY_JARGON_TERMS:
        m = re.search(pat, full_text, re.IGNORECASE)
        if m:
            warnings.append({"code": "WARN_NQ_STYLE_OR_JARGON", "target": qid, "message": f"Gợi ý diễn đạt gần gũi hơn ('{m.group(0)}'): {reason}"})
    return warnings


def validate_strict_batch_distribution(questions):
    errors = []
    n = len(questions)
    if n == 0:
        return [("ERR_NQ_EMPTY_BATCH", "batch", "Danh sách câu hỏi rỗng")]

    keys = [str(q.get("correctAnswer", "")).lower() for q in questions]
    key_counts = Counter(keys)
    all_keys = [key_counts.get(k, 0) for k in ("a", "b", "c", "d")]

    if n >= 8:
        if max(all_keys) - min(all_keys) > 1:
            errors.append(("ERR_NQ_KEY_IMBALANCE", "batch", f"Phân bổ đáp án a/b/c/d mất cân đối: {dict((k, key_counts.get(k, 0)) for k in 'abcd')}"))

        streak = 1
        for i in range(1, n):
            if keys[i] == keys[i - 1]:
                streak += 1
                if streak > 2:
                    errors.append(("ERR_NQ_KEY_STREAK_GT_2", questions[i].get("id", f"#{i+1}"), f"Đáp án '{keys[i]}' lặp {streak} câu liên tiếp (> 2)"))
            else:
                streak = 1

    forms = Counter(classify_v21_form(q, strict=True) for q in questions)
    all_above_qs = [q for q in questions if classify_v21_form(q, strict=True) == "ALL_ABOVE"]
    if len(all_above_qs) >= 4:
        all_above_d = sum(1 for q in all_above_qs if str(q.get("correctAnswer", "")).lower() == "d")
        if all_above_d == len(all_above_qs):
            errors.append(("ERR_NQ_ALL_ABOVE_LOCKED_D", "batch", "100% câu 'Tất cả các ý...' đang cố định ở d; phải đảo sang a/b/c bằng 'Tất cả các ý còn lại đều đúng'"))

    if n >= 10:
        pct_all = forms.get("ALL_ABOVE", 0) / n * 100
        pct_comb = forms.get("COMBINED_TWO", 0) / n * 100
        pct_neg = forms.get("NEGATIVE_KHONG", 0) / n * 100
        if not (40.0 <= pct_all <= 60.0):
            errors.append(("ERR_NQ_FORM_RATIO_ALL_ABOVE", "batch", f"Tỷ lệ 'Tất cả các ý trên' = {pct_all:.1f}% (chuẩn 40%–60%, mục tiêu 50%)"))
        if not (20.0 <= pct_comb <= 40.0):
            errors.append(("ERR_NQ_FORM_RATIO_COMBINED", "batch", f"Tỷ lệ 'Đáp án gộp 2 ý' = {pct_comb:.1f}% (chuẩn 20%–40%, mục tiêu 30%)"))
        if not (10.0 <= pct_neg <= 30.0):
            errors.append(("ERR_NQ_FORM_RATIO_NEGATIVE", "batch", f"Tỷ lệ 'Chọn KHÔNG đúng' = {pct_neg:.1f}% (chuẩn 10%–30%, mục tiêu 20%)"))

    return errors


def check_runtime_parity(repo_dir):
    errors = []

    api_path = os.path.join(repo_dir, "api", "franchise-quiz-result.js")
    if not os.path.exists(api_path):
        errors.append(("ERR_NQ_API_MISSING", "api/franchise-quiz-result.js", "Thiếu API chấm điểm"))
    else:
        api_txt = open(api_path, encoding="utf-8").read()
        if "!== 130" in api_txt:
            errors.append(("ERR_NQ_API_HARDCODED_130", "api/franchise-quiz-result.js", "Vẫn còn khóa cứng '!== 130' trong API"))

    app_path = os.path.join(repo_dir, "nhuongquyen", "app.js")
    if not os.path.exists(app_path):
        errors.append(("ERR_NQ_APP_MISSING", "nhuongquyen/app.js", "Thiếu app.js"))
    else:
        app_txt = open(app_path, encoding="utf-8").read()
        if "policy-" not in app_txt or "sectionNo >= 9" not in app_txt:
            errors.append(("ERR_NQ_APP_MISSING_POLICY_ROUTING", "nhuongquyen/app.js", "Thiếu cơ chế tách Phần 9 (policy- / sectionNo >= 9) trong app.js"))
        if "shuffleQuestionOptionsForTest" not in app_txt:
            errors.append(("ERR_NQ_APP_MISSING_OPTION_SHUFFLE", "nhuongquyen/app.js", "Thiếu cơ chế trộn phương án an toàn khi thi (shuffleQuestionOptionsForTest) trong app.js"))

    html_path = os.path.join(repo_dir, "nhuongquyen", "index.html")
    if not os.path.exists(html_path):
        errors.append(("ERR_NQ_HTML_MISSING", "nhuongquyen/index.html", "Thiếu index.html"))
    else:
        html_txt = open(html_path, encoding="utf-8").read()
        if 'name="viewport"' not in html_txt or "width=device-width" not in html_txt:
            errors.append(("ERR_NQ_HTML_MISSING_VIEWPORT", "nhuongquyen/index.html", "Thiếu thẻ meta viewport chuẩn mobile"))
        if "Học theo 8 phần" in html_txt:
            errors.append(("ERR_NQ_HTML_HARDCODED_8_SECTIONS", "nhuongquyen/index.html", "Vẫn còn chữ tĩnh 'Học theo 8 phần' trong Guide Modal"))

    return errors


def lint_live_workspace(repo_dir):
    all_errors = []
    q_path = os.path.join(repo_dir, "nhuongquyen", "questions.js")
    questions = load_questions_from_file(q_path)

    # Unique IDs
    ids = [str(q.get("id", "")) for q in questions]
    stable_ids = [str(q.get("stableId", "")) for q in questions]
    if len(ids) != len(set(ids)) or len(stable_ids) != len(set(stable_ids)):
        all_errors.append(("ERR_NQ_DUPLICATE_ID", "questions.js", "Phát hiện id hoặc stableId bị trùng lặp"))

    theory_qs = [q for q in questions if str(q.get("id", "")).startswith("theory-")]
    practice_qs = [q for q in questions if str(q.get("id", "")).startswith("practice-")]
    policy_qs = [q for q in questions if str(q.get("id", "")).startswith("policy-") or int(q.get("sectionNo") or 0) >= 9]

    # Structural check on all existing questions + strict check on all policy_qs
    for q in theory_qs + practice_qs:
        all_errors.extend(validate_single_question(q, strict=False))

    # Ratchet debt ceilings for legacy questions (theory + practice)
    legacy_qs = theory_qs + practice_qs
    legacy_semicolons = sum(
        1 for q in legacy_qs
        if ";" in " ".join([q.get("question", ""), q.get("explanation", "")] + [o.get("text", "") for o in q.get("options", [])])
    )
    legacy_dashes = sum(
        1 for q in legacy_qs
        if ("—" in " ".join([q.get("question", ""), q.get("explanation", "")] + [o.get("text", "") for o in q.get("options", [])])
            or "–" in " ".join([q.get("question", ""), q.get("explanation", "")] + [o.get("text", "") for o in q.get("options", [])]))
    )
    legacy_all_wrong = sum(
        1 for q in legacy_qs
        if any(ALL_WRONG_RE.search(o.get("text", "")) for o in q.get("options", []))
    )
    legacy_theory_1r3w = sum(
        1 for q in theory_qs
        if classify_v21_form(q, strict=False) == "ONE_RIGHT_THREE_WRONG"
    )

    if legacy_semicolons > 4:
        all_errors.append(("ERR_NQ_DEBT_RATCHET_SEMICOLON", "legacy", f"Nợ dấu ';' tăng lên {legacy_semicolons} (> 4)"))
    if legacy_dashes > 2:
        all_errors.append(("ERR_NQ_DEBT_RATCHET_DASH", "legacy", f"Nợ gạch ngang tăng lên {legacy_dashes} (> 2)"))
    if legacy_all_wrong > 1:
        all_errors.append(("ERR_NQ_DEBT_RATCHET_ALL_WRONG", "legacy", f"Nợ 'Tất cả đều sai' tăng lên {legacy_all_wrong} (> 1)"))
    if legacy_theory_1r3w > 17:
        all_errors.append(("ERR_NQ_DEBT_RATCHET_1R3W", "theory", f"Nợ câu 1 đúng 3 sai tăng lên {legacy_theory_1r3w} (> 17)"))

    # Practice 1..30 must preserve exact v2.1 form & key balance
    if len(practice_qs) == 30:
        p_forms = Counter(classify_v21_form(q, strict=False) for q in practice_qs)
        p_keys = Counter(str(q.get("correctAnswer", "")).lower() for q in practice_qs)
        if p_forms.get("ONE_RIGHT_THREE_WRONG", 0) != 0:
            all_errors.append(("ERR_NQ_PRACTICE_REGRESSION", "practice", "practice-1..30 xuất hiện câu 1 đúng 3 sai"))
        if max(p_keys.get(k, 0) for k in "abcd") - min(p_keys.get(k, 0) for k in "abcd") > 1:
            all_errors.append(("ERR_NQ_PRACTICE_KEY_IMBALANCE", "practice", f"practice-1..30 mất cân đối đáp án: {dict(p_keys)}"))

    # Strict v2.1 enforcement on all Section 9 policy-* questions
    all_warnings = []
    if policy_qs:
        for q in policy_qs:
            all_errors.extend(validate_single_question(q, strict=True))
            all_warnings.extend(collect_style_warnings(q))
        all_errors.extend(validate_strict_batch_distribution(policy_qs))

    # 1:1 Runtime parity check
    all_errors.extend(check_runtime_parity(repo_dir))

    return {
        "status": "PASSED" if not all_errors else "FAILED",
        "enforced_rules": list(ENFORCED_RULE_IDS),
        "total_questions": len(questions),
        "counts": {"theory": len(theory_qs), "practice": len(practice_qs), "policy": len(policy_qs)},
        "legacy_debt": {
            "semicolons": legacy_semicolons,
            "dashes": legacy_dashes,
            "all_wrong": legacy_all_wrong,
            "theory_1_right_3_wrong": legacy_theory_1r3w,
        },
        "warnings": all_warnings,
        "errors": [{"code": c, "target": t, "message": msg} for c, t, msg in all_errors],
    }


def lint_strict_file(file_path):
    questions = load_questions_from_file(file_path)
    all_errors = []
    all_warnings = []
    for q in questions:
        all_errors.extend(validate_single_question(q, strict=True))
        all_warnings.extend(collect_style_warnings(q))
    all_errors.extend(validate_strict_batch_distribution(questions))
    return {
        "status": "PASSED" if not all_errors else "FAILED",
        "enforced_rules": list(ENFORCED_RULE_IDS),
        "file": file_path,
        "total_questions": len(questions),
        "forms": dict(Counter(classify_v21_form(q, strict=True) for q in questions)),
        "answers": dict(Counter(str(q.get("correctAnswer", "")).lower() for q in questions)),
        "warnings": all_warnings,
        "errors": [{"code": c, "target": t, "message": msg} for c, t, msg in all_errors],
    }


def _make_q(qid, prompt, opts_dict, ans, exp):
    return {
        "id": qid,
        "stableId": qid,
        "sectionNo": 9,
        "sectionName": "Chính sách & Quy định Hợp tác – Vận hành",
        "question": prompt,
        "options": [{"key": k, "text": opts_dict[k]} for k in ("a", "b", "c", "d")],
        "correctAnswer": ans,
        "explanation": exp,
    }


def run_self_test():
    # 1. Clean 10-question strict v2.1 batch: 5 ALL_ABOVE (a,b,c,d), 3 COMBINED_TWO, 2 NEGATIVE_KHONG
    # Key counts: a:3, b:3, c:2, d:2 -> max-min = 1, streak <= 2
    clean_batch = [
        _make_q("p1", "Trước khi gửi đơn hàng mới, anh chị cần kiểm tra những gì?",
                {"a": "Tất cả các ý còn lại đều đúng.", "b": "Kiểm tra lại địa chỉ giao hàng.", "c": "Kiểm tra đủ số lượng từng món.", "d": "Kiểm tra đúng khung giờ nhận đơn."},
                "a", "Kiểm tra kỹ giúp đơn đi đúng lịch ngay từ đầu. Kho dễ chuẩn bị đủ hàng gửi cho anh chị."),
        _make_q("p2", "Khi muốn đổi thông tin xuất hóa đơn VAT, anh chị cần làm gì?",
                {"a": "Gọi hoặc nhắn cho bộ phận hỗ trợ của Má Hải.", "b": "Tất cả các ý còn lại đều đúng.", "c": "Cung cấp đúng mã số thuế hoặc căn cước mới.", "d": "Chờ xác nhận trước khi chốt đơn tiếp theo."},
                "b", "Thông tin hóa đơn gắn liền với hồ sơ thuế nên cần Má Hải xác minh. Anh chị không tự đổi tên pháp nhân trên ứng dụng."),
        _make_q("p3", "Khi phát hiện hàng giao tới bị lỗi, anh chị cần xử lý thế nào?",
                {"a": "Giữ nguyên phần hàng lỗi trong tủ lạnh.", "b": "Báo ngay cho đường dây nóng của Má Hải.", "c": "Tất cả các ý còn lại đều đúng.", "d": "Gửi kèm đoạn quay video lúc mở thùng hàng."},
                "c", "Giữ nguyên mẫu lạnh và video mở thùng giúp Má Hải đối chiếu nhanh. Nhờ đó quyền lợi đổi trả của anh chị được giải quyết gọn hơn."),
        _make_q("p4", "Khi nhận hàng giao qua chành xe, anh chị cần lưu ý những điểm nào?",
                {"a": "Phí thùng xốp tính theo quy định hiện hành.", "b": "Cước nhà xe về điểm bán do anh chị tự trả.", "c": "Đơn quà tặng vẫn có thể phát sinh phí giao hàng.", "d": "Tất cả các ý trên đều đúng."},
                "d", "Nắm rõ các khoản phí chành xe giúp anh chị chủ động tiền mặt khi nhận hàng. Điều này tránh hiểu nhầm lúc hàng về bến."),
        _make_q("p5", "Khi chọn nhận xe tại kho, anh chị nhận được hỗ trợ nào?",
                {"a": "Được hỗ trợ phí vận chuyển trừ vào đơn hàng đầu.", "b": "Áp dụng cho cả xe chưa lắp và xe lắp sẵn.", "c": "Áp dụng cho gói chỉ lấy bộ nhận diện.", "d": "Đáp án a và b đều đúng."},
                "d", "Nhận xe tại kho giúp tiết kiệm thời gian chờ đợi. Khoản hỗ trợ sẽ được trừ thẳng vào đơn nguyên liệu đầu tiên của anh chị."),
        _make_q("p6", "Việc nào dưới đây KHÔNG đúng khi thanh toán tiền đơn hàng?",
                {"a": "Quét đúng mã chuyển khoản riêng của đơn vừa đặt.", "b": "Chuyển đủ tiền trước khi kho lên lịch giao hàng.", "c": "Khách ở tỉnh chọn trả tiền mặt lúc nhận hàng.", "d": "Kiểm tra kỹ số tiền trước khi bấm chuyển."},
                "c", "Đơn hàng đi tỉnh yêu cầu thanh toán trước để kho chốt lịch xuất hàng đúng hẹn. Hình thức trả tiền mặt không áp dụng cho tuyến tỉnh."),
        _make_q("p7", "Khi cần hỗ trợ trong lúc bán hàng, anh chị liên hệ kênh nào đúng?",
                {"a": "Đường dây nóng chăm sóc khách hàng của Má Hải.", "b": "Trang Zalo chính thức của Bánh Mì Má Hải.", "c": "Đáp án a và b đều đúng.", "d": "Gọi lại số cá nhân của người từng tư vấn mở xe."},
                "c", "Bộ phận chăm sóc khách hàng nắm toàn bộ lịch sử đơn hàng của anh chị. Liên hệ đúng đầu mối giúp xử lý sự cố nhanh hơn nhiều."),
        _make_q("p8", "Khi đặt hàng bằng bánh xe đẩy ở xa kho, anh chị nên giữ điều gì?",
                {"a": "Thủ sẵn chả cá sợi đủ bán vài ngày.", "b": "Đáp án a và d đều đúng.", "c": "Tự ý mua chả cá bên ngoài bỏ vào bán tạm.", "d": "Giữ vỏ bánh mì trong tủ chắn gió khô ráo."},
                "b", "Chả cá sợi phải lấy đúng nguồn Má Hải để đảm bảo đồng đều hương vị. Chuẩn bị bánh mì và hàng dự trữ giúp xe bán liên tục."),
        _make_q("p9", "Việc nào dưới đây KHÔNG được phép khi anh chị muốn dời điểm bán?",
                {"a": "Tự ý dời sang vị trí mới mà chưa báo Má Hải.", "b": "Báo trước cho Má Hải kiểm tra khoảng cách điểm bán.", "c": "Chờ xác nhận vị trí mới đạt chuẩn an toàn.", "d": "Ký phụ lục cập nhật địa chỉ mới với Má Hải."},
                "a", "Mỗi điểm bán có khoảng cách bảo vệ riêng để không đụng xe khác trong hệ thống. Anh chị cần báo trước để Má Hải đo lại rồi mới dời."),
        _make_q("p10", "Khi làm bánh mì tại xe đẩy, anh chị cần nhớ những quy định nào?",
                 {"a": "Mặc áo, nón và tạp dề sạch sẽ khi đứng bán.", "b": "Gói bánh mì vào túi giấy rồi mới bỏ túi nilon.", "c": "Cất chả cá đã rã đông lại vào ngăn đông cuối ca.", "d": "Tất cả các ý còn lại đều đúng."},
                 "d", "Thực ra câu này bị sai nếu giữ lại."),
    ]
    # Fix p10 to valid ALL_ABOVE at a (so counts: p1=a,p2=b,p3=c,p4=d,p5=d,p6=c,p7=c? wait check counts!)
    clean_batch[9] = _make_q(
        "p10",
        "Để giữ hình ảnh sạch sẽ khi đứng bán, anh chị cần nhớ những việc nào?",
        {
            "a": "Tất cả các ý còn lại đều đúng.",
            "b": "Mặc áo, nón và tạp dề gọn gàng suốt ca bán.",
            "c": "Gói bánh mì bằng túi giấy sạch bên trong túi nilon.",
            "d": "Giữ dụng cụ và mặt xe đẩy luôn lau chùi sạch khô.",
        },
        "a",
        "Đồng phục gọn gàng và bao bì hai lớp tạo thiện cảm ngay cho người mua. Giữ mặt xe sạch khô cũng giúp anh chị thao tác làm bánh mì nhanh hơn.",
    )
    # Check counts of clean_batch: p1=a, p2=b, p3=c, p4=d, p5=d, p6=c, p7=c, p8=b, p9=a, p10=a -> a:3, b:2, c:3, d:2; streaks max 2
    batch_errs = []
    for q in clean_batch:
        batch_errs.extend(validate_single_question(q, strict=True))
    batch_errs.extend(validate_strict_batch_distribution(clean_batch))
    assert not batch_errs, f"Clean 10-question batch failed unexpectedly: {batch_errs}"

    # 2. Markdown parser test (clean v2.1 block)
    md_sample = """### **Câu 1.** Khi nhận xe lắp ráp từ Má Hải, anh chị cần làm gì để giữ quyền bảo hành?

* **a)** Quay video liền mạch từ lúc mở thùng tới lúc lắp xong.
* **b)** Giữ lại đầy đủ giấy tờ mua xe khi liên hệ hỗ trợ.
* **c)** Đáp án a và b đều đúng.
* **d)** Mở thùng kiểm tra xong rồi mới quay chụp phần bị lỗi.

> **Đáp án: c).** Video quay liền mạch từ lúc mở thùng là bằng chứng rõ nhất nếu xe có lỗi từ vận chuyển. Giữ đủ thông tin giúp bộ phận hỗ trợ đối chiếu nhanh cho anh chị.
"""
    parsed_md = parse_markdown_v21(md_sample)
    assert len(parsed_md) == 1, f"Markdown parser expected 1 question, got {len(parsed_md)}"
    md_errs = validate_single_question(parsed_md[0], strict=True)
    assert not md_errs, f"Clean markdown block failed validation: {md_errs}"

    # 3. Negative matrix assertions
    def assert_catches(q, expected_code, label):
        errs = validate_single_question(q, strict=True)
        codes = {e[0] for e in errs}
        assert expected_code in codes, f"[{label}] Expected {expected_code}, got {codes} ({errs})"

    # 3.1: 1 right 3 wrong
    assert_catches(
        _make_q("neg1", "Giá bán tối thiểu gợi ý một ổ bánh mì là bao nhiêu?",
                {"a": "15.000đ", "b": "10.000đ", "c": "8.000đ", "d": "5.000đ"},
                "a", "Mức này giúp anh chị giữ được tiền lời ổn định trên từng ổ bánh mì."),
        "ERR_NQ_FORBIDDEN_1_RIGHT_3_WRONG",
        "1-right-3-wrong",
    )
    # 3.2: All wrong
    assert_catches(
        _make_q("neg2", "Khi đặt hàng sai giờ thì sao?",
                {"a": "Chờ sang ngày hôm sau xử lý.", "b": "Đơn chuyển sang ngày kế tiếp.", "c": "Đáp án a và b đều đúng.", "d": "Tất cả đều sai."},
                "c", "Đặt sau giờ chốt đơn thì hệ thống sẽ chuyển sang ngày làm việc tiếp theo cho anh chị."),
        "ERR_NQ_FORBIDDEN_ALL_WRONG",
        "all-wrong",
    )
    # 3.3: Forbidden persona 'đối tác' / 'VSF'
    assert_catches(
        _make_q("neg3", "Khi hợp tác, đối tác cần làm gì với VSF?",
                {"a": "Đặt hàng qua ứng dụng.", "b": "Thanh toán trước.", "c": "Đáp án a và b đều đúng.", "d": "Chờ nhận hàng không cần đặt."},
                "c", "Anh chị cần đặt hàng và thanh toán trước để kho chuẩn bị kịp tiến độ."),
        "ERR_NQ_FORBIDDEN_PERSONA_OR_BRAND",
        "doi-tac-vsf",
    )
    # 3.4: Semicolon and em-dash
    assert_catches(
        _make_q("neg4", "Quy định giao hàng như thế nào?",
                {"a": "Đặt hôm nay; giao ngày mai.", "b": "Thanh toán trước — đủ tiền mới giao.", "c": "Đáp án a và b đều đúng.", "d": "Giao ngay trong ngày."},
                "c", "Kho cần thời gian chuẩn bị đơn hàng cho anh chị trước khi xuất kho."),
        "ERR_NQ_FORBIDDEN_PUNCTUATION",
        "semicolon-dash",
    )
    # 3.5: Contrast ending in explanation
    assert_catches(
        _make_q("neg5", "Điều nào KHÔNG đúng khi bảo quản chả cá sợi?",
                {"a": "Cất ngăn đông khi chưa bán.", "b": "Rã đông ngăn mát qua đêm.", "c": "Xem hạn dùng trên bịch.", "d": "Cấp đông lại phần đã rã đông."},
                "d", "Không cấp đông lại chả đã rã đông vì dễ hỏng. Ba lựa chọn kia đều đúng chuẩn."),
        "ERR_NQ_EXPLANATION_OPTION_CONTRAST",
        "contrast-explanation",
    )
    # 3.6: Abbreviated 'bánh' without 'mì' (while 'bánh xe' MUST NOT trigger!)
    ok_banh_xe = _make_q(
        "ok_bx",
        "Khi kiểm tra bánh xe đẩy trước giờ bán, anh chị cần chú ý gì?",
        {"a": "Đáp án b và c đều đúng.", "b": "Xem bánh xe có bị kẹt hoặc bung ốc không.", "c": "Kiểm tra lớp cao su bánh xe có nứt không.", "d": "Tháo hết bánh xe ra khỏi khung."},
        "a",
        "Kiểm tra bánh xe kỹ giúp anh chị đẩy xe an toàn và bán bánh mì ổn định mỗi ngày.",
    )
    bx_errs = validate_single_question(ok_banh_xe, strict=True)
    assert not bx_errs, f"'bánh xe' falsely triggered error: {bx_errs}"

    assert_catches(
        _make_q("neg6", "Làm thế nào để làm bánh nhanh hơn vào buổi sáng?",
                {"a": "Chuẩn bị sẵn rau dưa.", "b": "Chiên sẵn một mẻ vừa đủ.", "c": "Đáp án a và b đều đúng.", "d": "Đợi khách tới mới bật bếp."},
                "c", "Chuẩn bị sẵn rau dưa và chả nóng giúp anh chị phục vụ kịp giờ cao điểm."),
        "ERR_NQ_ABBREVIATED_BANH",
        "abbreviated-banh",
    )
    # 3.7: Self-referential option
    assert_catches(
        _make_q("neg7", "Trước khi bán cần kiểm tra gì?",
                {"a": "Kiểm tra bình gas.", "b": "Kiểm tra chả cá sợi.", "c": "Đáp án a và c đều đúng.", "d": "Không cần kiểm tra gì."},
                "c", "Kiểm tra gas và chả cá giúp buổi bán của anh chị diễn ra suôn sẻ."),
        "ERR_NQ_SELF_REF_COMBINED",
        "self-ref-combined",
    )
    # 3.8: Double-false paradox
    assert_catches(
        _make_q("neg8", "Cách nào KHÔNG đúng khi bán bánh mì?",
                {"a": "Mặc đồng phục sạch sẽ.", "b": "Gói bánh mì hai lớp.", "c": "Đeo găng tay khi làm.", "d": "Tất cả các ý trên đều đúng."},
                "c", "Anh chị luôn phải giữ vệ sinh sạch sẽ từ đồng phục đến bao bì."),
        "ERR_NQ_DOUBLE_FALSE_PARADOX",
        "double-false-paradox",
    )
    # 3.9: 'ý trên' placed at option a
    assert_catches(
        _make_q("neg9", "Kênh liên hệ chính thức gồm những gì?",
                {"a": "Tất cả các ý trên đều đúng.", "b": "Trang web chính thức.", "c": "Đường dây nóng Má Hải.", "d": "Trang Facebook tích xanh."},
                "a", "Ba kênh này giúp anh chị kiểm tra thông tin chính thống của Má Hải."),
        "ERR_NQ_ALL_ABOVE_POSITION_WORDING",
        "y-tren-at-a",
    )
    # 3.10: Key streak > 2
    streak_batch = [
        _make_q(f"s{i}", "Khi đặt hàng anh chị cần làm gì?",
                {"a": "Đặt qua ứng dụng.", "b": "Thanh toán trước.", "c": "Kiểm tra địa chỉ.", "d": "Tất cả các ý trên đều đúng."},
                "d", "Thực hiện đủ các bước trên giúp đơn hàng của anh chị được xử lý nhanh.")
        for i in range(1, 9)
    ]
    streak_errs = validate_strict_batch_distribution(streak_batch)
    streak_codes = {e[0] for e in streak_errs}
    assert "ERR_NQ_KEY_STREAK_GT_2" in streak_codes, f"Expected ERR_NQ_KEY_STREAK_GT_2, got {streak_codes}"
    assert "ERR_NQ_ALL_ABOVE_LOCKED_D" in streak_codes, f"Expected ERR_NQ_ALL_ABOVE_LOCKED_D, got {streak_codes}"

    # 3.11: Everyday business terms ('hòa vốn', 'lâu dài') MUST NOT error or warn
    ok_everyday = _make_q(
        "ok_everyday",
        "Để xe bánh mì nhanh hòa vốn và bán được lâu dài, anh chị cần giữ điều gì?",
        {"a": "Tất cả các ý còn lại đều đúng.", "b": "Giữ chất lượng chả cá sợi ổn định mỗi ngày.", "c": "Tính đủ chi phí nhập hàng vào cuối ngày.", "d": "Giữ thái độ niềm nở với khách quen."},
        "a",
        "Nắm rõ mức hòa vốn giúp anh chị tính toán tiền hàng và bán lâu dài ngoài điểm bán.",
    )
    ev_errs = validate_single_question(ok_everyday, strict=True)
    ev_warns = collect_style_warnings(ok_everyday)
    assert not ev_errs and not ev_warns, f"Everyday terms triggered unexpected error/warning: errs={ev_errs}, warns={ev_warns}"

    # 3.12: Advisory English/finance jargon ('ROI', 'checklist') warns without L1 hard error
    adv_jargon = _make_q(
        "adv_jargon",
        "Để theo dõi ROI và checklist mở hàng buổi sáng, anh chị cần kiểm tra gì?",
        {"a": "Kiểm tra số lượng chả cá sợi.", "b": "Đáp án a và c đều đúng.", "c": "Kiểm tra bình gas và dầu chiên.", "d": "Không cần kiểm tra gì."},
        "b",
        "Kiểm tra đủ nguyên liệu và dụng cụ giúp ca bán buổi sáng diễn ra suôn sẻ.",
    )
    adv_errs = validate_single_question(adv_jargon, strict=True)
    adv_warns = collect_style_warnings(adv_jargon)
    assert not adv_errs, f"Advisory jargon should not trigger L1 hard error, got: {adv_errs}"
    assert len(adv_warns) >= 2 and all(w["code"] == "WARN_NQ_STYLE_OR_JARGON" for w in adv_warns), f"Expected >=2 advisory warnings, got: {adv_warns}"

    # 3.13: Hard product fact ('chả cá tươi') triggers ERR_NQ_PROHIBITED_PRODUCT_FACT
    assert_catches(
        _make_q("neg10", "Khi nhập chả cá tươi về bán, anh chị bảo quản thế nào?",
                {"a": "Cất ngăn đông.", "b": "Rã đông ngăn mát.", "c": "Đáp án a và b đều đúng.", "d": "Để ngoài nắng."},
                "c", "Chả cá sợi cần được bảo quản đúng nhiệt độ để giữ hương vị."),
        "ERR_NQ_PROHIBITED_PRODUCT_FACT",
        "hard-product-fact",
    )

    # 3.14: 'Cả hai ý a và b đều đúng.' classified cleanly as COMBINED_TWO
    q_comb_y = _make_q(
        "ok_comb_y",
        "Khi giao hàng đi tỉnh, anh chị cần lưu ý gì?",
        {"a": "Thanh toán trước khi kho xuất đơn.", "b": "Kiểm tra kỹ địa chỉ chành xe.", "c": "Cả hai ý a và b đều đúng.", "d": "Chọn trả tiền mặt cho tài xế giao nội thành."},
        "c",
        "Chốt rõ thanh toán và địa chỉ chành xe giúp đơn tỉnh đi đúng chuyến cho anh chị.",
    )
    assert classify_v21_form(q_comb_y, strict=True) == "COMBINED_TWO", "Expected COMBINED_TWO for 'Cả hai ý a và b...'"
    assert not validate_single_question(q_comb_y, strict=True), "Expected 0 errors on 'Cả hai ý a và b...'"

    print("[ PASS ] lint_nhuongquyen_questions.py self-test PASSED 100% (clean 10-Q + MD parser + 14 invariants)")
    return 0


def main():
    parser = argparse.ArgumentParser(description="L1 Linter & Runtime Parity Gate for /nhuongquyen/ (Sổ tay v2.1)")
    parser.add_argument("--self-test", action="store_true", help="Run built-in L1 positive + negative self-test matrix")
    parser.add_argument("--file", type=str, default=None, help="Lint a specific .json, .js, or .md batch strictly under Sổ tay v2.1")
    args = parser.parse_args()

    if args.self_test:
        sys.exit(run_self_test())

    if args.file:
        res = lint_strict_file(os.path.abspath(args.file))
        print(json.dumps(res, ensure_ascii=False, indent=2))
        sys.exit(0 if res["status"] == "PASSED" else 1)

    repo_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    res = lint_live_workspace(repo_dir)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    sys.exit(0 if res["status"] == "PASSED" else 1)


if __name__ == "__main__":
    main()
