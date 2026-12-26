#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
scripts/build_kcb_data.py — Deterministic Compiler for KCB BHYT Q1/2027 Lookup Tool

Extracts all 638 healthcare facilities from BHXH TP.HCM Official Notice
11384/TB-BHXH (24/12/2026) Appendix 1 PDF into clean, normalized, verified JSON/JS
assets for the /kcb/ mobile-first web lookup & advisor app.

Outputs:
  - kcb/data/kcb_q1_2027.json
  - kcb/data/kcb_q1_2027.js
"""

from __future__ import annotations

import collections
import datetime
import json
import os
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

import fitz  # PyMuPDF

sys.stdout.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_PDF = Path(r"C:\Users\admin\Downloads\11384- KCB Q1-2027- PL1.pdf")
OUT_JSON = BASE_DIR / "baohiem" / "data" / "kcb_q1_2027.json"
OUT_JS = BASE_DIR / "baohiem" / "data" / "kcb_q1_2027.js"

# Verified 2025 Ward/Commune -> Old District/City mapping (NQ 1685/NQ-UBTVQH15)
WARD_TO_DISTRICT: dict[str, dict[str, str]] = {
    "tphcm": {
        # Quận 1 cũ
        "Sài Gòn": "Quận 1 cũ",
        "Tân Định": "Quận 1 cũ",
        "Bến Thành": "Quận 1 cũ",
        "Cầu Ông Lãnh": "Quận 1 cũ",
        # Quận 3 cũ
        "Bàn Cờ": "Quận 3 cũ",
        "Xuân Hòa": "Quận 3 cũ",
        "Nhiêu Lộc": "Quận 3 cũ",
        # Quận 4 cũ
        "Xóm Chiếu": "Quận 4 cũ",
        "Khánh Hội": "Quận 4 cũ",
        "Vĩnh Hội": "Quận 4 cũ",
        # Quận 5 cũ
        "Chợ Quán": "Quận 5 cũ",
        "An Đông": "Quận 5 cũ",
        "Chợ Lớn": "Quận 5 cũ",
        # Quận 6 cũ
        "Bình Tây": "Quận 6 cũ",
        "Bình Tiên": "Quận 6 cũ",
        "Bình Phú": "Quận 6 cũ",
        "Phú Lâm": "Quận 6 cũ",
        # Quận 7 cũ
        "Tân Thuận": "Quận 7 cũ",
        "Phú Thuận": "Quận 7 cũ",
        "Tân Mỹ": "Quận 7 cũ",
        "Tân Hưng": "Quận 7 cũ",
        # Quận 8 cũ
        "Chánh Hưng": "Quận 8 cũ",
        "Phú Định": "Quận 8 cũ",
        "Bình Đông": "Quận 8 cũ",
        # Quận 10 cũ
        "Diên Hồng": "Quận 10 cũ",
        "Hòa Hưng": "Quận 10 cũ",
        "Vườn Lài": "Quận 10 cũ",
        # Quận 11 cũ
        "Minh Phụng": "Quận 11 cũ",
        "Bình Thới": "Quận 11 cũ",
        "Hòa Bình": "Quận 11 cũ",
        "Phú Thọ": "Quận 11 cũ",
        # Quận 12 cũ
        "Đông Hưng Thuận": "Quận 12 cũ",
        "Trung Mỹ Tây": "Quận 12 cũ",
        "Tân Thới Hiệp": "Quận 12 cũ",
        "Thới An": "Quận 12 cũ",
        "An Phú Đông": "Quận 12 cũ",
        # Quận Bình Thạnh cũ
        "Gia Định": "Quận Bình Thạnh cũ",
        "Bình Thạnh": "Quận Bình Thạnh cũ",
        "Bình Lợi Trung": "Quận Bình Thạnh cũ",
        "Thạnh Mỹ Tây": "Quận Bình Thạnh cũ",
        "Bình Quới": "Quận Bình Thạnh cũ",
        # Quận Gò Vấp cũ
        "Hạnh Thông": "Quận Gò Vấp cũ",
        "An Nhơn": "Quận Gò Vấp cũ",
        "Gò Vấp": "Quận Gò Vấp cũ",
        "An Hội Đông": "Quận Gò Vấp cũ",
        "Thông Tây Hội": "Quận Gò Vấp cũ",
        "An Hội Tây": "Quận Gò Vấp cũ",
        # Quận Phú Nhuận cũ
        "Đức Nhuận": "Quận Phú Nhuận cũ",
        "Cầu Kiệu": "Quận Phú Nhuận cũ",
        "Phú Nhuận": "Quận Phú Nhuận cũ",
        # Quận Tân Bình cũ
        "Tân Sơn Hòa": "Quận Tân Bình cũ",
        "Tân Sơn Nhất": "Quận Tân Bình cũ",
        "Tân Hòa": "Quận Tân Bình cũ",
        "Bảy Hiền": "Quận Tân Bình cũ",
        "Tân Bình": "Quận Tân Bình cũ",
        "Tân Sơn": "Quận Tân Bình cũ",
        # Quận Tân Phú cũ
        "Tây Thạnh": "Quận Tân Phú cũ",
        "Tân Sơn Nhì": "Quận Tân Phú cũ",
        "Phú Thọ Hòa": "Quận Tân Phú cũ",
        "Tân Phú": "Quận Tân Phú cũ",
        "Phú Thạnh": "Quận Tân Phú cũ",
        # Quận Bình Tân cũ
        "An Lạc": "Quận Bình Tân cũ",
        "Bình Tân": "Quận Bình Tân cũ",
        "Tân Tạo": "Quận Bình Tân cũ",
        "Bình Trị Đông": "Quận Bình Tân cũ",
        "Bình Hưng Hòa": "Quận Bình Tân cũ",
        # TP. Thủ Đức cũ
        "Hiệp Bình": "TP. Thủ Đức cũ",
        "Thủ Đức": "TP. Thủ Đức cũ",
        "Bình Thọ": "TP. Thủ Đức cũ",
        "Tam Bình": "TP. Thủ Đức cũ",
        "Linh Xuân": "TP. Thủ Đức cũ",
        "Tăng Nhơn Phú": "TP. Thủ Đức cũ",
        "Long Bình": "TP. Thủ Đức cũ",
        "Long Phước": "TP. Thủ Đức cũ",
        "Long Trường": "TP. Thủ Đức cũ",
        "Cát Lái": "TP. Thủ Đức cũ",
        "Bình Trưng": "TP. Thủ Đức cũ",
        "Phước Long": "TP. Thủ Đức cũ",
        "An Khánh": "TP. Thủ Đức cũ",
        # Huyện Bình Chánh cũ
        "Vĩnh Lộc": "Huyện Bình Chánh cũ",
        "Tân Vĩnh Lộc": "Huyện Bình Chánh cũ",
        "Bình Lợi": "Huyện Bình Chánh cũ",
        "Tân Nhựt": "Huyện Bình Chánh cũ",
        "Bình Chánh": "Huyện Bình Chánh cũ",
        "Hưng Long": "Huyện Bình Chánh cũ",
        "Bình Hưng": "Huyện Bình Chánh cũ",
        # Huyện Hóc Môn cũ
        "Hóc Môn": "Huyện Hóc Môn cũ",
        "Bà Điểm": "Huyện Hóc Môn cũ",
        "Xuân Thới Sơn": "Huyện Hóc Môn cũ",
        "Đông Thạnh": "Huyện Hóc Môn cũ",
        # Huyện Củ Chi cũ
        "Củ Chi": "Huyện Củ Chi cũ",
        "Tân An Hội": "Huyện Củ Chi cũ",
        "Thái Mỹ": "Huyện Củ Chi cũ",
        "An Nhơn Tây": "Huyện Củ Chi cũ",
        "Nhuận Đức": "Huyện Củ Chi cũ",
        "Phú Hòa Đông": "Huyện Củ Chi cũ",
        "Bình Mỹ": "Huyện Củ Chi cũ",
        # Huyện Nhà Bè cũ
        "Nhà Bè": "Huyện Nhà Bè cũ",
        "Hiệp Phước": "Huyện Nhà Bè cũ",
        # Huyện Cần Giờ cũ
        "Bình Khánh": "Huyện Cần Giờ cũ",
        "An Thới Đông": "Huyện Cần Giờ cũ",
        "Cần Giờ": "Huyện Cần Giờ cũ",
        "Thạnh An": "Huyện Cần Giờ cũ",
    },
    "binh_duong": {
        # TP. Thủ Dầu Một cũ
        "Thủ Dầu Một": "TP. Thủ Dầu Một cũ",
        "Phú Lợi": "TP. Thủ Dầu Một cũ",
        "Chánh Hiệp": "TP. Thủ Dầu Một cũ",
        "Bình Dương": "TP. Thủ Dầu Một cũ",
        "Phú An": "TP. Thủ Dầu Một cũ",
        # TP. Thuận An cũ
        "Thuận An": "TP. Thuận An cũ",
        "Lái Thiêu": "TP. Thuận An cũ",
        "Thuận Giao": "TP. Thuận An cũ",
        "An Phú": "TP. Thuận An cũ",
        "Bình Hòa": "TP. Thuận An cũ",
        # TP. Dĩ An cũ
        "Dĩ An": "TP. Dĩ An cũ",
        "Đông Hòa": "TP. Dĩ An cũ",
        "Tân Đông Hiệp": "TP. Dĩ An cũ",
        # TP. Tân Uyên cũ
        "Tân Uyên": "TP. Tân Uyên cũ",
        "Tân Hiệp": "TP. Tân Uyên cũ",
        "Tân Khánh": "TP. Tân Uyên cũ",
        "Vĩnh Tân": "TP. Tân Uyên cũ",
        "Bình Cơ": "TP. Tân Uyên cũ",
        # TP. Bến Cát cũ
        "Bến Cát": "TP. Bến Cát cũ",
        "Long Nguyên": "TP. Bến Cát cũ",
        "Chánh Phú Hòa": "TP. Bến Cát cũ",
        "Thới Hòa": "TP. Bến Cát cũ",
        "Hòa Lợi": "TP. Bến Cát cũ",
        "Tây Nam": "TP. Bến Cát cũ",
        # Huyện Bắc Tân Uyên cũ
        "Bắc Tân Uyên": "Huyện Bắc Tân Uyên cũ",
        "Thường Tân": "Huyện Bắc Tân Uyên cũ",
        # Huyện Bàu Bàng cũ
        "Bàu Bàng": "Huyện Bàu Bàng cũ",
        "Trừ Văn Thố": "Huyện Bàu Bàng cũ",
        # Huyện Dầu Tiếng cũ
        "Dầu Tiếng": "Huyện Dầu Tiếng cũ",
        "Long Hòa": "Huyện Dầu Tiếng cũ",
        "Minh Thạnh": "Huyện Dầu Tiếng cũ",
        "Thanh An": "Huyện Dầu Tiếng cũ",
        # Huyện Phú Giáo cũ
        "Phú Giáo": "Huyện Phú Giáo cũ",
        "An Long": "Huyện Phú Giáo cũ",
        "Phước Hòa": "Huyện Phú Giáo cũ",
        "Phước Thành": "Huyện Phú Giáo cũ",
    },
    "brvt": {
        # TP. Vũng Tàu cũ
        "Vũng Tàu": "TP. Vũng Tàu cũ",
        "Tam Thắng": "TP. Vũng Tàu cũ",
        "Rạch Dừa": "TP. Vũng Tàu cũ",
        "Phước Thắng": "TP. Vũng Tàu cũ",
        "Long Sơn": "TP. Vũng Tàu cũ",
        # TP. Bà Rịa cũ
        "Bà Rịa": "TP. Bà Rịa cũ",
        "Long Hương": "TP. Bà Rịa cũ",
        "Tam Long": "TP. Bà Rịa cũ",
        # TP. Phú Mỹ cũ
        "Phú Mỹ": "TP. Phú Mỹ cũ",
        "Tân Thành": "TP. Phú Mỹ cũ",
        "Tân Phước": "TP. Phú Mỹ cũ",
        "Tân Hải": "TP. Phú Mỹ cũ",
        "Châu Pha": "TP. Phú Mỹ cũ",
        # Huyện Long Đất cũ
        "Long Điền": "Huyện Long Đất cũ",
        "Long Hải": "Huyện Long Đất cũ",
        "Phước Hải": "Huyện Long Đất cũ",
        "Đất Đỏ": "Huyện Long Đất cũ",
        # Huyện Châu Đức cũ
        "Châu Đức": "Huyện Châu Đức cũ",
        "Ngãi Giao": "Huyện Châu Đức cũ",
        "Kim Long": "Huyện Châu Đức cũ",
        "Bình Giã": "Huyện Châu Đức cũ",
        "Nghĩa Thành": "Huyện Châu Đức cũ",
        "Xuân Sơn": "Huyện Châu Đức cũ",
        # Huyện Xuyên Mộc cũ
        "Xuyên Mộc": "Huyện Xuyên Mộc cũ",
        "Hồ Tràm": "Huyện Xuyên Mộc cũ",
        "Bình Châu": "Huyện Xuyên Mộc cũ",
        "Bàu Lâm": "Huyện Xuyên Mộc cũ",
        "Hòa Hiệp": "Huyện Xuyên Mộc cũ",
        "Hòa Hội": "Huyện Xuyên Mộc cũ",
        # Đặc khu Côn Đảo
        "Côn Đảo": "Đặc khu Côn Đảo",
    },
}

# Canonical district adjacency graph (used for smart proximity ranking)
DISTRICT_ADJACENCY: dict[str, list[str]] = {
    "Quận 10 cũ": ["Quận 11 cũ", "Quận 5 cũ", "Quận 3 cũ", "Quận Tân Bình cũ", "Quận 1 cũ"],
    "Quận 1 cũ": ["Quận 3 cũ", "Quận 4 cũ", "Quận 5 cũ", "Quận Bình Thạnh cũ", "TP. Thủ Đức cũ"],
    "Quận 3 cũ": ["Quận 1 cũ", "Quận 10 cũ", "Quận Phú Nhuận cũ", "Quận Tân Bình cũ", "Quận 5 cũ"],
    "Quận 4 cũ": ["Quận 1 cũ", "Quận 5 cũ", "Quận 7 cũ", "Quận 8 cũ", "TP. Thủ Đức cũ"],
    "Quận 5 cũ": ["Quận 1 cũ", "Quận 3 cũ", "Quận 4 cũ", "Quận 6 cũ", "Quận 8 cũ", "Quận 10 cũ", "Quận 11 cũ"],
    "Quận 6 cũ": ["Quận 5 cũ", "Quận 8 cũ", "Quận 11 cũ", "Quận Bình Tân cũ"],
    "Quận 7 cũ": ["Quận 4 cũ", "Quận 8 cũ", "Huyện Nhà Bè cũ", "TP. Thủ Đức cũ"],
    "Quận 8 cũ": ["Quận 4 cũ", "Quận 5 cũ", "Quận 6 cũ", "Quận 7 cũ", "Huyện Bình Chánh cũ"],
    "Quận 11 cũ": ["Quận 5 cũ", "Quận 6 cũ", "Quận 10 cũ", "Quận Tân Bình cũ", "Quận Tân Phú cũ"],
    "Quận 12 cũ": ["Quận Gò Vấp cũ", "Quận Tân Bình cũ", "Quận Bình Tân cũ", "Huyện Hóc Môn cũ", "TP. Thủ Đức cũ", "TP. Thuận An cũ"],
    "Quận Bình Thạnh cũ": ["Quận 1 cũ", "Quận 3 cũ", "Quận Phú Nhuận cũ", "Quận Gò Vấp cũ", "TP. Thủ Đức cũ"],
    "Quận Gò Vấp cũ": ["Quận Bình Thạnh cũ", "Quận Phú Nhuận cũ", "Quận Tân Bình cũ", "Quận 12 cũ"],
    "Quận Phú Nhuận cũ": ["Quận 1 cũ", "Quận 3 cũ", "Quận Bình Thạnh cũ", "Quận Gò Vấp cũ", "Quận Tân Bình cũ"],
    "Quận Tân Bình cũ": ["Quận 3 cũ", "Quận 10 cũ", "Quận 11 cũ", "Quận Phú Nhuận cũ", "Quận Gò Vấp cũ", "Quận Tân Phú cũ", "Quận 12 cũ"],
    "Quận Tân Phú cũ": ["Quận Tân Bình cũ", "Quận 11 cũ", "Quận 6 cũ", "Quận Bình Tân cũ", "Quận 12 cũ"],
    "Quận Bình Tân cũ": ["Quận 6 cũ", "Quận 8 cũ", "Quận Tân Phú cũ", "Quận 12 cũ", "Huyện Bình Chánh cũ", "Huyện Hóc Môn cũ"],
    "TP. Thủ Đức cũ": ["Quận 1 cũ", "Quận 4 cũ", "Quận 7 cũ", "Quận Bình Thạnh cũ", "Quận 12 cũ", "TP. Dĩ An cũ", "TP. Thuận An cũ"],
    "Huyện Bình Chánh cũ": ["Quận 7 cũ", "Quận 8 cũ", "Quận Bình Tân cũ", "Huyện Nhà Bè cũ", "Huyện Hóc Môn cũ"],
    "Huyện Hóc Môn cũ": ["Quận 12 cũ", "Quận Bình Tân cũ", "Huyện Bình Chánh cũ", "Huyện Củ Chi cũ"],
    "Huyện Củ Chi cũ": ["Huyện Hóc Môn cũ", "TP. Bến Cát cũ", "Huyện Dầu Tiếng cũ", "TP. Thủ Dầu Một cũ"],
    "Huyện Nhà Bè cũ": ["Quận 7 cũ", "Huyện Bình Chánh cũ", "Huyện Cần Giờ cũ"],
    "Huyện Cần Giờ cũ": ["Huyện Nhà Bè cũ"],
    # Bình Dương cũ
    "TP. Thủ Dầu Một cũ": ["TP. Thuận An cũ", "TP. Tân Uyên cũ", "TP. Bến Cát cũ", "Huyện Củ Chi cũ"],
    "TP. Thuận An cũ": ["TP. Dĩ An cũ", "TP. Thủ Dầu Một cũ", "TP. Tân Uyên cũ", "TP. Thủ Đức cũ", "Quận 12 cũ"],
    "TP. Dĩ An cũ": ["TP. Thuận An cũ", "TP. Tân Uyên cũ", "TP. Thủ Đức cũ"],
    "TP. Tân Uyên cũ": ["TP. Thủ Dầu Một cũ", "TP. Thuận An cũ", "TP. Dĩ An cũ", "TP. Bến Cát cũ", "Huyện Bắc Tân Uyên cũ"],
    "TP. Bến Cát cũ": ["TP. Thủ Dầu Một cũ", "TP. Tân Uyên cũ", "Huyện Bàu Bàng cũ", "Huyện Dầu Tiếng cũ", "Huyện Bắc Tân Uyên cũ", "Huyện Củ Chi cũ"],
    "Huyện Bắc Tân Uyên cũ": ["TP. Tân Uyên cũ", "TP. Bến Cát cũ", "Huyện Phú Giáo cũ", "Huyện Bàu Bàng cũ"],
    "Huyện Bàu Bàng cũ": ["TP. Bến Cát cũ", "Huyện Dầu Tiếng cũ", "Huyện Phú Giáo cũ", "Huyện Bắc Tân Uyên cũ"],
    "Huyện Dầu Tiếng cũ": ["TP. Bến Cát cũ", "Huyện Bàu Bàng cũ", "Huyện Củ Chi cũ"],
    "Huyện Phú Giáo cũ": ["Huyện Bắc Tân Uyên cũ", "Huyện Bàu Bàng cũ"],
    # BR-VT cũ
    "TP. Vũng Tàu cũ": ["TP. Bà Rịa cũ", "Huyện Long Đất cũ"],
    "TP. Bà Rịa cũ": ["TP. Vũng Tàu cũ", "TP. Phú Mỹ cũ", "Huyện Long Đất cũ", "Huyện Châu Đức cũ"],
    "TP. Phú Mỹ cũ": ["TP. Bà Rịa cũ", "Huyện Châu Đức cũ"],
    "Huyện Long Đất cũ": ["TP. Vũng Tàu cũ", "TP. Bà Rịa cũ", "Huyện Châu Đức cũ", "Huyện Xuyên Mộc cũ"],
    "Huyện Châu Đức cũ": ["TP. Bà Rịa cũ", "TP. Phú Mỹ cũ", "Huyện Long Đất cũ", "Huyện Xuyên Mộc cũ"],
    "Huyện Xuyên Mộc cũ": ["Huyện Long Đất cũ", "Huyện Châu Đức cũ"],
    "Đặc khu Côn Đảo": [],
}

# Exact Vietnamese spell fixes for known PDF typos/artifacts (code is never modified)
WORD_REPLACEMENTS = [
    ("3giamDinh22810@0", "30"),
    ("Vươn Lài", "Vườn Lài"),
    ("Tân Uên", "Tân Uyên"),
    ("Trường Chính", "Trường Chinh"),
    ("Chánh Nghia", "Chánh Nghĩa"),
    ("đườngVõ", "đường Võ"),
    ("phườngTân", "phường Tân"),
    ("xãLong", "xã Long"),
    ("xãPhước", "xã Phước"),
    ("xãHòa", "xã Hòa"),
    ("tếxã", "tế xã"),
    ("Haỉ", "Hải"),
    ("Haỉ", "Hải"),
    ("Điêm̉", "Điểm"),
    ("Traṃ", "Trạm"),
    ("Phươć", "Phước"),
    ("Taù", "Tàu"),
    ("y tê ", "y tế "),
    ("Y tê ", "Y tế "),
    ("Trạm y tê,", "Trạm y tế,"),
    ("Tếphường", "Tế phường"),
    ("Điểm Y tế1", "Điểm Y tế 1"),
    ("Điểm Y tế2", "Điểm Y tế 2"),
    ("Điểm Y tế3", "Điểm Y tế 3"),
    ("Điểm Y tế4", "Điểm Y tế 4"),
    ("Điểm Y tế5", "Điểm Y tế 5"),
    ("Điểm Y tế6", "Điểm Y tế 6"),
    ("Điểm y tế1", "Điểm y tế 1"),
    ("Điểm y tế2", "Điểm y tế 2"),
    ("Y tế1", "Y tế 1"),
    ("Y tế2", "Y tế 2"),
    ("Phan Bôị Châu", "Phan Bội Châu"),
    ("Bôị", "Bội"),
]

# Combining tone marks (excluding non-tone vowel modifiers like horn/breve/circumflex)
TONE_MARKS = set("\u0300\u0301\u0303\u0309\u0323")
VOWELS_NFD = set("aeiouyAEIOUY")


def _reorder_displaced_tone_marks(text: str) -> str:
    """Fix PDFs where combining tone marks are placed on a trailing consonant/space.

    Examples:
      'phươǹ g' -> 'phường' -> NFC 'phường'
      'Thaǹ h'  -> 'Thành'  -> NFC 'Thành'
      'Vuñ g'   -> 'Vũng'   -> NFC 'Vũng'
      'xa ̃Phươć' -> 'xã Phước' -> NFC 'xã Phước'
    """
    nfd = unicodedata.normalize("NFD", text)
    # Collapse space immediately before a tone mark: 'xa ̃' -> 'xã'
    nfd = re.sub(r" ([\u0300\u0301\u0303\u0309\u0323])", r"\1", nfd)
    # Also fix 'phố' / 'Haỉ' / 'Đoaǹ' where tone mark lands on a consonant cluster after vowel
    chars = list(nfd)
    out: list[str] = []
    i = 0
    while i < len(chars):
        ch = chars[i]
        if ch in TONE_MARKS and out:
            # Find previous base character
            prev_base_idx = len(out) - 1
            while prev_base_idx >= 0 and unicodedata.category(out[prev_base_idx]) == "Mn":
                prev_base_idx -= 1
            if prev_base_idx >= 0 and out[prev_base_idx] not in VOWELS_NFD:
                # Scan backwards to find the last vowel cluster in the current word (skipping combining marks)
                v_idx = prev_base_idx - 1
                while v_idx >= 0 and (out[v_idx].isalpha() or unicodedata.category(out[v_idx]) == "Mn"):
                    if out[v_idx] in VOWELS_NFD:
                        break
                    v_idx -= 1
                if v_idx >= 0 and out[v_idx] in VOWELS_NFD:
                    # Insert right after the vowel (and any circumflex/breve/horn attached to it)
                    ins = v_idx + 1
                    while ins < len(out) and unicodedata.category(out[ins]) == "Mn":
                        ins += 1
                    out.insert(ins, ch)
                    # Remove accidental space right after this tone mark in original PDF (e.g. 'phươǹ g' -> 'phường')
                    if i + 1 < len(chars) and chars[i + 1] == " " and i + 2 < len(chars) and chars[i + 2].islower():
                        # Check whether the trailing chars form a known suffix like 'g', 'h', 'c', 'm', 'n', 'p', 't'
                        if prev_base_idx >= 0 and out[prev_base_idx].lower() in ("n", "g") and chars[i + 2] in ("g", "h"):
                            i += 1  # skip stray space
                    i += 1
                    continue
        out.append(ch)
        i += 1
    result = "".join(out)
    # Fix stray space inside words broken by PDF diacritics (e.g. 'Than h' -> 'Thanh', 'phươn g' -> 'phương', 'Vuñ g' -> 'Vũng')
    result = unicodedata.normalize("NFC", result)
    # Specific syllable joins after reordering
    syllable_fixes = [
        (r"\bphườ?n\s+g\b", "phường"),
        (r"\bPhườ?n\s+g\b", "Phường"),
        (r"\bđườ?n\s+g\b", "đường"),
        (r"\bĐườ?n\s+g\b", "Đường"),
        (r"\bThà?n\s+h\b", "Thành"),
        (r"\bthà?n\s+h\b", "thành"),
        (r"\bVũ?n\s+g\b", "Vũng"),
        (r"\bvũ?n\s+g\b", "vũng"),
        (r"\bHoà?n\s+g\b", "Hoàng"),
        (r"\bhoà?n\s+g\b", "hoàng"),
        (r"\bTrầ?n\s+P", "Trần P"),
    ]
    for pat, rep in syllable_fixes:
        result = re.sub(pat, rep, result)
    result = re.sub(r"\bphườn\s+g\b", "phường", result, flags=re.I)
    result = re.sub(r"\bđườn\s+g\b", "đường", result, flags=re.I)
    result = re.sub(r"\bThàn\s+h\b", "Thành", result)
    result = re.sub(r"\bthàn\s+h\b", "thành", result)
    result = re.sub(r"\bVũn\s+g\b", "Vũng", result)
    result = re.sub(r"\bHoàn\s+g\b", "Hoàng", result)
    # Ensure space after 'xã'/'phường' before capitalized word if PDF glued them
    result = re.sub(r"\b(xã|Xã|phường|Phường)([A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ])", r"\1 \2", result)
    result = re.sub(r"\s*,\s*", ", ", result)
    result = re.sub(r"\s{2,}", " ", result).strip()
    return result


def fix_broken_vn(raw: Any) -> str:
    if raw is None:
        return ""
    s = str(raw).replace("\n", " ").replace("\r", " ").replace("\t", " ")
    s = re.sub(r"\s{2,}", " ", s).strip()
    # Replace known watermark/typo artifacts first
    s = s.replace("3giamDinh22810@0", "30")
    s = re.sub(r"giamDinh\d+@?\d*", "", s, flags=re.I)
    # Clean tone mark placement
    s = _reorder_displaced_tone_marks(s)
    # Normalize Hoà -> Hòa style for consistent ward matching while keeping normal Vietnamese
    s = unicodedata.normalize("NFC", s)
    for bad, good in WORD_REPLACEMENTS:
        if bad in s:
            s = s.replace(bad, good)
    # Fix missing space after 'số'/'đường'/'tế'/'xã'/'phường' caused by broken PDF marks
    s = re.sub(r"\b(tế|Tế)(xã|Xã|phường|Phường)", r"\1 \2", s)
    s = re.sub(r"\b(xã|Xã)(Phước|Long|Hòa|Bàu)", r"\1 \2", s)
    s = re.sub(r"\b([Ss]ố)\s+", r"\1 ", s)
    s = re.sub(r"\s+,", ",", s)
    s = re.sub(r",\s*,", ",", s)
    s = re.sub(r"\s{2,}", " ", s).strip()
    # Normalize trailing standalone colon at start of address (e.g. ": Khu phố...")
    s = re.sub(r"^:\s*", "", s)
    return s


def fold_vn(text: str) -> str:
    """Accent-insensitive lowercase folding for fast search matching."""
    if not text:
        return ""
    s = text.replace("đ", "d").replace("Đ", "D")
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s{2,}", " ", s.lower()).strip()


def normalize_ward_name(raw_w: str) -> str:
    w = unicodedata.normalize("NFC", raw_w).strip(" ,.-–:")
    # Normalize common tone placement variations (Hoà -> Hòa, etc.)
    replacements = {
        "Hoà": "Hòa",
        "hoà": "Hòa",
        "Hùng Hoà": "Hùng Hòa",
        "Vươn Lài": "Vườn Lài",
        "Tân Uên": "Tân Uyên",
        "rạch Dừa": "Rạch Dừa",
        "chánh hiệp": "Chánh Hiệp",
        "An nhơn": "An Nhơn",
        "Gò vấp": "Gò Vấp",
        "Hạnh thông": "Hạnh Thông",
        "Trung Mỹ tây": "Trung Mỹ Tây",
    }
    w = replacements.get(w, w)
    w = re.sub(r"Hoà\b", "Hòa", w)
    w = re.sub(r"hoà\b", "Hòa", w)
    # Match canonical title casing by comparing against lookup table
    return w


def build_folded_ward_index() -> dict[str, dict[str, tuple[str, str]]]:
    idx: dict[str, dict[str, tuple[str, str]]] = {}
    for region, mapping in WARD_TO_DISTRICT.items():
        idx[region] = {fold_vn(ward): (ward, dist) for ward, dist in mapping.items()}
    return idx


FOLDED_WARD_INDEX = build_folded_ward_index()


def resolve_ward_and_district(region: str, name: str, address: str) -> tuple[str, str]:
    reg_idx = FOLDED_WARD_INDEX[region]

    def match_candidate(cand: str) -> tuple[str, str] | None:
        c = normalize_ward_name(cand)
        fc = fold_vn(c)
        if fc in reg_idx:
            return reg_idx[fc]
        # Partial prefix match (e.g., "Nhuận" -> handled via name fallback first, or "Tân Thuận -")
        c_clean = re.sub(r"\s*[-–].*$", "", c).strip()
        fc_clean = fold_vn(c_clean)
        if fc_clean in reg_idx:
            return reg_idx[fc_clean]
        return None

    # 1. Try regex extraction from address first, then name
    for src in (address, name):
        s = re.sub(
            r",?\s*(?:Thành\s*[Pp]hố\s*Hồ\s*Chí\s*Minh|TP\.?\s*Hồ\s*Chí\s*Minh|TP\.?\s*HCM|TPHCM|Tp\.?\s*Hồ\s*Chí\s*Minh|Tp\.?\s*HCM|Việt\s*Nam)\.?$",
            "",
            src,
            flags=re.I,
        ).strip(" ,.")
        matches = re.findall(
            r"(?:Phường|Xã|Đặc\s*khu|Thị\s*trấn|(?<![A-Za-z])P\.)\s*([^,|;]+)",
            s,
            flags=re.I,
        )
        for m in reversed(matches):
            cand = re.sub(r"\s*(?:Thành\s*phố|TP\.?|TPHCM|Tp\.?).*$", "", m, flags=re.I).strip(" ,.-–")
            hit = match_candidate(cand)
            if hit:
                return hit

    # 2. Fallback: substring scan on address + name using longest ward names first
    combined_folded = fold_vn(address + " " + name)
    for fw in sorted(reg_idx.keys(), key=len, reverse=True):
        if re.search(rf"\b{re.escape(fw)}\b", combined_folded):
            return reg_idx[fw]

    return ("", "")


def normalize_tier(tier_raw: str) -> tuple[str, str]:
    t = tier_raw.lower()
    if "chuyên sâu kỹ thuật cao" in t:
        return ("chuyen_sau", "Cấp chuyên sâu kỹ thuật cao")
    if "chuyên sâu" in t:
        return ("chuyen_sau", "Cấp chuyên sâu")
    if "cơ bản" in t:
        if "tạm xếp" in t:
            return ("co_ban", "Tạm xếp cấp cơ bản")
        return ("co_ban", "Cấp cơ bản")
    return ("ban_dau", "Cấp ban đầu")


def normalize_type(type_raw: str) -> tuple[str, str]:
    t = type_raw.lower()
    if "ngoài công lập" in t:
        return ("ngoai_cong_lap", "Ngoài công lập")
    return ("cong_lap", "Công lập")


def evaluate_registration(reg_raw: str) -> tuple[bool, str, str]:
    s = reg_raw.lower()
    eligible = (
        "được đăng ký mới và đổi nơi kcb tất cả các nhóm đối tượng" in s
        and "không nhận đăng ký mới" not in s
        and "chỉ tiếp nhận" not in s
    )
    lock_reason = ""
    age_note = ""
    if not eligible:
        if "chỉ tiếp nhận" in s or "tiếp nhận viên chức" in s:
            lock_reason = "Chỉ nhận viên chức / nhóm đặc thù"
        elif "trẻ em dưới 6 tuổi" in s or "học sinh dưới 15 tuổi" in s:
            lock_reason = "Chỉ nhận trẻ em dưới 6 tuổi & HS dưới 15 tuổi"
        elif "người nước ngoài" in s:
            lock_reason = "Chỉ gia hạn thẻ cũ (đổi mới: chỉ người nước ngoài)"
        elif "gia hạn thẻ cũ" in s:
            lock_reason = "Chỉ nhận gia hạn thẻ cũ (không nhận đổi/đăng ký mới)"
        else:
            lock_reason = "Hạn chế tiếp nhận đăng ký mới/đổi nơi KCB"
    else:
        if "không nhận dưới 15 tuổi" in s:
            age_note = "Không nhận dưới 15 tuổi"
        elif "không nhận dưới 16 tuổi" in s:
            age_note = "Không nhận dưới 16 tuổi"
    return eligible, lock_reason, age_note


NEGATION_PATTERNS = (
    "không thực hiện",
    "không khám",
    "không làm việc",
    "không nhận khám",
    "không mở cửa",
    "không tổ chức",
    "nghỉ chủ nhật",
    "nghỉ thứ 7",
    "nghỉ thứ bảy",
    "nghỉ lễ",
    "trừ chủ nhật",
    "trừ thứ 7",
    "trừ thứ bảy",
    "chưa thực hiện",
)

TIME_RANGE_AFTER_HOURS_RE = re.compile(
    r"(?:17\s*(?:h|g|giờ|:)\s*(?:30|45)|(?:18|19|20|21|22)\s*(?:h|g|giờ|:)\s*\d{0,2}|t21700|t71700|cn0?7)",
    flags=re.I,
)


def parse_schedule(note: str) -> dict[str, Any]:
    """Negation-aware clause-by-clause schedule extractor."""
    if not note:
        return {"sat": False, "sun": False, "after_hours": False, "is_247": False, "labels": [], "short": "Chưa ghi rõ giờ khám"}

    # Strip parenthetical age/group exclusions so they never mask opening hours
    note_clean = re.sub(
        r"\([^)]*không\s*(?:nhận|khám)[^)]*(?:trẻ\s*em|tuổi|dưới\s*\d+)[^)]*\)",
        "",
        note,
        flags=re.I,
    )
    # Split into clauses without cutting across 'thứ 2 đến ...'
    raw_clauses = re.split(r"[;\n]+|(?<!\d)\.(?!\d)", note_clean)
    clauses = [c.strip() for c in raw_clauses if c.strip()]

    sat = False
    sun = False
    after_hours = False
    is_247 = False

    def is_negative_clause(cl: str) -> bool:
        cl_l = cl.lower()
        return any(neg in cl_l for neg in NEGATION_PATTERNS)

    def has_time_indicator(cl: str) -> bool:
        return bool(re.search(r"\d{1,2}\s*(?:h|g|giờ|:)\s*\d{0,2}|24\s*[/h]", cl, flags=re.I))

    for cl in clauses:
        cl_l = cl.lower()
        if is_negative_clause(cl_l):
            continue

        # 24/7 or 24/24
        if re.search(r"24\s*(?:h00)?\s*/\s*24|24\s*/\s*7|24g\s*/\s*24", cl_l):
            if "thời gian làm việc hàng ngày" in cl_l or "làm việc hàng ngày" in cl_l:
                is_247 = True
                after_hours = True
                sat = True
                sun = True
            else:
                # Emergency / inpatient 24/24 doesn't guarantee regular outpatient Sunday clinic
                is_247 = True
                after_hours = True

        # Full week range (Monday -> Sunday) implies BOTH Saturday & Sunday!
        if re.search(
            r"thứ\s*(?:2|hai)\s*đến\s*(?:thứ\s*)?(?:chủ\s*nhật|cn)|"
            r"cả\s*tuần|"
            r"hàng\s*ngày|"
            r"tất\s*cả\s*các\s*ngày",
            cl_l,
        ):
            if "sắp xếp" not in cl_l and "phân công" not in cl_l:
                sat = True
                sun = True

        # Saturday
        if re.search(
            r"thứ\s*(?:2|hai)\s*đến\s*(?:thứ\s*)?(?:7|bảy)|"
            r"thứ\s*(?:7|bảy)|"
            r"\bt7\s*[:\-0-2]|"
            r"\bt70[6789]|"
            r"cuối\s*tuần",
            cl_l,
        ):
            if "sắp xếp" not in cl_l and "phân công" not in cl_l:
                sat = True

        # Sunday
        if re.search(
            r"chủ\s*nhật|"
            r"\bcn\s*[:\-0-2]|"
            r"\bcn\s*(?:từ|sáng|chiều)|"
            r"\bcn0[6789]",
            cl_l,
        ):
            if "sắp xếp" not in cl_l and "phân công" not in cl_l:
                sun = True

        # Special compact format like "T20700-1700; T70700-1700"
        if re.search(r"\bT7\d{4}", cl, flags=re.I):
            sat = True
        if re.search(r"\bCN\d{4}", cl, flags=re.I):
            sun = True
        if re.search(r"\bT[2-7](?:17[3-5]\d|1[89]\d{2}|2[0-2]\d{2})", cl, flags=re.I) or re.search(
            r"\bT[2-7]\d{4}-(?:17[3-5]\d|1[89]\d{2}|2[0-2]\d{2})", cl, flags=re.I
        ):
            after_hours = True

        # After hours: explicit evening hours OR 'ngoài giờ' with concrete time (not just generic "theo lịch sắp xếp")
        if ("ngoài giờ" in cl_l and has_time_indicator(cl_l)) or TIME_RANGE_AFTER_HOURS_RE.search(cl_l):
            # Avoid false positive on "từ 17h00" ending regular hours
            if re.search(r"17\s*(?:h|g|giờ|:)\s*(?:30|45)|(?:18|19|20|21|22)\s*(?:h|g|giờ|:)", cl_l):
                after_hours = True
            elif "ngoài giờ" in cl_l and has_time_indicator(cl_l):
                after_hours = True

    # Double-check explicit global negation for Sunday ("Chủ nhật: Không", "Chủ nhật nghỉ", "Không KCB chủ nhật")
    note_l = note.lower()
    if re.search(r"chủ\s*nhật\s*(?:và\s*(?:các\s*)?ngày\s*(?:nghỉ\s*)?lễ[^.:;\n]{0,20})?[:\-]?\s*(?:cơ\s*sở\s*)?(?:không\s*(?:thực\s*hiện|khám|làm\s*việc)|nghỉ)", note_l):
        # Only revoke sun if there isn't a separate explicit positive Sunday opening time
        if not re.search(r"chủ\s*nhật\s*[:\-]?\s*(?:sáng|chiều|từ)?\s*\d{1,2}\s*(?:h|g|giờ|:)", note_l):
            sun = False
    if re.search(r"không\s*(?:thực\s*hiện|khám|làm\s*việc)[^.;\n]{0,35}(?:chủ\s*nhật|\bcn\b)", note_l):
        if not re.search(r"chủ\s*nhật\s*[:\-]?\s*(?:sáng|chiều|từ)?\s*\d{1,2}\s*(?:h|g|giờ|:)", note_l):
            sun = False

    labels = []
    if is_247:
        labels.append("24/7 / Cấp cứu")
    if sat:
        labels.append("Thứ 7")
    if sun:
        labels.append("Chủ nhật")
    if after_hours and not is_247:
        labels.append("Ngoài giờ")
    if not labels:
        labels.append("Giờ hành chính")

    short = re.sub(r"\s{2,}", " ", note).strip()
    if len(short) > 150:
        short = short[:147].rsplit(" ", 1)[0] + "…"

    return {
        "sat": sat,
        "sun": sun,
        "after_hours": after_hours,
        "is_247": is_247,
        "labels": labels,
        "short": short,
    }


def compute_near_hq_ring(region: str, old_district: str, ward: str) -> int | None:
    if region != "tphcm":
        return None
    if ward == "Diên Hồng" or old_district == "Quận 10 cũ":
        return 0
    if old_district in ("Quận 11 cũ", "Quận 5 cũ", "Quận 3 cũ", "Quận Tân Bình cũ"):
        return 1
    if old_district in (
        "Quận 1 cũ",
        "Quận 4 cũ",
        "Quận 6 cũ",
        "Quận 8 cũ",
        "Quận Phú Nhuận cũ",
        "Quận Bình Thạnh cũ",
        "Quận Tân Phú cũ",
        "Quận 7 cũ",
        "Quận Gò Vấp cũ",
    ):
        return 2
    return None


COMMUNE_FALLBACK = {
    "binh loi", "tan nhut", "binh chanh", "hung long", "binh hung", "vinh loc", "tan vinh loc",
    "hoc mon", "ba diem", "xuan thoi son", "dong thanh",
    "cu chi", "tan an hoi", "thai my", "an nhon tay", "nhuan duc", "phu hoa dong", "binh my",
    "nha be", "hiep phuoc",
    "binh khanh", "an thoi dong", "can gio", "thanh an",
    "bac tan uyen", "thuong tan", "bau bang", "tru van tho",
    "dau tieng", "long hoa", "minh thanh", "thanh an",
    "phu giao", "an long", "phuoc hoa", "phuoc thanh",
    "long dien", "long hai", "phuoc hai", "dat do",
    "chau duc", "ngai giao", "kim long", "binh gia", "nghia thanh", "xuan son",
    "xuyen moc", "ho tram", "binh chau", "bau lam", "hoa hiep", "hoa hoi",
    "long son", "chau pha",
}


def resolve_ward_full(ward: str, name: str, address: str) -> str:
    """Return exact administrative prefix + ward name (Phường / Xã / Đặc khu)."""
    f_src = fold_vn(f"{address} {name}")
    f_ward = fold_vn(ward)
    if f_ward == "con dao" or re.search(rf"dac\s*khu\s+{re.escape(f_ward)}\b", f_src):
        return f"Đặc khu {ward}"
    if re.search(rf"\bxa\s+{re.escape(f_ward)}\b", f_src):
        return f"Xã {ward}"
    if re.search(rf"(?:\bphuong|\bp\.)\s*{re.escape(f_ward)}\b", f_src):
        return f"Phường {ward}"
    if f_ward in COMMUNE_FALLBACK:
        return f"Xã {ward}"
    return f"Phường {ward}"


def build_display_name(official_name: str) -> str:
    """Produce a clean, human-readable facility name free of cryptic acronyms & legal wrappers."""
    s = unicodedata.normalize("NFC", official_name).strip()

    # Expand cryptic medical/admin acronyms
    abbr_map = [
        (r"\bTYT\b", "Trạm Y tế"),
        (r"\bPKĐK\b", "Phòng khám đa khoa"),
        (r"\bPKYD\b", "Phòng khám Y dược"),
        (r"\bTTYK\b", "Trung tâm Y khoa"),
        (r"\bBVĐK\b", "Bệnh viện đa khoa"),
        (r"\bPHCN\b", "Phục hồi chức năng"),
        (r"\bYHCT\b", "Y học cổ truyền"),
        (r"\bDVTM\b", "Dịch vụ thương mại"),
        (r"\bTP\.?\s*HCM\b", "TP. Hồ Chí Minh"),
        (r"\bTPHCM\b", "TP. Hồ Chí Minh"),
        (r"\bTp\.?\s*Hồ Chí Minh\b", "TP. Hồ Chí Minh"),
        (r"\bKCB\b", "Khám chữa bệnh"),
        (r"\bBV\b", "Bệnh viện"),
    ]
    for pat, rep in abbr_map:
        s = re.sub(pat, rep, s)

    # Known noisy corporate wrapper simplifications (keeps brand crystal clear)
    exact_cleanup = [
        (r"^Phòng khám đa khoa\s*\(thuộc\s+CN\s+Cty\s+CP\s+ĐT\s+Khang\s+Minh\s*-\s*Trung tâm Y khoa\s+Kỳ Hòa\)$", "Phòng khám đa khoa Kỳ Hòa"),
        (r"^Phòng khám đa khoa\s*\(thuộc\s+CTy\s+TNHH\s+MTV\s+Phòng khám đa khoa\s+An Phúc\)$", "Phòng khám đa khoa An Phúc"),
        (r"^Phòng khám đa khoa\s*\(thuộc\s+chi nhánh\s+Công ty\s+TNHH\s+Phòng khám đa khoa\s+Hạnh Phúc\)$", "Phòng khám đa khoa Hạnh Phúc"),
        (r"^Bệnh viện đa khoa Tân Định\s*-\s*Cơ sở 2\s*\(Phòng khám đa khoa\)$", "Bệnh viện đa khoa Tân Định (Cơ sở 2)"),
        (r"^Bệnh viện đa khoa Chánh Hưng\s*-\s*cơ sở 2\s*\(Phòng khám đa khoa\)$", "Bệnh viện đa khoa Chánh Hưng (Cơ sở 2)"),
    ]
    for pat, rep in exact_cleanup:
        if re.match(pat, s, flags=re.I):
            return rep

    # Expand remaining corporate abbreviations in case kept in fallback
    def expand_corp(txt: str) -> str:
        t = txt
        t = re.sub(r"\bCTy\b|\bCty\b|\bCTCP\b", lambda m: "Công ty Cổ phần" if m.group(0).upper() == "CTCP" else "Công ty", t)
        t = re.sub(r"\bCP\b", "Cổ phần", t)
        t = re.sub(r"\bCN\b", "Chi nhánh", t)
        t = re.sub(r"\bĐT\b", "Đầu tư", t)
        t = re.sub(r"\bSX\b", "Sản xuất", t)
        t = re.sub(r"\bTM\b", "Thương mại", t)
        t = re.sub(r"\bDV\b", "Dịch vụ", t)
        t = re.sub(r"\bMTV\b", "một thành viên", t)
        return re.sub(r"\s{2,}", " ", t).strip()

    # Try simplifying "Bệnh viện X thuộc Công ty ..." -> "Bệnh viện X"
    m_bv = re.match(r"^(Bệnh viện[^()]{4,80}?)\s+thuộc\s+(?:chi nhánh\s+)?(?:Công ty|CTy|Cty|CTCP)\b.*$", s, flags=re.I)
    if m_bv:
        cand = m_bv.group(1).strip(" ,.-–")
        if len(cand) >= 12:
            return re.sub(r"\s{2,}", " ", cand)

    # Try simplifying "Phòng khám đa khoa (thuộc ... Phòng khám đa khoa X)" or "thuộc Công ty TNHH Phòng khám đa khoa X" -> "Phòng khám đa khoa X"
    m_pk_dup = re.search(
        r"Phòng khám đa khoa\s*(?:\([^)]*|\s+thuộc\s+)(?:Phòng khám đa khoa|Trung tâm Y khoa|Phòng khám)\s+([^)]+?)(?:\)|$)",
        s,
        flags=re.I,
    )
    if m_pk_dup and s.lower().startswith("phòng khám đa khoa"):
        brand = m_pk_dup.group(1).strip(" ,.-–")
        brand = re.sub(r"\s*-\s*(?:Công ty|Chi nhánh).*$", "", brand, flags=re.I).strip(" ,.-–")
        if len(brand) >= 3 and not re.match(r"^(?:TNHH|Cổ phần|CP|MTV|DV|TM)\b", brand, flags=re.I):
            return re.sub(r"\s{2,}", " ", f"Phòng khám đa khoa {brand}")

    # General pattern: strip "(thuộc ...)" trailing legal text if preceding name already has a brand name
    m_paren = re.match(r"^([^()]{12,}?)\s*\(thuộc\s+[^)]+\)\s*$", s, flags=re.I)
    if m_paren:
        head = m_paren.group(1).strip(" ,.-–")
        if head.lower() not in ("phòng khám đa khoa", "phòng khám", "bệnh viện đa khoa", "bệnh viện"):
            return head

    # Clean trailing "thuộc Công ty ..." if preceding name already identifies the clinic uniquely
    m_thuoc = re.match(r"^([^()]{12,}?)\s*[-–]?\s*thuộc\s+(?:chi nhánh\s+)?(?:Công ty|CTy|Cty|CTCP|CN)\b.*$", s, flags=re.I)
    if m_thuoc:
        head = m_thuoc.group(1).strip(" ,.-–")
        if head.lower() not in ("phòng khám đa khoa", "phòng khám", "bệnh viện đa khoa", "bệnh viện"):
            return head

    # Clean "Phòng khám đa khoa (thuộc ... - Brand)" -> keep Brand if clear
    m_dash = re.match(r"^Phòng khám đa khoa\s*\(thuộc\s+[^)]*?[-–]\s*(?:Trung tâm Y khoa|Phòng khám đa khoa|Y khoa)?\s*([^)-]{3,40})\)\s*$", s, flags=re.I)
    if m_dash:
        brand = m_dash.group(1).strip(" ,.-–")
        if not re.match(r"^(?:TNHH|CP|Cổ phần|Chi nhánh|CN\s|CTy|Cty|Công ty)", brand, flags=re.I):
            return f"Phòng khám đa khoa {brand}"

    # Clean trailing "- Công ty ..." legal duplicate suffix (e.g. Phúc Gia Khang 1, Khánh Tâm)
    m_dash_corp = re.match(r"^([^()]{12,}?)\s*[-–]\s*(?:Công ty|CTy|Cty|CTCP)\b.*$", s, flags=re.I)
    if m_dash_corp:
        head = m_dash_corp.group(1).strip(" ,.-–")
        if head.lower() not in ("phòng khám đa khoa", "phòng khám", "bệnh viện đa khoa", "bệnh viện"):
            return re.sub(r"\s{2,}", " ", head)

    # Fallback: expand corporate shorthand so no cryptic acronym remains
    s = expand_corp(s)
    # Remove accidental empty double spaces or stray trailing punctuation
    s = re.sub(r"\s*\(\s*\)\s*", " ", s)
    s = re.sub(r"\s{2,}", " ", s).strip(" ,.-–")
    return s


def clean_address(address: str, ward_full: str) -> str:
    """Standardize address punctuation, ward/city labels, and expand cryptic abbreviations."""
    s = unicodedata.normalize("NFC", address).strip()
    s = re.sub(r"[\s,;:]+$", "", s).strip()

    # Expand shorthand road/ward/quarter abbreviations
    s = re.sub(r"\bĐs\.?\s*", "Đường số ", s, flags=re.I)
    s = re.sub(r"\bKP\.?\s*", "Khu phố ", s, flags=re.I)
    s = re.sub(r"\bQL\.?\s*(\d+)", r"Quốc lộ \1", s, flags=re.I)
    s = re.sub(r"\bTL\.?\s*(\d+)", r"Tỉnh lộ \1", s, flags=re.I)
    s = re.sub(r"\bĐT\.?\s*(\d+)", r"Đường tỉnh \1", s, flags=re.I)
    s = re.sub(r"\bDT\.?\s*(\d+)", r"Đường tỉnh \1", s, flags=re.I)
    s = re.sub(r"(?<![A-Za-zÀ-ỹ])P\.\s*", "Phường ", s)

    # Fix known truncated addresses
    if not re.search(r"(hồ\s*chí\s*minh|tphcm|tp\.?\s*hcm)", s, flags=re.I):
        if fold_vn(ward_full) not in fold_vn(s):
            s = f"{s}, {ward_full}"
        s = f"{s}, TP. Hồ Chí Minh"
    else:
        # Standardize city suffix to ", TP. Hồ Chí Minh"
        s = re.sub(
            r",?\s*(?:Thành\s*[Pp]hố\.?\s*Hồ\s*Chí\s*Minh|TP\.?\s*Hồ\s*Chí\s*Minh|Tp\.?\s*Hồ\s*Chí\s*Minh|TP\.?\s*HCM|TPHCM|Tp\.?\s*HCM|Việt\s*Nam)\.?$",
            ", TP. Hồ Chí Minh",
            s,
            flags=re.I,
        )
        s = re.sub(r",?\s*Việt\s*Nam\.?$", "", s, flags=re.I)

    # Insert comma before Phường / Xã / Đặc khu when missing (case-insensitive)
    s = re.sub(r"(?<=[A-Za-zÀ-ỹ0-9])\s+(?=(?:phường|xã|đặc khu)\s)", ", ", s, flags=re.I)
    # Remove duplicate ", ," and fix spacing around commas
    s = re.sub(r"\s*,\s*", ", ", s)
    s = re.sub(r"(?:,\s*){2,}", ", ", s)
    # Clean stray "TP.," or "Tp." right before ", TP. Hồ Chí Minh"
    s = re.sub(r",?\s*TP\.?\s*,?\s*TP\. Hồ Chí Minh", ", TP. Hồ Chí Minh", s, flags=re.I)
    # Clean stray duplicate "Thành phố Hồ Chí Minh" inside string
    s = re.sub(r"Thành\s*phố\.?\s*Hồ\s*Chí\s*Minh", "TP. Hồ Chí Minh", s, flags=re.I)
    s = re.sub(r",\s*TP\. Hồ Chí Minh,\s*TP\. Hồ Chí Minh", ", TP. Hồ Chí Minh", s)
    s = re.sub(r"\s{2,}", " ", s).strip(" ,.-–")
    return s


def _compact_times(text: str) -> str:
    s = text
    # Fix typo "11h giờ 30 phút" -> "11h30"
    s = re.sub(r"\b(\d{1,2})\s*h\s*giờ\s*(\d{2})(?:\s*phút)?\b", r"\1h\2", s, flags=re.I)
    # Fix "7 giờ 16 giờ 30" -> "7h00 đến 16h30"
    s = re.sub(r"\b0?(\d{1,2})\s*giờ\s+0?(\d{1,2})\s*giờ\s*(\d{2})\b", r"\1h00 đến \2h\3", s, flags=re.I)
    # "07 giờ 00 phút" / "7 giờ 00" -> "7h00"; keep trailing space intact!
    s = re.sub(r"\b0?(\d{1,2})\s*(?:giờ|g|h)\s*(\d{2})(?:\s*phút)?\b", r"\1h\2", s, flags=re.I)
    # Standalone "7 giờ" -> "7h00"
    s = re.sub(r"\b0?(\d{1,2})\s*giờ\b", r"\1h00", s, flags=re.I)
    # Standalone "7h" or "20h" (not followed by digits) -> "7h00" / "20h00"
    s = re.sub(r"\b0?(\d{1,2})h(?![\d/])", r"\1h00", s)
    # "24h00/24h00" or "24h/24h" -> "24/24"
    s = re.sub(r"\b24\s*(?:h00|h|g00|g)?\s*/\s*24\s*(?:h00|h|g00|g)?\b", "24/24", s, flags=re.I)
    # "07h00" -> "7h00"
    s = re.sub(r"\b0([0-9])h(\d{2})\b", r"\1h\2", s)
    # Missing "đến" between two times e.g. "7h00 16h30"
    s = re.sub(r"\b(\d{1,2}h\d{2})\s+(\d{1,2}h\d{2})\b", r"\1 đến \2", s)
    # Ensure space after a timestamp glued to a letter (e.g. "16h30Khám", "7h30đến")
    s = re.sub(r"(\d{1,2}h\d{2})(?=[A-Za-zÀ-ỹ])", r"\1 ", s)
    # Insert ". " between timestamp and new capitalized clause like "16h30 Khám" / "21h00 Nội"
    s = re.sub(r"(\d{1,2}h\d{2})\s+(?=(?:Khám|Nội|Ngoài|Chủ|Thứ\s+7|Cấp)\b)", r"\1. ", s)
    # Tighten "7h00 - 11h30" -> "7h00–11h30"
    s = re.sub(r"\b(\d{1,2}h\d{2})\s*[-–]\s*(\d{1,2}h\d{2})\b", r"\1–\2", s)
    return s


def _translate_compact_day_codes(note: str) -> str:
    """Handle machine-like codes such as T20700-1700;T30700-1700;... (STT 256 / 77156)."""
    if not re.search(r"\bT2\d{4}", note, flags=re.I):
        return note
    return (
        "Thứ 2 đến Thứ 7: 7h00–17h00 (ngoài giờ: 17h00–18h00). "
        "Chủ nhật và ngày lễ: Nghỉ."
    )


def build_schedule_clean(note: str) -> str:
    """Produce concise, plain-Vietnamese hours free of legal citations, CV codes, and KCB jargon."""
    if not note:
        return "Liên hệ cơ sở để biết giờ khám"

    s = unicodedata.normalize("NFC", note).strip()
    s = _translate_compact_day_codes(s)
    if s.startswith("Thứ 2 đến Thứ 7: 7h00–17h00 (ngoài giờ: 17h00–18h00)"):
        return s

    # Remove legal/administrative/group/age parentheticals (shown cleanly via age_note/lock_reason)
    def strip_bad_paren(m: re.Match[str]) -> str:
        inner = m.group(1)
        if re.search(
            r"(thông\s*tư|công\s*văn|\bcv\s*\d|\bcv\s*số|điều\s*\d|khoản\s*\d|nghị\s*định|quyết\s*định|"
            r"bộ\s*luật|theo\s*quy\s*định|tiếp\s*nhận\s*(?:cho\s*)?(?:cán\s*bộ|viên\s*chức|toàn\s*thể)|"
            r"không\s*nhận\s*(?:khám|chữa|bệnh|kcb|\s)*(?:trẻ\s*em|dưới\s*\d)|được\s*đăng\s*ký\s*kcb\s*trẻ\s*em|"
            r"nhận\s*đăng\s*ký\s*kcb\s*trẻ\s*em|nhóm\s*đối\s*tượng)",
            inner,
            flags=re.I,
        ):
            return ""
        return m.group(0)

    s = re.sub(r"\(([^)]*)\)", strip_bad_paren, s)

    # Remove trailing boilerplate administrative sentences
    s = re.sub(
        r"[-+•]?\s*thời\s*gian\s*trực\s*và\s*làm\s*ngoài\s*giờ[^.]*\.?",
        "",
        s,
        flags=re.I,
    )
    s = re.sub(r"đảm\s*bảo\s*thời\s*gian\s*làm\s*việc\s*theo\s*quy\s*định", "", s, flags=re.I)

    # Known typos
    s = re.sub(r"\bdến\b", "đến", s, flags=re.I)
    s = re.sub(r"\bhành\s*chánh\b", "hành chính", s, flags=re.I)

    # Remove bureaucratic prefixes & replace KCB jargon (including glued KCBthứ!)
    s = re.sub(r"\bKCB(?=[a-zà-ỹ])", "Khám bệnh ", s, flags=re.I)
    s = re.sub(r"\bKCB\s*BHYT\b", "Khám bảo hiểm y tế", s, flags=re.I)
    s = re.sub(r"\bKCB\s*ngoại\s*trú\b", "Khám ngoại trú", s, flags=re.I)
    s = re.sub(r"\bKCB\s*nội\s*trú\b", "Nội trú", s, flags=re.I)
    s = re.sub(r"\bKCB\b", "Khám bệnh", s, flags=re.I)
    s = re.sub(r"\bthứ\s+CN\b", "Chủ nhật", s, flags=re.I)
    s = re.sub(r"\bkhám\s*bệnh,?\s*chữa\s*bệnh\b", "khám bệnh", s, flags=re.I)
    s = re.sub(r"\bT[2-7]\d{4}-\d{4}\b;?\s*", "", s, flags=re.I)
    s = re.sub(r"\bCN\d{4}-\d{4}\b;?\s*", "", s, flags=re.I)
    s = re.sub(r"\bthông\s*tư\s*[^.;]*", "", s, flags=re.I)
    s = re.sub(r"\bcông\s*văn\s*[^.;]*", "", s, flags=re.I)
    s = re.sub(r"\bCV\s*\d+[^.;]*", "", s, flags=re.I)
    s = re.sub(r"\bCV\s*số\s*[^.;]*", "", s, flags=re.I)
    s = re.sub(r"\bđiều\s*\d+\s*[^.;]*", "", s, flags=re.I)
    s = re.sub(r"\bkhoản\s*\d+\s*[^.;]*", "", s, flags=re.I)
    s = re.sub(r"\bbộ\s*luật\s*[^.;]*", "", s, flags=re.I)

    # Clean bullet prefixes & duplicated lines
    s = re.sub(r"(?:^|\s)[-+]\s+", " ", s)
    s = re.sub(r"\bThời\s*gian\s*khám\s*(?:bảo\s*hiểm\s*y\s*tế|bệnh)?\s*(?:làm\s*việc\s*)?(?:trong\s*giờ(?:\s*hành\s*chính)?)\s*[:\-]?\s*", "Giờ hành chính: ", s, flags=re.I)
    s = re.sub(r"\bThời\s*gian\s*khám\s*(?:bảo\s*hiểm\s*y\s*tế|bệnh)?\s*ngoài\s*giờ(?:\s*làm\s*việc)?(?:\s*hành\s*chính)?\s*[:\-]?\s*", "Ngoài giờ: ", s, flags=re.I)
    s = re.sub(r"\bGiờ\s*hành\s*chính:\s*\(([^)]+)\)\s*:", r"Giờ hành chính (\1):", s, flags=re.I)
    s = re.sub(r"\bNgoài\s*giờ:\s*\(([^)]+)\)\s*:", r"Ngoài giờ (\1):", s, flags=re.I)

    # Compact times cleanly
    s = _compact_times(s)
    # Fix missing space before 'nội trú' or 'đến' after cleanup
    s = re.sub(r"(\d{1,2}h\d{2})([a-zà-ỹ])", r"\1 \2", s)

    # Deduplicate identical adjacent half-sentences (common in BR-VT notes like STT 257)
    s = re.sub(
        r"(từ\s+thứ\s+Hai\s+đến\s+thứ\s+Bảy:\s*sáng\s+từ\s+\d{1,2}h\d{2}\s+đến\s+\d{1,2}h\d{2},\s*chiều\s+từ\s+\d{1,2}h\d{2}\s+đến\s+\d{1,2}h\d{2})\s+\1",
        r"\1",
        s,
        flags=re.I,
    )

    # Clean up punctuation
    s = re.sub(r"\s*;\s*", "; ", s)
    s = re.sub(r"\s*\.\s*", ". ", s)
    s = re.sub(r"\s*,\s*", ", ", s)
    s = re.sub(r"\(\s*\)", "", s)
    s = re.sub(r"[:;,.\s]+$", "", s)
    s = re.sub(r"^[:;,.\s]+", "", s)
    s = re.sub(r"\s{2,}", " ", s).strip()
    if s:
        s = s[0].upper() + s[1:]
    return s or "Liên hệ cơ sở để biết giờ khám"


def friendly_tier_short(tier_code: str) -> str:
    if tier_code == "chuyen_sau":
        return "Bệnh viện lớn"
    if tier_code == "co_ban":
        return "Bệnh viện đa khoa"
    return "Phòng khám · Trạm Y tế"


def compile_kcb_data(pdf_path: Path = DEFAULT_PDF) -> dict[str, Any]:
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF not found: {pdf_path}")

    doc = fitz.open(str(pdf_path))
    raw_rows: list[list[str]] = []
    for pno in range(len(doc)):
        for tab in doc[pno].find_tables():
            for row in tab.extract():
                if not row or len(row) < 8:
                    continue
                c0 = (row[0] or "").strip()
                if c0.isdigit():
                    raw_rows.append([str(c or "") for c in row[:8]])

    assert len(raw_rows) == 638, f"Expected 638 rows, got {len(raw_rows)}"

    facilities: list[dict[str, Any]] = []
    seen_codes: set[str] = set()
    missing_geo: list[tuple[str, str, str]] = []

    for r in raw_rows:
        stt = int(r[0].strip())
        name = fix_broken_vn(r[1])
        code = re.sub(r"\s+", "", r[2])
        assert re.fullmatch(r"\d{5}", code), f"Invalid 5-digit code at STT {stt}: {code!r}"
        assert code not in seen_codes, f"Duplicate code {code} at STT {stt}"
        seen_codes.add(code)

        tier_raw = fix_broken_vn(r[3])
        type_raw = fix_broken_vn(r[4])
        reg_raw = fix_broken_vn(r[5])
        address = fix_broken_vn(r[6])
        note = fix_broken_vn(r[7])

        if code.startswith("79"):
            region, region_label = "tphcm", "TP. Hồ Chí Minh (cũ)"
        elif code.startswith("74"):
            region, region_label = "binh_duong", "Bình Dương (cũ)"
        else:
            region, region_label = "brvt", "Bà Rịa - Vũng Tàu (cũ)"

        ward, old_district = resolve_ward_and_district(region, name, address)
        if not ward or not old_district:
            missing_geo.append((str(stt), code, address))

        ward_full = resolve_ward_full(ward, name, address) if ward else ""
        display_name = build_display_name(name)
        address_clean = clean_address(address, ward_full)
        schedule_clean = build_schedule_clean(note)

        tier_code, tier_label = normalize_tier(tier_raw)
        tier_short = friendly_tier_short(tier_code)
        type_code, type_label = normalize_type(type_raw)
        type_short = "Tư nhân" if type_code == "ngoai_cong_lap" else "Công lập"
        eligible, lock_reason, age_note = evaluate_registration(reg_raw)
        if eligible:
            note_l = note.lower()
            if "dưới 15 tuổi" in note_l and "không nhận" in note_l:
                age_note = "Từ 15 tuổi trở lên"
            elif "dưới 16" in note_l and "không nhận" in note_l:
                age_note = "Từ 16 tuổi trở lên"
            elif "không nhận kcb trẻ em" in note_l or "không nhận khám trẻ em" in note_l:
                age_note = "Chỉ nhận người lớn"
            elif age_note == "Không nhận dưới 15 tuổi":
                age_note = "Từ 15 tuổi trở lên"
            elif age_note == "Không nhận dưới 16 tuổi":
                age_note = "Từ 16 tuổi trở lên"

        schedule = parse_schedule(note)
        near_hq_ring = compute_near_hq_ring(region, old_district, ward)

        # Keep clean compact search blob folded once (frontend stays instant on mobile)
        search_blob = fold_vn(f"{code} {name} {display_name} {ward_full} {old_district} {address_clean} {tier_label} {tier_short} {type_label} {type_short} {schedule_clean}")

        facilities.append(
            {
                "stt": stt,
                "code": code,
                "name": name,
                "official_name": name,
                "display_name": display_name,
                "region": region,
                "region_label": region_label,
                "old_district": old_district,
                "ward": ward,
                "ward_full": ward_full,
                "address": address_clean,
                "address_clean": address_clean,
                "tier_code": tier_code,
                "tier_label": tier_label,
                "tier_short": tier_short,
                "type_code": type_code,
                "type_label": type_label,
                "type_short": type_short,
                "eligible": eligible,
                "lock_reason": lock_reason,
                "age_note": age_note,
                "registration_raw": reg_raw,
                "note": schedule_clean,
                "note_raw": note,
                "schedule_clean": schedule_clean,
                "schedule": schedule,
                "near_hq_ring": near_hq_ring,
                "search_key": search_blob,
            }
        )

    assert not missing_geo, f"Rows missing ward/old_district ({len(missing_geo)}): {missing_geo[:10]}"

    region_counts = collections.Counter(f["region"] for f in facilities)
    eligible_counts = collections.Counter(f["region"] for f in facilities if f["eligible"])
    locked_counts = collections.Counter(f["region"] for f in facilities if not f["eligible"])

    assert len(facilities) == 638
    assert region_counts["tphcm"] == 380 and region_counts["binh_duong"] == 152 and region_counts["brvt"] == 106
    assert sum(eligible_counts.values()) == 624
    assert sum(locked_counts.values()) == 14

    # Check garbled artifacts + jargon/acronym QA across all 638 rows
    for f in facilities:
        for field in ("name", "display_name", "address_clean", "ward_full", "old_district", "schedule_clean"):
            val = f[field]
            assert val, f"Empty field {field} at {f['code']}"
            assert "giamDinh" not in val, f"giamDinh artifact remained at {f['code']}.{field}: {val}"
            assert not re.search(r"[\u0300-\u036f]\s+[a-zA-Z]", unicodedata.normalize("NFC", val)), (
                f"Broken combining mark space at {f['code']}.{field}: {val}"
            )
            assert not re.search(r"[\u0300-\u036f]", unicodedata.normalize("NFC", val)), (
                f"Uncomposed combining mark remained at {f['code']}.{field}: {val!r}"
            )
        assert f["ward_full"].startswith(("Phường ", "Xã ", "Đặc khu ")), f"Invalid ward_full: {f['code']} {f['ward_full']}"
        assert not re.search(r"\b(TYT|PHCN|PKĐK|TTYK|PKYD|CTy|CTCP)\b", f["display_name"]), f"Acronym in display_name: {f['code']} {f['display_name']}"
        assert not re.search(r"(Thông tư|Công văn|CV\d|CV số|Điều \d|Khoản \d|Bộ luật|T20700|T30700|\bKCB\b|KCBthứ|\bdến\b|\d{1,2}h\d{2}[a-zA-ZÀ-ỹ]|\bh\s*giờ)", f["schedule_clean"], flags=re.I), (
            f"Legal/jargon leak in schedule_clean: {f['code']} {f['schedule_clean']}"
        )
        assert not re.search(r"(Thành phố\.Hồ|TPHCM|TP\.Hồ|TP\.,|,\s*$|\s{2,})", f["address_clean"]), (
            f"Dirty address_clean: {f['code']} {f['address_clean']}"
        )

    districts_by_region: dict[str, list[str]] = {}
    for reg in ("tphcm", "binh_duong", "brvt"):
        dists = sorted({f["old_district"] for f in facilities if f["region"] == reg})
        districts_by_region[reg] = dists

    payload = {
        "meta": {
            "source_notice": "Thông báo số 11384/TB-BHXH ngày 24/12/2026 của BHXH TP.HCM",
            "effective_period": "Quý I/2027",
            "deadline": "Trước ngày 31/12/2026 (chậm nhất Thứ Tư, 30/12/2026)",
            "hq_address": "670 - 672 đường 3 tháng 2, Phường Diên Hồng, TP.HCM",
            "hq_ward": "Diên Hồng",
            "hq_district": "Quận 10 cũ",
            "hr_contact_name": "Lê Hoàng Quỳnh Trâm",
            "hr_contact_dept": "Phòng Hành Chính Nhân Sự",
            "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "totals": {
                "all": len(facilities),
                "eligible": sum(eligible_counts.values()),
                "locked": sum(locked_counts.values()),
                "by_region": {
                    reg: {
                        "all": region_counts[reg],
                        "eligible": eligible_counts[reg],
                        "locked": locked_counts[reg],
                    }
                    for reg in ("tphcm", "binh_duong", "brvt")
                },
            },
            "districts_by_region": districts_by_region,
            "district_adjacency": DISTRICT_ADJACENCY,
        },
        "facilities": facilities,
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with OUT_JSON.open("w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))

    with OUT_JS.open("w", encoding="utf-8") as fh:
        fh.write("/* Auto-generated by scripts/build_kcb_data.py — DO NOT EDIT MANUALLY */\n")
        fh.write("window.KCB_Q1_2027_DATA = ")
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")

    print(f"[OK] Compiled {len(facilities)} facilities -> {OUT_JSON.relative_to(BASE_DIR)} ({OUT_JSON.stat().st_size:,} B)")
    print(f"[OK] Regions: TP.HCM={region_counts['tphcm']} ({eligible_counts['tphcm']} open / {locked_counts['tphcm']} locked), "
          f"BD={region_counts['binh_duong']} ({eligible_counts['binh_duong']} open / {locked_counts['binh_duong']} locked), "
          f"BRVT={region_counts['brvt']} ({eligible_counts['brvt']} open / {locked_counts['brvt']} locked)")
    return payload


if __name__ == "__main__":
    compile_kcb_data()
