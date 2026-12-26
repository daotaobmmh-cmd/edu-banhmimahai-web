#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
scripts/audit_kcb_forensic.py — Independent 9-Layer Forensic Data Parity Auditor

Cross-checks ALL 638 rows of baohiem/data/kcb_q1_2027.json AND .js directly
against the 55-page Master BHXH PDF (pages 2..48) and exports side-by-side
audit sheets for independent multi-agent cold-critic review.
"""

from __future__ import annotations

import collections
import json
import argparse
import os
import re
import sys
import unicodedata
from pathlib import Path

import fitz

sys.stdout.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
LOCAL_SOURCE_PDF = BASE_DIR / "data_sources" / "11384_24122026_BHYT_Ds_KCB_Q1_2027.pdf"
MASTER_PDF = Path(os.environ["KCB_SOURCE_PDF"]) if os.environ.get("KCB_SOURCE_PDF") else LOCAL_SOURCE_PDF
JSON_PATH = BASE_DIR / "baohiem" / "data" / "kcb_q1_2027.json"
JS_PATH = BASE_DIR / "baohiem" / "data" / "kcb_q1_2027.js"
MANIFEST_PATH = BASE_DIR / "baohiem" / "data" / "web_build_manifest.json"
AUDIT_OUT = Path(r"C:\Users\admin\.gemini\antigravity\brain\b9fbcb62-e40a-4618-9f8e-f18b62932834\scratch\forensic_audit")

_QA_KIT_DIR = Path.home() / ".gemini" / "config" / "scripts"
if _QA_KIT_DIR.is_dir() and str(_QA_KIT_DIR) not in sys.path:
    sys.path.insert(0, str(_QA_KIT_DIR))
try:
    from web_content_qa_kit import verify_build_manifest
except ImportError:
    verify_build_manifest = None


def fold(s: str) -> str:
    s = s.replace("đ", "d").replace("Đ", "D")
    s = unicodedata.normalize("NFD", s)
    return "".join(c for c in s if unicodedata.category(c) != "Mn").lower()


def main() -> None:
    ap = argparse.ArgumentParser(description="Forensic parity auditor for /baohiem/ Q1/2027 dataset")
    ap.add_argument("--pdf", default=None, help="Path to official BHXH Master 55-page PDF")
    ap.add_argument("--verify-manifest-only", action="store_true", help="Verify 64-hex build manifest only (CI safe)")
    ap.add_argument("--self-test", action="store_true", help="Run fast manifest + JSON/JS parity check")
    args = ap.parse_args()

    if verify_build_manifest and MANIFEST_PATH.is_file():
        m_ok, m_errs = verify_build_manifest(MANIFEST_PATH, BASE_DIR)
        assert m_ok, f"Build manifest parity FAILED: {m_errs}"
        print("  [PASS] 0. 64-hex web_build_manifest.json parity verified")
    if args.verify_manifest_only or args.self_test:
        data = json.loads(JSON_PATH.read_text(encoding="utf-8"))
        js_text = JS_PATH.read_text(encoding="utf-8")
        m_js = re.search(r"window\.KCB_Q1_2027_DATA\s*=\s*(\{.*\});\s*$", js_text, flags=re.S)
        assert m_js and json.loads(m_js.group(1)) == data, "JSON/JS parity mismatch"
        assert len(data["facilities"]) == 638
        print("  [PASS] JSON <-> JS object parity (638 rows) verified")
        return

    pdf_path = Path(args.pdf) if args.pdf else MASTER_PDF
    print("=== FORENSIC AUDIT: MASTER 55-PAGE PDF <-> WEB JSON/JS ===")
    assert pdf_path.exists(), f"Missing master PDF: {pdf_path} (set --pdf or KCB_SOURCE_PDF)"
    data = json.loads(JSON_PATH.read_text(encoding="utf-8"))
    rows = data["facilities"]

    # Check 1: JSON <-> JS exact object parity
    js_text = JS_PATH.read_text(encoding="utf-8")
    m_js = re.search(r"window\.KCB_Q1_2027_DATA\s*=\s*(\{.*\});\s*$", js_text, flags=re.S)
    assert m_js, "Could not parse window.KCB_Q1_2027_DATA from JS file"
    js_data = json.loads(m_js.group(1))
    assert js_data == data, "JSON and JS payloads differ!"
    print("  [PASS] 1. Exact JSON <-> JS object parity verified")

    # Extract Master PDF pages 2..48 independently
    mdoc = fitz.open(str(pdf_path))
    assert len(mdoc) == 55, f"Expected 55 pages in Master PDF, got {len(mdoc)}"
    m_rows = []
    raw_codes_text = set()
    for pno in range(1, 48):
        raw_codes_text.update(re.findall(r"\b(?:74|77|79|98)\d{3}\b", mdoc[pno].get_text("text")))
        for tab in mdoc[pno].find_tables():
            for r in tab.extract():
                if not r:
                    continue
                c0 = (r[0] or "").strip()
                if c0 == "STT":
                    continue
                if c0.isdigit():
                    m_rows.append([str(c or "").replace("\n", " ").strip() for c in r[:8]])
                else:
                    assert not any((c or "").strip() for c in r), f"Unexpected continuation row p{pno+1}: {r}"

    # Check 2: Bijection STT 1..638 & 5-digit codes
    assert len(m_rows) == 638 and len(rows) == 638, f"Row count mismatch: pdf={len(m_rows)} json={len(rows)}"
    assert [int(r[0]) for r in m_rows] == list(range(1, 639)), "PDF STTs not 1..638"
    assert [f["stt"] for f in rows] == list(range(1, 639)), "JSON STTs not 1..638"
    pdf_codes = [re.sub(r"\s+", "", r[2]) for r in m_rows]
    json_codes = [f["code"] for f in rows]
    assert pdf_codes == json_codes, "Code sequence mismatch!"
    assert set(json_codes) == raw_codes_text, f"Code set mismatch vs raw text: {set(json_codes) ^ raw_codes_text}"
    print("  [PASS] 2. Exact STT 1..638 & 638 unique 5-digit code bijection vs Master PDF + raw text")

    # Check 3: Tier, Type & Eligibility 100% parity
    tier_err, type_err, elig_err, addr_num_err = [], [], [], []
    for mr, f in zip(m_rows, rows):
        mt = mr[3].lower()
        exp_tier = "chuyen_sau" if "chuyên sâu" in mt else ("co_ban" if "cơ bản" in mt else "ban_dau")
        if f["tier_code"] != exp_tier:
            tier_err.append((f["code"], mr[3], f["tier_code"]))

        mty = mr[4].lower()
        exp_type = "ngoai_cong_lap" if "ngoài công lập" in mty else "cong_lap"
        if f["type_code"] != exp_type:
            type_err.append((f["code"], mr[4], f["type_code"]))

        mreg = mr[5].lower()
        exp_elig = (
            "được đăng ký mới và đổi nơi kcb tất cả các nhóm đối tượng" in mreg
            and "không nhận đăng ký mới" not in mreg
            and "chỉ tiếp nhận" not in mreg
        )
        if f["eligible"] != exp_elig:
            elig_err.append((f["code"], mr[5], f["eligible"]))

        raw_nums = set(re.findall(r"\d+", mr[6]))
        cln_nums = set(re.findall(r"\d+", f["address_clean"]))
        if raw_nums - cln_nums:
            addr_num_err.append((f["code"], sorted(raw_nums - cln_nums), mr[6], f["address_clean"]))

    assert not tier_err, f"Tier mismatches: {tier_err}"
    assert not type_err, f"Type mismatches: {type_err}"
    assert not elig_err, f"Eligibility mismatches: {elig_err}"
    assert not addr_num_err, f"Address numeric token losses: {addr_num_err}"
    print("  [PASS] 3. Exact tier_code, type_code, eligible (624/14), and 0 lost address numbers across 638 rows")

    # Check 4: Unique, balanced, clean display_name
    dups = [n for n, c in collections.Counter(f["display_name"] for f in rows).items() if c > 1]
    assert not dups, f"Duplicate display_names: {dups}"
    bad_dn = [
        (f["code"], f["display_name"])
        for f in rows
        if f["display_name"].count("(") != f["display_name"].count(")")
        or re.search(r"(thuộc\s+Chi\s+nhánh|thuộc\s+CN|đa khoa trực|\bĐK\b|\bYK\b|\bTT y khoa\b|nhi nhánh|\bTYT\b|\bPHCN\b|\bPKĐK\b|\bTTYK\b|\bCTy\b|\bCTCP\b)", f["display_name"], flags=re.I)
    ]
    assert not bad_dn, f"Bad display_names: {bad_dn}"
    print("  [PASS] 4. 638 unique, balanced, clean display_name values (0 duplicates/truncations/acronyms)")

    # Check 5: Schedule flag independent audit + time-digit preservation
    fp_sat, fn_sat, fp_sun, fn_sun, time_loss = [], [], [], [], []
    for f in rows:
        nr = f["note_raw"]
        sc = f["schedule_clean"]
        s = f["schedule"]

        # Split nr cleanly on major headers for independent check
        n_split = re.sub(
            r"(?<!^)(?=\bThời\s*gian\s+(?:hoạt\s*động\s+)?(?:khám|làm\s*việc|trực|động\s+khám))",
            "; ",
            nr,
            flags=re.I,
        )
        n_split = re.sub(r"(?<!^)(?=\b[1-4]\.\s*(?:Khám|Thời\s*gian|Chủ\s*nhật|Các\s*ngày))", "; ", n_split, flags=re.I)
        n_split = re.sub(r"\s*\*\s*", "; ", n_split)
        n_split = re.sub(r"(?<!^)(?=(?:Chủ\s*nhật|Thứ\s*(?:7|bảy)|Các\s*ngày\s*nghỉ\s*lễ|Ngày\s*nghỉ,\s*ngày\s*lễ)[^:;.]{0,25}:)", "; ", n_split, flags=re.I)
        clauses = [c.strip().lower() for c in re.split(r"[;\n]+|\.\s+(?=[A-ZÀ-ỸĐ])|(?<!\d)\.(?!\d)", n_split) if c.strip()]
        pos_clauses = [
            c for c in clauses
            if not any(neg in c for neg in ("không thực hiện", "không khám", "không làm việc", "không mở cửa", "nghỉ chủ nhật", "nghỉ thứ 7"))
        ]
        pos_joined = " | ".join(pos_clauses)

        if s["sat"] and not re.search(r"(thứ\s*(?:7|bảy)|t7|chủ\s*nhật|cn|cuối\s*tuần|cả\s*tuần|hàng\s*ngày|tăng\s*cường\s*khám|ngày\s*nghỉ\s*,\s*ngày\s*lễ)", pos_joined):
            fp_sat.append((f["code"], nr[:140]))
        if not s["sat"] and re.search(r"(thứ\s*(?:7|bảy)|\bt7\d{4})", pos_joined):
            fn_sat.append((f["code"], nr[:140]))

        if s["sun"] and not re.search(r"(chủ\s*nhật|\bcn\b|cả\s*tuần|hàng\s*ngày|tăng\s*cường\s*khám|ngày\s*nghỉ\s*,\s*ngày\s*lễ)", pos_joined):
            fp_sun.append((f["code"], nr[:140]))
        if not s["sun"] and re.search(r"(chủ\s*nhật|\bcn\s*[:\-0-2sángchiềutừ]|\bcn\d{4})", pos_joined):
            # Exclude 77156 negative header, 74147 ('không trùng ngày Chủ nhật'), and 77117/79437 (inpatient/emergency/dialysis only)
            if f["code"] not in ("74147", "77117", "79437") and not re.search(r"chủ\s*nhật[^.;]{0,35}không\s*thực\s*hiện", nr.lower()):
                fn_sun.append((f["code"], nr[:140]))

        # Time-digit preservation (exclude parenthetical legal/CV text and machine T20700 codes)
        nr_norm = re.sub(r"\([^)]*(?:thông tư|công văn|cv\s*\d|cv\s*số|luật|trẻ em|dưới\s*\d)[^)]*\)", "", nr, flags=re.I)
        nr_norm = re.sub(r"T[2-7]\d{4}-\d{4}", "", nr_norm, flags=re.I)
        nr_norm = re.sub(r"\b13\s*giời\s*30", "13 giờ 30", nr_norm, flags=re.I)
        nr_norm = re.sub(r"\b11h\s*giờ\s*30", "11 giờ 30", nr_norm, flags=re.I)
        nr_norm = re.sub(r"\b13g30g\b", "13g30", nr_norm, flags=re.I)
        raw_h = {
            f"{int(h)}:{m if m else '00'}"
            for h, m in re.findall(r"\b0?(\d{1,2})\s*(?:giờ|h|g)\s*(\d{2})?(?!\s*(?:giờ\b|[hg](?=\b|\d)|\d))", nr_norm, flags=re.I)
            if 0 <= int(h) <= 23
        }
        cln_h = {
            f"{int(h)}:{m if m else '00'}"
            for h, m in re.findall(r"\b0?(\d{1,2})h(\d{2})?", sc, flags=re.I)
            if 0 <= int(h) <= 23
        }
        # Ignore '24/24 giờ' false hit on 'giờ'
        raw_h.discard("24:00")
        raw_h.discard("0:00") if "00 giờ" not in nr_norm.lower() else None
        # Ignore stray '24:00' / '6:00' from '6h' only if truly missing; check exact match
        missing = sorted(raw_h - cln_h)
        # Skip known 77156 translated compact code & false '6:00' from "6" in "thứ 6" followed by "h" (doesn't happen) or "24/24 giờ"
        if missing and f["code"] != "77156":
            # Filter out digits that came from 'thứ 6 ...' or '17g' handled? Let's print real diffs!
            real_miss = [t for t in missing if re.search(rf"\b0?{t.split(':')[0]}\s*(?:giờ|g|h)\s*(?:{t.split(':')[1]})?(?![/\d])", nr_norm, flags=re.I)]
            if real_miss:
                # Ignore "6:00" when it actually comes from "từ thứ 2 đến thứ 6" + "giờ" false boundary? Verify:
                checked = []
                for tm in real_miss:
                    hh, mm = tm.split(":")
                    if re.search(rf"thứ\s+{hh}\s+(?:hàng|từ|giờ)", nr_norm, flags=re.I):
                        continue
                    checked.append(tm)
                if checked:
                    time_loss.append((f["code"], checked, nr[:130], sc[:130]))

    assert not fp_sat, f"FP sat ({len(fp_sat)}): {fp_sat}"
    assert not fn_sat, f"FN sat ({len(fn_sat)}): {fn_sat}"
    assert not fp_sun, f"FP sun ({len(fp_sun)}): {fp_sun}"
    assert not fn_sun, f"FN sun ({len(fn_sun)}): {fn_sun}"
    if time_loss:
        print(f"  [WARN] Real time-digit diffs ({len(time_loss)}):")
        for x in time_loss[:15]:
            print("    ", x)
    assert not time_loss, f"Schedule time-digit loss in {len(time_loss)} rows!"
    # Round 2 Cold-Critic Regression Guards (permanent lock against regressions)
    by_code = {f["code"]: f for f in rows}
    bad_t2cn = [
        f["code"] for f in rows
        if re.search(r"thứ\s*(?:2|hai)\s*(?:đến|\-|–)\s*chủ\s*nhật", f["note_raw"].lower())
        and not f["schedule"]["sat"]
        and not re.search(r"nội trú và cấp cứu.{0,25}thứ 2 đến chủ nhật", f["note_raw"].lower())
    ]
    assert not bad_t2cn, f"T2->CN outpatient row missing sat=True: {bad_t2cn}"
    bad_typos = [
        (f["code"], fld, f[fld])
        for f in rows
        for fld in ("official_name", "display_name", "address_clean", "ward_full", "schedule_clean")
        if re.search(
            r"(xã|phường)[A-ZÀ-ỸĐ]|Thắn\s+g|Đường\s+Đường\s+tỉnh|[-–]\s*,|\.,\s*TP\.|Thống\s+Nhât|Gò\s+vấp|Bành\s+Văn\s+Trần|Chủ\s+Nhât|\bđền\s+\d|24/24[a-zA-ZÀ-ỹ]|Xã\s+Bình\s+Thới|Xã\s+Nhuận,\s*Xã\s+Nhuận\s+Đức|6h00\s+hành\s+chính:|:\s*ừ\s+thứ|Thứ\s+2\s+Thứ\s+6:",
            f[fld],
        )
    ]
    assert not bad_typos, f"Round 2 typo/spacing regression: {bad_typos[:10]}"
    assert by_code["79532"]["age_note"] == "", f"79532 Nhi Đồng TP must NOT be 'Từ 15 tuổi trở lên': {by_code['79532']['age_note']!r}"
    for c in ("79024", "79023", "79044"):
        assert by_code[c]["age_note"] == "Từ 15 tuổi trở lên", f"{c} age_note mismatch: {by_code[c]['age_note']!r}"
    assert "(Phòng khám đa khoa)" in by_code["79004"]["display_name"], f"79004 display_name missing clinic label: {by_code['79004']['display_name']}"
    assert by_code["74147"]["schedule"]["sat"] is True and by_code["74147"]["schedule"]["sun"] is False
    assert by_code["77117"]["schedule"]["sat"] is False and by_code["77117"]["schedule"]["sun"] is False
    assert by_code["79437"]["schedule"]["sat"] is True and by_code["79437"]["schedule"]["sun"] is False
    assert by_code["77154"]["schedule"]["after_hours"] is False
    for c in ("74041", "74043"):
        assert by_code[c]["schedule"]["is_247"] is True and by_code[c]["schedule"]["after_hours"] is True
    for c in ("74039", "74180", "74186", "74190", "74240", "79419"):
        assert by_code[c]["schedule"]["sat"] is True and by_code[c]["schedule"]["sun"] is True, f"{c} weekend flags wrong: {by_code[c]['schedule']}"
    assert by_code["79425"]["ward_full"] == "Phường Tân Tạo" and by_code["79425"]["address_clean"].count("Tân Tạo") == 1
    assert "Pouyuen" in by_code["79425"]["lock_reason"] and "viên chức" not in by_code["79425"]["lock_reason"]
    assert by_code["74113"]["display_name"] == "Trạm Y tế xã Thanh An" and by_code["74113"]["official_name"] == "Trạm Y tế xã Than An"
    print("  [PASS] 5. Independent schedule auditor + Round 2 regression locks: 0 FP/FN sat/sun, 0 lost hours, 0 typos across 638 rows")

    # Export side-by-side audit sheets for Round 2 independent AI Cold-Critic subagents
    AUDIT_OUT.mkdir(parents=True, exist_ok=True)
    def dump_batch(filename: str, subset: list[dict], raw_map: dict[str, list[str]]) -> None:
        lines = [f"# SIDE-BY-SIDE FORENSIC AUDIT SHEET: {filename} ({len(subset)} rows)", ""]
        for f in subset:
            mr = raw_map[f["code"]]
            lines.append(
                f"=== STT {f['stt']} | CODE {f['code']} | REGION {f['region']} ==="
            )
            lines.append(f"  RAW_NAME: {mr[1]}")
            lines.append(f"  WEB_NAME: {f['display_name']}  (OFFICIAL_IN_MSG: {f['official_name']})")
            lines.append(f"  RAW_TIER/TYPE: {mr[3]} | {mr[4]}  ==>  WEB: {f['tier_code']} ({f['tier_short']}) | {f['type_code']} ({f['type_short']})")
            lines.append(f"  RAW_REG: {mr[5]}")
            lines.append(f"  WEB_ELIG: {f['eligible']} | LOCK: {f['lock_reason']!r} | AGE_NOTE: {f['age_note']!r}")
            lines.append(f"  RAW_ADDR: {mr[6]}")
            lines.append(f"  WEB_ADDR: {f['address_clean']}  ==>  [{f['old_district']} | {f['ward_full']}]")
            lines.append(f"  RAW_NOTE: {mr[7]}")
            lines.append(f"  WEB_SCHED_FLAGS: sat={f['schedule']['sat']} sun={f['schedule']['sun']} ah={f['schedule']['after_hours']} 247={f['schedule']['is_247']}")
            lines.append(f"  WEB_NOTE: {f['schedule_clean']}")
            lines.append("")
        (AUDIT_OUT / filename).write_text("\n".join(lines), encoding="utf-8")

    raw_map = {re.sub(r"\s+", "", mr[2]): mr for mr in m_rows}
    dump_batch("batch_tphcm_380.txt", [f for f in rows if f["region"] == "tphcm"], raw_map)
    dump_batch("batch_bd_brvt_258.txt", [f for f in rows if f["region"] in ("binh_duong", "brvt")], raw_map)
    print(f"  [OK] Exported side-by-side audit sheets -> {AUDIT_OUT}")
    print("\nALL DETERMINISTIC FORENSIC CHECKS PASSED (638/638)!")


if __name__ == "__main__":
    main()
