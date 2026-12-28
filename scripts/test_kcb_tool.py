#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
scripts/test_kcb_tool.py — L1 Data, Human-Copy QA, Privacy, Token & API Smoke Gate for /kcb/
"""

import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_JSON = BASE_DIR / "baohiem" / "data" / "kcb_q1_2027.json"
INDEX_HTML = BASE_DIR / "baohiem" / "index.html"
STYLES_CSS = BASE_DIR / "baohiem" / "styles.css"
APP_JS = BASE_DIR / "baohiem" / "app.js"
API_JS = BASE_DIR / "api" / "kcb-advise.js"
VERCEL_JSON = BASE_DIR / "vercel.json"
ROBOTS_TXT = BASE_DIR / "robots.txt"


def assert_true(cond: bool, msg: str) -> None:
    if not cond:
        raise AssertionError(msg)
    print(f"  [PASS] {msg}")


def main() -> None:
    print("=== [1/5] KCB Data L1 Verification ===")
    assert_true(DATA_JSON.exists(), "baohiem/data/kcb_q1_2027.json exists")
    data = json.loads(DATA_JSON.read_text(encoding="utf-8"))
    rows = data["facilities"]
    by_code = {f["code"]: f for f in rows}

    assert_true(len(rows) == 638, f"Total facilities == 638 (got {len(rows)})")
    assert_true(sum(f["region"] == "tphcm" for f in rows) == 380, "TP.HCM cũ == 380")
    assert_true(sum(f["region"] == "binh_duong" for f in rows) == 152, "Bình Dương cũ == 152")
    assert_true(sum(f["region"] == "brvt" for f in rows) == 106, "BR-VT cũ == 106")
    assert_true(sum(f["eligible"] for f in rows) == 624, "Eligible facilities == 624")
    assert_true(sum(not f["eligible"] for f in rows) == 14, "Locked facilities == 14")

    locked_must = ["79024", "79048", "79431", "79054", "79036", "79019", "74197"]
    for c in locked_must:
        assert_true(c in by_code and not by_code[c]["eligible"], f"Locked facility verified: {c} ({by_code[c]['name']})")

    assert_true(all(f["ward"] and f["ward_full"] and f["old_district"] for f in rows), "0 rows missing ward, ward_full or old_district")

    print("\n=== [2/5] Human-First Copy, Jargon & Acronym QA (638 rows + UI) ===")
    for f in rows:
        for field in ("display_name", "address_clean", "ward_full", "old_district", "schedule_clean"):
            val = f[field]
            assert val, f"Empty {field} at {f['code']}"
            assert "giamDinh" not in val, f"Artifact in {f['code']}.{field}"
            assert not re.search(r"[\u0300-\u036f]\s+[a-zA-Z]", unicodedata.normalize("NFC", val)), f"Broken mark in {f['code']}.{field}"
            assert not re.search(r"[\u0300-\u036f]", unicodedata.normalize("NFC", val)), f"Uncomposed mark in {f['code']}.{field}"
        assert f["ward_full"].startswith(("Phường ", "Xã ", "Đặc khu ")), f"Bad ward_full {f['code']}: {f['ward_full']}"
        assert not re.search(r"\b(TYT|PHCN|PKĐK|TTYK|PKYD|CTy|CTCP)\b", f["display_name"]), f"Acronym in display_name {f['code']}: {f['display_name']}"
        assert not re.search(r"(Thông tư|Công văn|CV\d|CV số|Điều \d|Khoản \d|Bộ luật|T20700|T30700|\bKCB\b|KCBthứ|\bdến\b|\d{1,2}h\d{2}[a-zA-ZÀ-ỹ]|\bh\s*giờ)", f["schedule_clean"], flags=re.I), (
            f"Jargon/legal leak in schedule_clean {f['code']}: {f['schedule_clean']}"
        )
        assert not re.search(r"(Thành phố\.Hồ|TPHCM|TP\.Hồ|TP\.,|,\s*$|\s{2,})", f["address_clean"]), (
            f"Dirty address_clean {f['code']}: {f['address_clean']}"
        )
    print("  [PASS] All 638 rows pass clean Vietnamese display_name, ward_full, address_clean, schedule_clean QA")

    # Negation-aware schedule assertions
    assert_true(by_code["77156"]["schedule"]["sun"] is False, "77156 (STT 256) sun == False (negative clause respected)")
    assert_true(by_code["98477"]["schedule"]["sun"] is False, "98477 (STT 638) sun == False (negative clause respected)")
    assert_true(by_code["79026"]["schedule"]["sat"] is True and by_code["79026"]["schedule"]["sun"] is False and by_code["79026"]["schedule"]["is_247"] is True, "79026 Trưng Vương sat=True, sun=False, is_247=True")
    assert_true(by_code["79001"]["schedule"]["sat"] is True and by_code["79001"]["schedule"]["sun"] is True, "79001 Gia Định CS2 sat & sun == True")
    assert_true(by_code["79997"]["schedule"]["sat"] is True and by_code["79997"]["schedule"]["sun"] is True, "79997 PKĐK Hạnh Phúc sat & sun == True")
    assert_true(by_code["79719"]["schedule"]["sat"] is True and by_code["79719"]["schedule"]["sun"] is True, "79719 Tô Hiến Thành sat & sun == True")
    assert_true(by_code["79719"]["age_note"] == "Từ 15 tuổi trở lên", "79719 friendly age_note verified")

    # Check UI files for forbidden technical jargon / raw abbreviations
    html = INDEX_HTML.read_text(encoding="utf-8")
    app_js = APP_JS.read_text(encoding="utf-8")
    # Strip JS comments before checking visible strings
    app_noc = re.sub(r"/\*.*?\*/|//[^\n]*", "", app_js, flags=re.S)
    forbidden_ui = [
        "API key",
        "server",
        "P./Xã",
        "BR-VT",
        "HCNS",
        "VP 3/2",
        "Mã BV:",
        "chị Quỳnh Trâm",
        "chị <strong>Lê Hoàng Quỳnh Trâm",
        "em đăng ký",
        "Em cảm ơn chị",
    ]
    for bad in forbidden_ui:
        assert_true(bad not in html, f"baohiem/index.html free of '{bad}'")
        assert_true(bad not in app_noc, f"baohiem/app.js free of '{bad}'")

    assert_true(
        "Chào Đồng nghiệp Quỳnh Trâm, tôi đăng ký" in app_noc,
        "baohiem/app.js uses 'Tôi / Đồng nghiệp' registration greeting",
    )
    assert_true(
        "Cảm ơn Đồng nghiệp!" in app_noc,
        "baohiem/app.js uses 'Cảm ơn Đồng nghiệp!' closing",
    )

    print("\n=== [3/5] Brand Token & Inline-Hex Check ===")
    inline_hex = re.findall(r'style="[^"]*#[0-9a-fA-F]{3,8}', html)
    assert_true(len(inline_hex) == 0, f"0 hardcoded hex inside inline style attributes (got {len(inline_hex)})")
    assert_true("noindex, nofollow" in html, "baohiem/index.html has noindex, nofollow meta robots")
    assert_true("select.kcb-select" in STYLES_CSS.read_text(encoding="utf-8"), "baohiem/styles.css fixes double-arrow select")

    print("\n=== [4/5] Privacy Parity (vercel.json & robots.txt) ===")
    vc = json.loads(VERCEL_JSON.read_text(encoding="utf-8"))
    kcb_hdr = [h for h in vc.get("headers", []) if h.get("source") == "/baohiem/(.*)"]
    assert_true(len(kcb_hdr) == 1, "vercel.json has /baohiem/(.*) header rule")
    assert_true(
        any(x.get("key") == "X-Robots-Tag" and "noindex" in x.get("value", "") for x in kcb_hdr[0].get("headers", [])),
        "vercel.json sets X-Robots-Tag noindex on /baohiem/",
    )
    robots = ROBOTS_TXT.read_text(encoding="utf-8")
    assert_true("Disallow: /baohiem/" in robots, "robots.txt disallows /baohiem/")

    print("\n=== [5/5] JS Syntax & Serverless Fallback Smoke ===")
    for js_file in (APP_JS, API_JS):
        res = subprocess.run(["node", "--check", str(js_file)], capture_output=True, text=True)
        assert_true(res.returncode == 0, f"node --check {js_file.relative_to(BASE_DIR)} passed")

    smoke = subprocess.run(
        [
            "node",
            "-e",
            (
                "delete process.env.GEMINI_API_KEY; delete process.env.OPENROUTER_API_KEY;"
                "const handler = require('./api/kcb-advise.js');"
                "let status = 0, payload = null;"
                "const res = { setHeader(){}, status(c){ status=c; return this; }, json(b){ payload=b; return this; } };"
                "handler({ method:'POST', headers:{}, socket:{remoteAddress:'127.0.0.1'}, body:{ query:'test', candidates:[{code:'79026', name:'BV Trung Vuong'}] } }, res)"
                ".then(() => { console.log(JSON.stringify({status, payload})); if (status !== 200 || payload.configured !== false || payload.mode !== 'local') process.exit(1); });"
            ),
        ],
        cwd=str(BASE_DIR),
        capture_output=True,
        text=True,
    )
    assert_true(smoke.returncode == 0, f"api/kcb-advise.js unconfigured fallback OK: {smoke.stdout.strip()}")
    print("\nALL L1 & HUMAN-FIRST QA CHECKS PASSED!")


if __name__ == "__main__":
    main()
