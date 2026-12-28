/* Bánh Mì Má Hải — Trợ lý Tra cứu & So sánh Nơi Khám Bảo hiểm y tế Quý I/2027 */

(function () {
  'use strict';

  const DATA = window.KCB_Q1_2027_DATA;
  if (!DATA || !Array.isArray(DATA.facilities)) {
    console.error('Missing KCB_Q1_2027_DATA payload');
    return;
  }

  const META = DATA.meta;
  const ALL_FACILITIES = DATA.facilities;
  const ADJACENCY = META.district_adjacency || {};
  const PAGE_SIZE = 24;

  const state = {
    region: 'tphcm',
    district: '',
    tier: '',
    type: '',
    sat: false,
    sun: false,
    afterHours: false,
    showLocked: false,
    query: '',
    activeScenario: '',
    visibleCount: PAGE_SIZE,
    pinnedCodes: [],
    currentAdvisorCandidates: [],
    currentLockedMatches: [],
    lastSelectedFacility: null,
    advisorVisible: false,
    aiCache: new Map(),
  };

  function foldVn(text) {
    return String(text || '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.remove('is-visible'), 2300);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall back below
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function getMapsUrl(f) {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${f.display_name || f.name}, ${f.address_clean || f.address}`);
  }

  function displayName(f) {
    return f.display_name || f.name;
  }

  function officialName(f) {
    return f.official_name || f.name;
  }

  function fullWard(f) {
    return f.ward_full || f.ward;
  }

  function cleanAddr(f) {
    return f.address_clean || f.address;
  }

  function cleanHours(f) {
    return f.schedule_clean || f.note || 'Liên hệ cơ sở để biết giờ khám';
  }

  const DISTRICT_ALIASES = [
    { dist: 'Quận 1 cũ', region: 'tphcm', terms: ['quan 1', 'q1', 'q.1', 'q 1', 'ben thanh', 'sai gon', 'tan dinh', 'cau ong lanh'] },
    { dist: 'Quận 3 cũ', region: 'tphcm', terms: ['quan 3', 'q3', 'q.3', 'q 3', 'ban co', 'xuan hoa', 'nhieu loc'] },
    { dist: 'Quận 4 cũ', region: 'tphcm', terms: ['quan 4', 'q4', 'q.4', 'q 4', 'xom chieu', 'khanh hoi', 'vinh hoi'] },
    { dist: 'Quận 5 cũ', region: 'tphcm', terms: ['quan 5', 'q5', 'q.5', 'q 5', 'cho quan', 'an dong', 'cho lon'] },
    { dist: 'Quận 6 cũ', region: 'tphcm', terms: ['quan 6', 'q6', 'q.6', 'q 6', 'binh tay', 'binh tien', 'binh phu', 'phu lam'] },
    { dist: 'Quận 7 cũ', region: 'tphcm', terms: ['quan 7', 'q7', 'q.7', 'q 7', 'tan thuan', 'phu thuan', 'tan my', 'tan hung'] },
    { dist: 'Quận 8 cũ', region: 'tphcm', terms: ['quan 8', 'q8', 'q.8', 'q 8', 'chanh hung', 'phu dinh', 'binh dong'] },
    { dist: 'Quận 10 cũ', region: 'tphcm', terms: ['quan 10', 'q10', 'q.10', 'q 10', 'dien hong', 'hoa hung', 'vuon lai', '3/2', '3 thang 2', '670', 'to hien thanh', 'ly thuong kiet'] },
    { dist: 'Quận 11 cũ', region: 'tphcm', terms: ['quan 11', 'q11', 'q.11', 'q 11', 'minh phung', 'binh thoi', 'hoa binh', 'phu tho'] },
    { dist: 'Quận 12 cũ', region: 'tphcm', terms: ['quan 12', 'q12', 'q.12', 'q 12', 'dong hung thuan', 'trung my tay', 'tan thoi hiep', 'thoi an', 'an phu dong'] },
    { dist: 'Quận Bình Thạnh cũ', region: 'tphcm', terms: ['binh thanh', 'gia dinh', 'binh loi trung', 'thanh my tay', 'binh quoi'] },
    { dist: 'Quận Gò Vấp cũ', region: 'tphcm', terms: ['go vap', 'hanh thong', 'an nhon', 'an hoi dong', 'thong tay hoi', 'an hoi tay'] },
    { dist: 'Quận Phú Nhuận cũ', region: 'tphcm', terms: ['phu nhuan', 'duc nhuan', 'cau kieu'] },
    { dist: 'Quận Tân Bình cũ', region: 'tphcm', terms: ['tan binh', 'tan son hoa', 'tan son nhat', 'tan hoa', 'bay hien', 'tan son'] },
    { dist: 'Quận Tân Phú cũ', region: 'tphcm', terms: ['tan phu', 'tay thanh', 'tan son nhi', 'phu tho hoa', 'phu thanh'] },
    { dist: 'Quận Bình Tân cũ', region: 'tphcm', terms: ['binh tan', 'an lac', 'tan tao', 'binh tri dong', 'binh hung hoa'] },
    { dist: 'TP. Thủ Đức cũ', region: 'tphcm', terms: ['thu duc', 'hiep binh', 'linh xuan', 'tang nhon phu', 'long binh', 'long phuoc', 'long truong', 'cat lai', 'binh trung', 'phuoc long', 'an khanh', 'tam binh', 'binh tho'] },
    { dist: 'Huyện Bình Chánh cũ', region: 'tphcm', terms: ['binh chanh', 'vinh loc', 'tan vinh loc', 'binh loi', 'tan nhut', 'hung long', 'binh hung'] },
    { dist: 'Huyện Hóc Môn cũ', region: 'tphcm', terms: ['hoc mon', 'ba diem', 'xuan thoi son', 'dong thanh'] },
    { dist: 'Huyện Củ Chi cũ', region: 'tphcm', terms: ['cu chi', 'tan an hoi', 'thai my', 'an nhon tay', 'nhuan duc', 'phu hoa dong', 'binh my'] },
    { dist: 'Huyện Nhà Bè cũ', region: 'tphcm', terms: ['nha be', 'hiep phuoc'] },
    { dist: 'Huyện Cần Giờ cũ', region: 'tphcm', terms: ['can gio', 'binh khanh', 'an thoi dong', 'thanh an'] },
    { dist: 'TP. Thủ Dầu Một cũ', region: 'binh_duong', terms: ['thu dau mot', 'phu loi', 'chanh hiep', 'phu an', 'binh duong'] },
    { dist: 'TP. Thuận An cũ', region: 'binh_duong', terms: ['thuan an', 'lai thieu', 'thuan giao', 'an phu', 'binh hoa'] },
    { dist: 'TP. Dĩ An cũ', region: 'binh_duong', terms: ['di an', 'dong hoa', 'tan dong hiep'] },
    { dist: 'TP. Tân Uyên cũ', region: 'binh_duong', terms: ['tan uyen', 'tan hiep', 'tan khanh', 'vinh tan', 'binh co'] },
    { dist: 'TP. Bến Cát cũ', region: 'binh_duong', terms: ['ben cat', 'long nguyen', 'chanh phu hoa', 'thoi hoa', 'hoa loi', 'tay nam'] },
    { dist: 'Huyện Bắc Tân Uyên cũ', region: 'binh_duong', terms: ['bac tan uyen', 'thuong tan'] },
    { dist: 'Huyện Bàu Bàng cũ', region: 'binh_duong', terms: ['bau bang', 'tru van tho'] },
    { dist: 'Huyện Dầu Tiếng cũ', region: 'binh_duong', terms: ['dau tieng', 'long hoa', 'minh thanh', 'thanh an'] },
    { dist: 'Huyện Phú Giáo cũ', region: 'binh_duong', terms: ['phu giao', 'an long', 'phuoc hoa', 'phuoc thanh'] },
    { dist: 'TP. Vũng Tàu cũ', region: 'brvt', terms: ['vung tau', 'tam thang', 'rach dua', 'phuoc thang', 'long son'] },
    { dist: 'TP. Bà Rịa cũ', region: 'brvt', terms: ['ba ria', 'long huong', 'tam long'] },
    { dist: 'TP. Phú Mỹ cũ', region: 'brvt', terms: ['phu my', 'tan thanh', 'tan phuoc', 'tan hai', 'chau pha'] },
    { dist: 'Huyện Long Đất cũ', region: 'brvt', terms: ['long dat', 'long dien', 'long hai', 'phuoc hai', 'dat do'] },
    { dist: 'Huyện Châu Đức cũ', region: 'brvt', terms: ['chau duc', 'ngai giao', 'kim long', 'binh gia', 'nghia thanh', 'xuan son'] },
    { dist: 'Huyện Xuyên Mộc cũ', region: 'brvt', terms: ['xuyen moc', 'ho tram', 'binh chau', 'bau lam', 'hoa hiep', 'hoa hoi'] },
    { dist: 'Đặc khu Côn Đảo', region: 'brvt', terms: ['con dao'] },
  ];

  function parseQueryIntent(rawQuery) {
    const q = foldVn(rawQuery);
    const intent = {
      raw: rawQuery.trim(),
      folded: q,
      nearHq: false,
      region: null,
      district: null,
      sat: false,
      sun: false,
      afterHours: false,
      is247: false,
      tier: null,
      type: null,
      isHospitalOnly: false,
      isClinicOnly: false,
      tags: [],
      codeMatch: null,
    };
    if (!q) return intent;

    const codeM = q.match(/\b(\d{5})\b/);
    if (codeM) intent.codeMatch = codeM[1];

    if (/\b(vp|van phong|cong ty|tru so|3\/2|3 thang 2|670|672|dien hong|ma hai)\b/.test(q)) {
      intent.nearHq = true;
      intent.region = 'tphcm';
      intent.district = 'Quận 10 cũ';
      intent.tags.push('Gần Văn phòng (Đường 3/2)');
    }

    if (/\b(binh duong|thu dau mot|thuan an|di an|ben cat|tan uyen|bau bang|dau tieng|phu giao)\b/.test(q)) {
      intent.region = 'binh_duong';
    } else if (/\b(vung tau|ba ria|brvt|br-vt|phu my|long hai|ho tram|xuyen moc|chau duc|con dao|dat do|long dien)\b/.test(q)) {
      intent.region = 'brvt';
    }

    const wordsCheck = (term) => {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(q);
    };

    for (const item of DISTRICT_ALIASES) {
      for (const term of item.terms) {
        if (term === 'binh duong') continue;
        if (wordsCheck(term)) {
          if (intent.district && intent.district === 'Quận 10 cũ' && ['3/2', '3 thang 2', '670', 'dien hong'].includes(term)) break;
          if (!intent.region || intent.region === item.region) {
            intent.district = item.dist;
            intent.region = item.region;
            if (!intent.tags.includes(item.dist)) intent.tags.push(item.dist);
            break;
          }
        }
      }
      if (intent.district && !intent.nearHq) break;
    }

    if (/\b(thu 7|thu bay|t7|cuoi tuan)\b/.test(q)) {
      intent.sat = true;
      intent.tags.push('Khám Thứ 7');
    }
    if (/\b(chu nhat|cn|cuoi tuan)\b/.test(q)) {
      intent.sun = true;
      intent.tags.push('Khám Chủ nhật');
    }
    if (/\b(ngoai gio|buoi toi|chieu muon|sau gio|toi|18h|19h|20h|21h|tan ca)\b/.test(q)) {
      intent.afterHours = true;
      intent.tags.push('Khám ngoài giờ');
    }
    if (/\b(24\/7|24\/24|cap cuu|ca ngay)\b/.test(q)) {
      intent.is247 = true;
      intent.afterHours = true;
      intent.tags.push('Cấp cứu 24/7');
    }

    if (/\b(chuyen sau|tuyen cao|tuyen cuoi|lon nhat|hang dau|bv lon|benh vien lon)\b/.test(q)) {
      intent.tier = 'chuyen_sau';
      intent.isHospitalOnly = true;
      intent.tags.push('Bệnh viện lớn');
    } else if (/\b(co ban|da khoa)\b/.test(q) && !q.includes('phong kham da khoa')) {
      intent.tier = 'co_ban';
      intent.tags.push('Bệnh viện đa khoa');
    }

    if (/\b(tu nhan|ngoai cong lap|it cho|nhanh|dich vu|quoc te|tam anh|hoan my)\b/.test(q)) {
      intent.type = 'ngoai_cong_lap';
      intent.tags.push('Cơ sở tư nhân');
    } else if (/\b(cong lap|nha nuoc)\b/.test(q)) {
      intent.type = 'cong_lap';
      intent.tags.push('Cơ sở công lập');
    }

    if (/\b(benh vien|bv)\b/.test(q)) {
      intent.isHospitalOnly = true;
    }
    if (/\b(phong kham|pkdk|tram y te)\b/.test(q)) {
      intent.isClinicOnly = true;
    }

    return intent;
  }

  const STOP_TOKENS = new Set([
    'benh', 'vien', 'bv', 'phong', 'kham', 'da', 'khoa', 'pkdk', 'gan', 'vp', 'van', 'phong',
    'cong', 'ty', 'muon', 'tim', 'cho', 'toi', 'minh', 'em', 'kham', 'thu', 'bay', 'chu', 'nhat',
    'ngoai', 'gio', 'tuan', 'cuoi', 'it', 'nhanh', 'lon', 'tot', 'nhat', 'co', 'so', 'o', 'tai',
    'khu', 'vuc', 'quan', 'huyen', 'phuong', 'xa', 'cu', 'tp', 'tphcm', 'hcm', 'tu', 'nhan',
    'lap', 'cap', 'chuyen', 'sau', 'ban', 'dau', 'duong', 'thang', 'va', 'hoac', 'den', 'ngay',
    '24', '7', '24/7', '24/24', 'binh', 'duong', 'ba', 'ria', 'vung', 'tau', 'tuyen', 'cao', 'ho', 'chi',
  ]);

  function getDistinctiveTokens(foldedQuery) {
    return foldedQuery
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOP_TOKENS.has(t));
  }

  function findLockedMatches(intent) {
    const q = intent.folded;
    if (!q) return [];
    const tokens = getDistinctiveTokens(q);
    const aliasChecks = [
      { code: '79024', test: /\b115\b|nhan dan 115/ },
      { code: '79048', test: /cho ray/ },
      { code: '79431', test: /dai hoc y duoc|dh y duoc|y duoc tphcm|bv yd/ },
      { code: '79054', test: /benh vien.*tan phu|bv.*tan phu/ },
      { code: '79036', test: /khu vuc thu duc|dkkv thu duc/ },
      { code: '79019', test: /nguyen thi thap/ },
      { code: '79532', test: /nhi dong thanh pho|nhi dong tp/ },
      { code: '79425', test: /pouyuen/ },
      { code: '79047', test: /kieu tien/ },
      { code: '79541', test: /tam an\b/ },
      { code: '74147', test: /my phuoc/ },
      { code: '74193', test: /medic binh duong/ },
      { code: '74197', test: /becamex/ },
      { code: '74211', test: /bach dang/ },
    ];

    const matchedCodes = new Set();
    const lockedList = ALL_FACILITIES.filter((f) => !f.eligible);

    if (intent.codeMatch) {
      lockedList.forEach((f) => {
        if (f.code === intent.codeMatch) matchedCodes.add(f.code);
      });
    }

    aliasChecks.forEach((ac) => {
      if (ac.test.test(q)) matchedCodes.add(ac.code);
    });

    if (matchedCodes.size === 0 && tokens.length > 0 && q.length >= 4) {
      lockedList.forEach((f) => {
        const nameFold = foldVn(displayName(f) + ' ' + officialName(f));
        if (f.code === '79054' && !q.includes('benh vien') && !q.includes('bv')) return;
        const hits = tokens.filter((t) => nameFold.includes(t));
        if (hits.length >= 2 || (hits.length === 1 && hits[0].length >= 4 && tokens.length === 1)) {
          matchedCodes.add(f.code);
        }
      });
    }

    return lockedList.filter((f) => matchedCodes.has(f.code));
  }

  function scoreFacility(f, intent, lockedAnchor) {
    let score = 0;
    if (intent.codeMatch && f.code === intent.codeMatch) score += 1000;

    if (lockedAnchor) {
      if (f.region === lockedAnchor.region) score += 30;
      if (f.old_district === lockedAnchor.old_district) score += 70;
      else if ((ADJACENCY[lockedAnchor.old_district] || []).includes(f.old_district)) score += 45;
      if (f.tier_code === 'chuyen_sau') score += 50;
      else if (f.tier_code === 'co_ban') score += 28;
      if (f.type_code === 'cong_lap' && lockedAnchor.type_code === 'cong_lap') score += 10;
    }

    if (intent.folded) {
      const nameFold = foldVn(displayName(f) + ' ' + officialName(f));
      const addrFold = foldVn(cleanAddr(f));
      const tokens = getDistinctiveTokens(intent.folded);
      if (nameFold.includes(intent.folded)) score += 220;
      for (const t of tokens) {
        if (nameFold.includes(t)) score += 32;
        else if (addrFold.includes(t)) score += 18;
        else if (f.search_key.includes(t)) score += 8;
      }
    }

    if (intent.nearHq) {
      if (f.ward === 'Diên Hồng') score += 90;
      else if (f.near_hq_ring === 0) score += 75;
      else if (f.near_hq_ring === 1) score += 45;
      else if (f.near_hq_ring === 2) score += 12;
      else score -= 30;
    } else if (intent.district) {
      if (f.old_district === intent.district) score += 80;
      else if ((ADJACENCY[intent.district] || []).includes(f.old_district)) score += 32;
      else score -= 20;
    }

    if (intent.sat) score += f.schedule.sat ? 40 : -18;
    if (intent.sun) score += f.schedule.sun ? 40 : -18;
    if (intent.afterHours) score += f.schedule.after_hours ? 35 : -12;
    if (intent.is247) score += f.schedule.is_247 ? 45 : -15;

    if (intent.tier) {
      if (f.tier_code === intent.tier) score += 65;
      else if (intent.tier === 'chuyen_sau' && f.tier_code === 'co_ban') score += 18;
    } else {
      if (f.tier_code === 'chuyen_sau') score += 22;
      else if (f.tier_code === 'co_ban') score += 14;
      else if (/phong kham da khoa/i.test(foldVn(displayName(f)))) score += 6;
    }

    if (intent.type) {
      score += f.type_code === intent.type ? 45 : -12;
    }

    if (intent.isHospitalOnly && /benh vien/i.test(foldVn(displayName(f)))) score += 22;
    if (intent.isClinicOnly && /phong kham/i.test(foldVn(displayName(f)))) score += 20;

    if (f.schedule.sat && f.schedule.sun) score += 6;
    if (f.schedule.after_hours) score += 4;
    if (f.ward === 'Diên Hồng' && !intent.district && !intent.region) score += 5;

    return score;
  }

  function pickTopThreeDiverse(scoredList, intent, lockedAnchor) {
    if (scoredList.length <= 3) return scoredList.map((item, idx) => annotatePick(item.f, idx, intent, lockedAnchor));

    const chosen = [];
    const used = new Set();
    const pushPick = (f, label) => {
      if (!f || used.has(f.code)) return false;
      used.add(f.code);
      chosen.push({ f, label });
      return true;
    };

    pushPick(
      scoredList[0].f,
      lockedAnchor
        ? 'Thay thế gần nhất'
        : intent.nearHq
          ? 'Gần Văn phòng nhất'
          : 'Phù hợp nhất'
    );

    const topPool = scoredList.slice(0, 18).map((x) => x.f);
    const bestTier = topPool.find((f) => !used.has(f.code) && f.tier_code === 'chuyen_sau')
      || topPool.find((f) => !used.has(f.code) && f.tier_code === 'co_ban');
    if (bestTier) pushPick(bestTier, bestTier.tier_code === 'chuyen_sau' ? 'Bệnh viện tuyến cao' : 'Bệnh viện đa khoa');

    const bestSchedule = scoredList.slice(0, 25).map((x) => x.f).find(
      (f) => !used.has(f.code) && ((f.schedule.sat && f.schedule.sun) || f.schedule.after_hours)
    );
    if (bestSchedule) pushPick(bestSchedule, bestSchedule.schedule.sun ? 'Tiện khám cuối tuần' : 'Tiện khám ngoài giờ');

    for (const item of scoredList) {
      if (chosen.length >= 3) break;
      pushPick(item.f, 'Gợi ý thay thế');
    }

    return chosen;
  }

  function annotatePick(f, idx, intent, lockedAnchor) {
    if (lockedAnchor && idx === 0) return { f, label: 'Thay thế gần nhất' };
    if (f.tier_code === 'chuyen_sau') return { f, label: 'Bệnh viện tuyến cao' };
    if (f.schedule.sat && f.schedule.sun) return { f, label: 'Khám cuối tuần' };
    return { f, label: 'Gợi ý phù hợp' };
  }

  function renderTierPill(f) {
    const label = f.tier_short || f.tier_label;
    if (f.tier_code === 'chuyen_sau') {
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/70">${escapeHtml(label)}</span>`;
    }
    if (f.tier_code === 'co_ban') {
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/70">${escapeHtml(label)}</span>`;
    }
    return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">${escapeHtml(label)}</span>`;
  }

  function renderScheduleSummaryPills(f, maxCount = 2) {
    const pills = [];
    if (f.schedule.sat && f.schedule.sun) {
      pills.push('<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/70">Khám cuối tuần</span>');
    } else if (f.schedule.sat) {
      pills.push('<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/70">Khám Thứ 7</span>');
    } else if (f.schedule.sun) {
      pills.push('<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/70">Khám Chủ nhật</span>');
    }

    if (f.schedule.is_247 && pills.length < maxCount) {
      pills.push('<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">Cấp cứu 24/7</span>');
    } else if (f.schedule.after_hours && pills.length < maxCount) {
      pills.push('<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200/70">Ngoài giờ</span>');
    }

    if (pills.length === 0) {
      pills.push('<span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-slate-500 border border-slate-200/70">Giờ hành chính</span>');
    }
    return pills.slice(0, maxCount).join('');
  }

  function populateDistrictDropdown() {
    const sel = document.getElementById('filter-district');
    if (!sel) return;
    const dists = (META.districts_by_region && META.districts_by_region[state.region]) || [];
    const current = state.district;
    sel.innerHTML = '<option value="">Tất cả quận/huyện cũ</option>' +
      dists.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
    if (dists.includes(current)) {
      sel.value = current;
    } else {
      sel.value = '';
      state.district = '';
    }
  }

  function updateRegionTabCounts() {
    const byReg = META.totals.by_region;
    ['tphcm', 'binh_duong', 'brvt'].forEach((reg) => {
      const span = document.getElementById('tab-count-' + reg);
      if (span && byReg[reg]) {
        const count = state.showLocked ? byReg[reg].all : byReg[reg].eligible;
        span.textContent = `(${count})`;
      }
      const btn = document.querySelector(`.region-tab[data-region="${reg}"]`);
      if (btn) btn.classList.toggle('is-active', state.region === reg);
    });
  }

  function updateQuickChipsUI() {
    document.querySelectorAll('#scenario-chips .scenario-chip').forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.scenario === state.activeScenario);
    });
  }

  function updateScheduleTogglesUI() {
    document.getElementById('toggle-sat')?.classList.toggle('is-active', state.sat);
    document.getElementById('toggle-sun')?.classList.toggle('is-active', state.sun);
    document.getElementById('toggle-after')?.classList.toggle('is-active', state.afterHours);
  }

  function getFilteredList() {
    const intent = parseQueryIntent(state.query);
    const q = intent.folded;
    const tokens = getDistinctiveTokens(q);
    const hasHardFilter = Boolean(state.district || state.tier || state.type || state.sat || state.sun || state.afterHours);

    let list = ALL_FACILITIES.filter((f) => {
      if (f.region !== state.region) return false;
      if (!state.showLocked && !f.eligible) return false;
      if (state.district && f.old_district !== state.district) return false;
      if (state.tier && f.tier_code !== state.tier) return false;
      if (state.type && f.type_code !== state.type) return false;
      if (state.sat && !f.schedule.sat) return false;
      if (state.sun && !f.schedule.sun) return false;
      if (state.afterHours && !f.schedule.after_hours) return false;
      return true;
    });

    if (q) {
      if (intent.codeMatch) {
        const exact = ALL_FACILITIES.filter((f) => f.code === intent.codeMatch);
        if (exact.length > 0) return exact;
      }

      const scored = list.map((f) => ({ f, s: scoreFacility(f, intent, null) }));
      if (tokens.length > 0 && !intent.nearHq) {
        const directMatches = scored.filter(({ f }) => {
          const blob = `${foldVn(displayName(f))} ${foldVn(officialName(f))} ${foldVn(cleanAddr(f))} ${f.code}`;
          return tokens.every((t) => blob.includes(t));
        });
        if (directMatches.length > 0) {
          directMatches.sort((a, b) => b.s - a.s || a.f.stt - b.f.stt);
          return directMatches.map((x) => x.f);
        }
      }
      scored.sort((a, b) => b.s - a.s || a.f.stt - b.f.stt);
      return scored.map((x) => x.f);
    }

    list.sort((a, b) => {
      const tierRank = { chuyen_sau: 0, co_ban: 1, ban_dau: 2 };
      const diffTier = (tierRank[a.tier_code] ?? 3) - (tierRank[b.tier_code] ?? 3);
      if (diffTier !== 0) return diffTier;
      if (state.region === 'tphcm' && !hasHardFilter) {
        const ra = a.near_hq_ring ?? 9;
        const rb = b.near_hq_ring ?? 9;
        if (ra !== rb) return ra - rb;
      }
      return a.stt - b.stt;
    });

    return list;
  }

  function renderResults() {
    const grid = document.getElementById('results-grid');
    const empty = document.getElementById('empty-state');
    const countEl = document.getElementById('results-count');
    const loadWrap = document.getElementById('load-more-wrap');
    const loadBtn = document.getElementById('load-more-btn');
    const resetBtn = document.getElementById('reset-filters-btn');

    const list = getFilteredList();
    const total = list.length;
    const showing = Math.min(total, state.visibleCount);

    const anyFilter = Boolean(state.district || state.tier || state.type || state.sat || state.sun || state.afterHours || state.showLocked);
    if (resetBtn) resetBtn.classList.toggle('hidden', !anyFilter);

    if (countEl) {
      countEl.textContent = total === 0
        ? '0 cơ sở phù hợp'
        : `Hiển thị ${showing}/${total} cơ sở`;
    }

    if (total === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      loadWrap.classList.add('hidden');
      return;
    }

    empty.classList.add('hidden');
    const slice = list.slice(0, showing);
    grid.innerHTML = slice.map(renderFacilityCard).join('');

    if (showing < total) {
      loadWrap.classList.remove('hidden');
      loadBtn.textContent = `Xem thêm (${total - showing} cơ sở còn lại)`;
    } else {
      loadWrap.classList.add('hidden');
    }
  }

  function renderFacilityCard(f) {
    const pinned = state.pinnedCodes.includes(f.code);
    const locked = !f.eligible;
    const cardCls = `facility-card p-4 sm:p-5 flex flex-col justify-between gap-3.5 ${pinned ? 'is-pinned' : ''} ${locked ? 'is-locked' : ''}`;

    const lockedPill = locked
      ? '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-error border border-red-200/80 shrink-0"><span class="material-symbols-outlined text-[13px]">block</span>Không nhận đổi</span>'
      : '';

    const hqBadge = (!locked && f.near_hq_ring === 0)
      ? '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-primary-dark border border-orange-200/70">Gần Văn phòng</span>'
      : '';

    const lockReasonHtml = locked
      ? `<div class="rounded-xl bg-red-50/80 border border-red-200/70 px-3 py-2 text-xs text-red-800 leading-snug"><strong>Lý do tạm ngưng nhận đổi:</strong> ${escapeHtml(f.lock_reason)}</div>`
      : '';

    const hours = cleanHours(f);
    const ageLine = f.age_note ? `<div class="mt-1 text-[11.5px] text-slate-500"><strong>Lưu ý:</strong> ${escapeHtml(f.age_note)}</div>` : '';
    const noteId = `note-${f.code}`;
    const hasLongNote = hours.length > 135;

    return `
      <article class="${cardCls}" data-code="${escapeHtml(f.code)}">
        <div class="space-y-2.5">
          <div class="min-w-0">
            <h3 class="font-quicksand font-bold text-[15.5px] sm:text-[16.5px] text-slate-900 leading-snug">${escapeHtml(displayName(f))}</h3>
            <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
              <button type="button" onclick="copyCodeOnly('${escapeHtml(f.code)}')" title="Bấm để copy mã 5 số" class="code-badge inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer">
                <span>Mã bệnh viện: ${escapeHtml(f.code)}</span>
                <span class="material-symbols-outlined text-[13px] text-slate-500">content_copy</span>
              </button>
              ${lockedPill}
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5">
            ${renderTierPill(f)}
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">${escapeHtml(f.type_short || f.type_label)}</span>
            ${renderScheduleSummaryPills(f, hqBadge ? 1 : 2)}
            ${hqBadge}
          </div>

          ${lockReasonHtml}

          <div class="flex items-start justify-between gap-2 text-xs sm:text-[13px] text-slate-600 leading-relaxed pt-0.5">
            <div class="min-w-0">
              <span class="font-semibold text-slate-800">${escapeHtml(f.old_district)}</span>
              <span class="text-slate-400"> · </span>
              <span>${escapeHtml(fullWard(f))}</span>
              <div class="text-slate-500 mt-0.5">${escapeHtml(cleanAddr(f))}</div>
            </div>
            <a href="${getMapsUrl(f)}" target="_blank" rel="noopener" title="Xem vị trí trên Google Maps" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-600 text-[11px] font-semibold shrink-0 transition">
              <span class="material-symbols-outlined text-[14px]">map</span>
              <span class="hidden sm:inline">Bản đồ</span>
            </a>
          </div>

          <div class="text-xs text-slate-600 bg-slate-50/80 rounded-xl px-3 py-2 border border-slate-100">
            <div id="${noteId}" class="${hasLongNote ? 'line-clamp-2' : ''} leading-relaxed">${escapeHtml(hours)}</div>
            ${ageLine}
            ${hasLongNote ? `<button type="button" onclick="toggleFullNote('${noteId}', this)" class="mt-1 text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer">Xem đầy đủ giờ khám</button>` : ''}
          </div>
        </div>

        <div class="flex items-center gap-2 pt-2 border-t border-slate-100">
          <button type="button" onclick="togglePinCompare('${escapeHtml(f.code)}')" class="px-3.5 py-2 rounded-xl border text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${pinned ? 'bg-sky-50 border-sky-300 text-sky-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
            <span class="material-symbols-outlined text-[16px]">${pinned ? 'check' : 'add'}</span>
            <span>${pinned ? 'Đã ghim' : 'So sánh'}</span>
          </button>
          ${locked
            ? `<button type="button" onclick="suggestAlternativesFor('${escapeHtml(f.code)}')" class="flex-1 py-2 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-error font-quicksand font-bold text-xs sm:text-[13px] inline-flex items-center justify-center gap-1 transition cursor-pointer">
                 <span>Tìm nơi thay thế gần nhất</span>
               </button>`
            : `<button type="button" onclick="openSelectModal('${escapeHtml(f.code)}')" class="flex-1 py-2 px-4 rounded-xl bg-primary hover:bg-primary-dark text-white font-quicksand font-bold text-xs sm:text-[13px] inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap">
                 <span class="material-symbols-outlined text-[16px]">check_circle</span>
                 <span>Chọn nơi này</span>
               </button>`}
        </div>
      </article>
    `;
  }

  function renderAdvisorPanel(customRawQuery) {
    const panel = document.getElementById('advisor-panel');
    const lockedBox = document.getElementById('locked-alert-box');
    const criteriaRow = document.getElementById('detected-criteria-row');
    const picksGrid = document.getElementById('top-picks-grid');
    const aiWrap = document.getElementById('ai-response-wrap');

    const queryText = (customRawQuery !== undefined ? customRawQuery : state.query).trim();
    if (!queryText && !state.activeScenario) {
      panel.classList.add('hidden');
      state.advisorVisible = false;
      return;
    }

    const intent = parseQueryIntent(queryText);
    const lockedMatches = findLockedMatches(intent);
    state.currentLockedMatches = lockedMatches;
    const lockedAnchor = lockedMatches[0] || null;

    const targetRegion = (lockedAnchor && lockedAnchor.region) || intent.region || state.region;
    if (targetRegion !== state.region) {
      state.region = targetRegion;
      populateDistrictDropdown();
      updateRegionTabCounts();
    }

    const eligiblePool = ALL_FACILITIES.filter((f) => f.eligible && f.region === targetRegion);
    const scored = eligiblePool
      .map((f) => ({ f, s: scoreFacility(f, intent, lockedAnchor) }))
      .sort((a, b) => b.s - a.s || a.f.stt - b.f.stt);

    state.currentAdvisorCandidates = scored.slice(0, 12).map((x) => x.f);

    if (lockedMatches.length > 0) {
      const lm = lockedMatches[0];
      const extraCount = lockedMatches.length > 1 ? ` (và ${lockedMatches.length - 1} cơ sở liên quan khác)` : '';
      lockedBox.classList.remove('hidden');
      lockedBox.innerHTML = `
        <div class="flex items-start gap-3">
          <div class="w-9 h-9 rounded-xl bg-error/10 text-error flex items-center justify-center shrink-0 mt-0.5">
            <span class="material-symbols-outlined text-[21px]">warning</span>
          </div>
          <div class="min-w-0">
            <div class="font-quicksand font-bold text-sm sm:text-base text-red-900">
              ${escapeHtml(displayName(lm))} (Mã bệnh viện: ${escapeHtml(lm.code)}) chưa nhận đổi mới Quý I/2027${extraCount}
            </div>
            <p class="text-xs sm:text-[13px] text-red-800/90 mt-1 leading-relaxed">
              <strong>Lý do:</strong> ${escapeHtml(lm.lock_reason)}. Bên dưới là 3 cơ sở <strong>nhận đăng ký đổi mới &amp; gần nhất</strong> ở ${escapeHtml(lm.old_district)} hoặc khu vực kế cận.
            </p>
          </div>
        </div>
      `;
    } else {
      lockedBox.classList.add('hidden');
      lockedBox.innerHTML = '';
    }

    const tags = [...intent.tags];
    if (lockedAnchor && !tags.includes(lockedAnchor.old_district)) tags.unshift(`Thay thế gần ${lockedAnchor.old_district}`);
    if (tags.length === 0) {
      tags.push(
        targetRegion === 'tphcm' ? 'TP. Hồ Chí Minh (cũ)'
          : targetRegion === 'binh_duong' ? 'Bình Dương (cũ)'
            : 'Bà Rịa - Vũng Tàu (cũ)'
      );
    }

    criteriaRow.innerHTML = tags.map((t) =>
      `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-orange-200/80 text-primary-dark">${escapeHtml(t)}</span>`
    ).join('');

    const topPicks = pickTopThreeDiverse(scored, intent, lockedAnchor);
    picksGrid.innerHTML = topPicks.map(({ f, label }) => {
      const pinned = state.pinnedCodes.includes(f.code);
      return `
        <div class="pick-card p-4 flex flex-col justify-between gap-3">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-primary-dark">${escapeHtml(label)}</span>
              <span class="code-badge text-[11px] font-bold text-slate-500">${escapeHtml(f.code)}</span>
            </div>
            <h3 class="font-quicksand font-bold text-[15px] text-slate-900 leading-snug">${escapeHtml(displayName(f))}</h3>
            <div class="flex flex-wrap gap-1.5">
              ${renderTierPill(f)}
              ${renderScheduleSummaryPills(f, 1)}
            </div>
            <p class="text-xs text-slate-600 leading-relaxed">
              <strong>${escapeHtml(f.old_district)}</strong> · ${escapeHtml(fullWard(f))}
            </p>
          </div>
          <div class="flex items-center gap-2 pt-2 border-t border-slate-100">
            <button type="button" onclick="togglePinCompare('${escapeHtml(f.code)}')" class="px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer whitespace-nowrap ${pinned ? 'bg-sky-50 border-sky-300 text-sky-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
              ${pinned ? '✓ Đã ghim' : '+ So sánh'}
            </button>
            <button type="button" onclick="openSelectModal('${escapeHtml(f.code)}')" class="flex-1 py-1.5 px-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-quicksand font-bold text-xs transition cursor-pointer whitespace-nowrap">
              Chọn &amp; Copy
            </button>
          </div>
        </div>
      `;
    }).join('');

    aiWrap.classList.add('hidden');
    aiWrap.innerHTML = '';
    panel.classList.remove('hidden');
    state.advisorVisible = true;
  }

  function buildExternalAiPrompt() {
    const q = state.query.trim() || 'Chọn nơi khám Bảo hiểm y tế phù hợp';
    const lockedLines = state.currentLockedMatches.map(
      (f) => `- [Không nhận đổi] ${officialName(f)} (Mã bệnh viện: ${f.code}): ${f.lock_reason}`
    );
    const candLines = state.currentAdvisorCandidates.slice(0, 10).map(
      (f, i) => `${i + 1}. ${officialName(f)} | Mã bệnh viện: ${f.code} | ${f.tier_short || f.tier_label} | ${f.type_short || f.type_label} | ${f.old_district}, ${fullWard(f)} | Giờ khám: ${cleanHours(f)} | Địa chỉ: ${cleanAddr(f)}`
    );

    return [
      `Mình là nhân sự Nhà Má Hải (văn phòng tại 670 - 672 đường 3 tháng 2, Phường Diên Hồng, TP. Hồ Chí Minh). Nhu cầu đổi nơi khám Bảo hiểm y tế Quý I/2027: "${q}".`,
      lockedLines.length ? `\nCác bệnh viện tạm ngưng nhận đổi mới:\n${lockedLines.join('\n')}` : '',
      `\nDanh sách Top ${candLines.length} nơi hợp lệ gần nhất:\n${candLines.join('\n')}`,
      '\nHãy so sánh ngắn gọn ưu, nhược điểm và gợi ý 3 lựa chọn tốt nhất (chỉ chọn trong danh sách trên và giữ nguyên mã bệnh viện 5 số).',
    ].filter(Boolean).join('\n');
  }

  window.requestDeepAIAdvice = async function () {
    const wrap = document.getElementById('ai-response-wrap');
    const btn = document.getElementById('ai-deep-btn');
    if (!wrap || !state.currentAdvisorCandidates.length) return;

    const queryText = state.query.trim() || 'Gợi ý nơi khám phù hợp nhất';
    const cacheKey = queryText + '|' + state.currentAdvisorCandidates.slice(0, 5).map((c) => c.code).join(',');

    if (state.aiCache.has(cacheKey)) {
      renderAiResult(wrap, state.aiCache.get(cacheKey));
      return;
    }

    wrap.classList.remove('hidden');
    wrap.innerHTML = '<div class="flex items-center gap-2.5 text-sm text-sky-800"><div class="spinner-sm"></div><span>Đang so sánh chi tiết các nơi phù hợp nhất...</span></div>';
    if (btn) btn.disabled = true;

    try {
      const res = await fetch('/api/kcb-advise/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryText,
          candidates: state.currentAdvisorCandidates.slice(0, 12).map((f) => ({
            code: f.code,
            name: officialName(f),
            old_district: f.old_district,
            ward: fullWard(f),
            address: cleanAddr(f),
            tier_label: f.tier_short || f.tier_label,
            type_label: f.type_short || f.type_label,
            schedule_labels: f.schedule.labels,
            note: cleanHours(f),
            age_note: f.age_note,
          })),
          lockedMatches: state.currentLockedMatches.slice(0, 6).map((f) => ({
            code: f.code,
            name: officialName(f),
            lock_reason: f.lock_reason,
          })),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        renderPromptHandoff(wrap);
      } else {
        const data = await res.json();
        if (data && data.mode === 'ai' && data.answer) {
          state.aiCache.set(cacheKey, data.answer);
          renderAiResult(wrap, data.answer);
        } else {
          renderPromptHandoff(wrap);
        }
      }
    } catch {
      renderPromptHandoff(wrap);
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  function renderAiResult(wrap, answerText) {
    const formatted = escapeHtml(answerText).replace(/\n/g, '<br />');
    wrap.classList.remove('hidden');
    wrap.innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-2">
        <div class="flex items-center gap-1.5 text-sky-800 font-quicksand font-bold text-sm">
          <span class="material-symbols-outlined text-[18px]">verified</span>
          <span>Gợi ý so sánh chi tiết</span>
        </div>
        <button type="button" onclick="copyExternalAiPrompt()" class="text-xs font-semibold text-sky-700 hover:underline cursor-pointer">Copy hỏi thêm</button>
      </div>
      <div class="text-sm text-slate-800 leading-relaxed">${formatted}</div>
    `;
  }

  function renderPromptHandoff(wrap) {
    wrap.classList.remove('hidden');
    wrap.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
          <strong class="text-sky-900">Muốn hỏi thêm theo nhu cầu riêng (bệnh lý, thai sản, giờ đi làm...)?</strong><br />
          Bấm nút bên phải để copy sẵn danh sách Top 10 nơi hợp lệ gần bạn rồi dán vào ChatGPT hoặc Gemini — đảm bảo đúng mã bệnh viện, không lo chọn nhầm nơi bị khóa.
        </div>
        <button type="button" onclick="copyExternalAiPrompt()" class="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-quicksand font-bold text-xs sm:text-[13px] inline-flex items-center justify-center gap-1.5 shrink-0 transition cursor-pointer whitespace-nowrap">
          <span class="material-symbols-outlined text-[16px]">content_copy</span>
          <span>Copy Top 10 để hỏi AI</span>
        </button>
      </div>
    `;
  }

  window.copyExternalAiPrompt = async function () {
    const ok = await copyText(buildExternalAiPrompt());
    showToast(ok ? 'Đã copy Top 10 nơi hợp lệ để dán hỏi AI!' : 'Không copy được, vui lòng thử lại.');
  };

  function updateCompareBar() {
    const bar = document.getElementById('compare-bar');
    const countEl = document.getElementById('compare-count');
    const namesEl = document.getElementById('compare-bar-names');
    const count = state.pinnedCodes.length;
    if (count === 0) {
      bar.classList.remove('is-visible');
      return;
    }
    const items = state.pinnedCodes.map((c) => ALL_FACILITIES.find((f) => f.code === c)).filter(Boolean);
    countEl.textContent = String(count);
    namesEl.textContent = items.map((f) => displayName(f)).join(' · ');
    bar.classList.add('is-visible');
  }

  window.togglePinCompare = function (code) {
    const idx = state.pinnedCodes.indexOf(code);
    if (idx >= 0) {
      state.pinnedCodes.splice(idx, 1);
      showToast('Đã bỏ ghim khỏi bảng so sánh');
    } else {
      if (state.pinnedCodes.length >= 3) {
        showToast('Chỉ ghim tối đa 3 nơi để so sánh dễ nhìn nhất');
        return;
      }
      state.pinnedCodes.push(code);
      showToast(`Đã ghim so sánh (${state.pinnedCodes.length}/3)`);
    }
    updateCompareBar();
    renderResults();
    if (state.advisorVisible) {
      const picksGrid = document.getElementById('top-picks-grid');
      if (picksGrid && state.currentAdvisorCandidates.length) {
        picksGrid.querySelectorAll('button[onclick^="togglePinCompare"]').forEach((btn) => {
          const m = btn.getAttribute('onclick').match(/'(\d{5})'/);
          if (!m) return;
          const isPin = state.pinnedCodes.includes(m[1]);
          btn.textContent = isPin ? '✓ Đã ghim' : '+ So sánh';
          btn.className = `px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer whitespace-nowrap ${isPin ? 'bg-sky-50 border-sky-300 text-sky-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`;
        });
      }
    }
  };

  window.clearCompare = function () {
    state.pinnedCodes = [];
    updateCompareBar();
    renderResults();
  };

  window.openCompareModal = function () {
    const body = document.getElementById('compare-modal-body');
    const items = state.pinnedCodes.map((c) => ALL_FACILITIES.find((f) => f.code === c)).filter(Boolean);
    if (items.length === 0) return;

    const headCols = items.map((f) => `
      <th class="min-w-[180px]">
        <div class="text-sm font-bold text-slate-900 mb-1">${escapeHtml(displayName(f))}</div>
        <span class="code-badge text-[11px] font-bold text-primary-dark">Mã bệnh viện: ${escapeHtml(f.code)}</span>
      </th>
    `).join('');

    const row = (label, fn) => `
      <tr>
        <th class="w-36 text-xs text-slate-600">${escapeHtml(label)}</th>
        ${items.map((f) => `<td>${fn(f)}</td>`).join('')}
      </tr>
    `;

    body.innerHTML = `
      <table class="compare-table">
        <thead>
          <tr>
            <th class="w-36 text-xs text-slate-500">Tiêu chí</th>
            ${headCols}
          </tr>
        </thead>
        <tbody>
          ${row('Trạng thái', (f) => f.eligible ? '<span class="text-emerald-700 font-bold text-xs">Nhận đăng ký đổi mới</span>' : `<span class="text-error font-bold text-xs">Không nhận đổi</span><div class="text-[11px] text-red-700">${escapeHtml(f.lock_reason)}</div>`)}
          ${row('Quy mô cơ sở', (f) => renderTierPill(f))}
          ${row('Loại hình', (f) => escapeHtml(f.type_short || f.type_label))}
          ${row('Khu vực', (f) => `<strong>${escapeHtml(f.old_district)}</strong><div class="text-xs text-slate-500">${escapeHtml(fullWard(f))}</div>`)}
          ${row('Địa chỉ & Bản đồ', (f) => `<div class="text-xs text-slate-600 mb-1">${escapeHtml(cleanAddr(f))}</div><a href="${getMapsUrl(f)}" target="_blank" rel="noopener" class="text-xs font-semibold text-sky-700 hover:underline">Mở Google Maps →</a>`)}
          ${row('Lịch khám', (f) => `<div class="flex flex-wrap gap-1">${renderScheduleSummaryPills(f, 3)}</div>`)}
          ${row('Chi tiết giờ khám', (f) => `<div class="text-xs text-slate-600 leading-relaxed">${escapeHtml(cleanHours(f))}${f.age_note ? `<div class="mt-1 text-slate-500"><strong>Lưu ý:</strong> ${escapeHtml(f.age_note)}</div>` : ''}</div>`)}
          ${row('Chọn nơi này', (f) => f.eligible
            ? `<button type="button" onclick="closeModal('compare-modal'); openSelectModal('${escapeHtml(f.code)}')" class="w-full py-2 px-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-quicksand font-bold text-xs transition cursor-pointer whitespace-nowrap">Chọn &amp; Copy tin nhắn</button>`
            : '<span class="text-xs text-slate-400">Chưa nhận đổi mới</span>')}
        </tbody>
      </table>
    `;
    document.getElementById('compare-modal').classList.add('is-open');
  };

  window.openSelectModal = function (code) {
    const f = ALL_FACILITIES.find((x) => x.code === code);
    if (!f || !f.eligible) return;
    state.lastSelectedFacility = f;

    document.getElementById('select-modal-title').textContent = displayName(f);
    document.getElementById('select-modal-meta').textContent = `Mã bệnh viện: ${f.code} · ${f.tier_short || f.tier_label} · ${f.old_district} (${fullWard(f)})`;
    const officialEl = document.getElementById('select-modal-official');
    if (officialEl) {
      if (officialName(f) !== displayName(f)) {
        officialEl.textContent = `Tên chính thức theo danh sách Bảo hiểm xã hội: ${officialName(f)}`;
        officialEl.classList.remove('hidden');
      } else {
        officialEl.textContent = '';
        officialEl.classList.add('hidden');
      }
    }
    document.getElementById('select-modal-maps').setAttribute('href', getMapsUrl(f));

    // Keep exact official BHXH name inside the registration message for insurance filing accuracy
    const msg = `Chào đồng nghiệp Quỳnh Trâm, tôi đăng ký đổi nơi khám Bảo hiểm y tế ban đầu Quý I/2027 sang: ${officialName(f)} (Mã bệnh viện: ${f.code}). Cảm ơn đồng nghiệp!`;
    document.getElementById('registration-message').value = msg;

    document.getElementById('select-modal').classList.add('is-open');
  };

  window.copyRegistrationMessage = async function () {
    const ta = document.getElementById('registration-message');
    const btn = document.getElementById('copy-registration-btn');
    if (!ta) return;
    const ok = await copyText(ta.value);
    if (ok) {
      showToast('Đã copy tin nhắn gửi đồng nghiệp Quỳnh Trâm!');
      if (btn) {
        const old = btn.innerHTML;
        btn.innerHTML = '<span class="material-symbols-outlined text-[19px]">check</span><span>Đã copy tin nhắn!</span>';
        setTimeout(() => { btn.innerHTML = old; }, 2200);
      }
    } else {
      ta.select();
      showToast('Hãy nhấn Ctrl+C để copy tin nhắn.');
    }
  };

  window.copyCodeOnly = async function (code) {
    const ok = await copyText(code);
    showToast(ok ? `Đã copy Mã bệnh viện: ${code}` : `Mã bệnh viện: ${code}`);
  };

  window.toggleFullNote = function (id, btn) {
    const el = document.getElementById(id);
    if (!el) return;
    const collapsed = el.classList.toggle('line-clamp-2');
    btn.textContent = collapsed ? 'Xem đầy đủ giờ khám' : 'Thu gọn giờ khám';
  };

  window.closeModal = function (id) {
    document.getElementById(id)?.classList.remove('is-open');
  };

  window.toggleGuideModal = function (open) {
    document.getElementById('guide-modal')?.classList.toggle('is-open', Boolean(open));
  };

  window.suggestAlternativesFor = function (code) {
    const f = ALL_FACILITIES.find((x) => x.code === code);
    if (!f) return;
    const label = displayName(f);
    state.query = label;
    state.activeScenario = '';
    document.getElementById('advisor-input').value = label;
    updateClearBtn();
    updateQuickChipsUI();
    renderAdvisorPanel(label);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  function updateClearBtn() {
    const btn = document.getElementById('clear-query-btn');
    const val = document.getElementById('advisor-input')?.value || '';
    if (btn) {
      btn.classList.toggle('hidden', !val);
      btn.classList.toggle('flex', Boolean(val));
    }
  }

  window.handleAdvisorSubmit = function (ev) {
    if (ev) ev.preventDefault();
    const input = document.getElementById('advisor-input');
    const val = (input ? input.value : '').trim();
    state.query = val;
    state.activeScenario = '';
    state.visibleCount = PAGE_SIZE;
    updateQuickChipsUI();
    updateClearBtn();

    if (val) {
      const intent = parseQueryIntent(val);
      const locked = findLockedMatches(intent);
      const targetRegion = (locked[0] && locked[0].region) || intent.region;
      if (targetRegion && targetRegion !== state.region) {
        state.region = targetRegion;
        populateDistrictDropdown();
        updateRegionTabCounts();
      }
      renderAdvisorPanel(val);
    } else {
      document.getElementById('advisor-panel').classList.add('hidden');
      state.advisorVisible = false;
    }

    renderResults();
  };

  window.applyQuickScenario = function (key) {
    state.activeScenario = key;
    state.visibleCount = PAGE_SIZE;
    state.district = '';
    state.tier = '';
    state.type = '';
    state.sat = false;
    state.sun = false;
    state.afterHours = false;

    const presets = {
      near_hq: { region: 'tphcm', query: 'Gần Văn phòng 670 Đường 3/2 Quận 10' },
      specialist: { region: 'tphcm', query: 'Bệnh viện lớn tuyến cao TP. Hồ Chí Minh', tier: 'chuyen_sau' },
      weekend: { region: state.region, query: 'Khám Thứ 7 và Chủ nhật', sat: true, sun: true },
      after_hours: { region: state.region, query: 'Khám ngoài giờ buổi tối', afterHours: true },
      private: { region: state.region, query: 'Phòng khám tư nhân ít chờ', type: 'ngoai_cong_lap' },
      bd: { region: 'binh_duong', query: 'Nơi khám tốt nhất khu vực Bình Dương cũ' },
      brvt: { region: 'brvt', query: 'Nơi khám tốt nhất khu vực Bà Rịa - Vũng Tàu cũ' },
    };

    const p = presets[key];
    if (!p) return;
    state.region = p.region || 'tphcm';
    state.query = p.query;
    if (p.tier) state.tier = p.tier;
    if (p.type) state.type = p.type;
    if (p.sat) state.sat = true;
    if (p.sun) state.sun = true;
    if (p.afterHours) state.afterHours = true;

    document.getElementById('advisor-input').value = p.query;
    document.getElementById('filter-tier').value = state.tier;
    document.getElementById('filter-type').value = state.type;
    populateDistrictDropdown();
    updateRegionTabCounts();
    updateScheduleTogglesUI();
    updateQuickChipsUI();
    updateClearBtn();
    renderAdvisorPanel(p.query);
    renderResults();
  };

  window.clearSearchQuery = function () {
    document.getElementById('advisor-input').value = '';
    state.query = '';
    state.activeScenario = '';
    state.visibleCount = PAGE_SIZE;
    updateClearBtn();
    updateQuickChipsUI();
    document.getElementById('advisor-panel').classList.add('hidden');
    state.advisorVisible = false;
    renderResults();
  };

  window.clearAdvisorPanel = function () {
    document.getElementById('advisor-panel').classList.add('hidden');
    state.advisorVisible = false;
    state.activeScenario = '';
    updateQuickChipsUI();
  };

  window.setRegion = function (reg) {
    if (state.region === reg) return;
    state.region = reg;
    state.district = '';
    state.visibleCount = PAGE_SIZE;
    populateDistrictDropdown();
    updateRegionTabCounts();
    renderResults();
  };

  window.onFilterChange = function () {
    state.district = document.getElementById('filter-district').value;
    state.tier = document.getElementById('filter-tier').value;
    state.type = document.getElementById('filter-type').value;
    state.showLocked = document.getElementById('toggle-show-locked').checked;
    state.visibleCount = PAGE_SIZE;
    updateRegionTabCounts();
    renderResults();
  };

  window.toggleScheduleFilter = function (field) {
    state[field] = !state[field];
    state.visibleCount = PAGE_SIZE;
    updateScheduleTogglesUI();
    renderResults();
  };

  window.resetFiltersOnly = function () {
    state.district = '';
    state.tier = '';
    state.type = '';
    state.sat = false;
    state.sun = false;
    state.afterHours = false;
    state.showLocked = false;
    state.visibleCount = PAGE_SIZE;
    document.getElementById('filter-district').value = '';
    document.getElementById('filter-tier').value = '';
    document.getElementById('filter-type').value = '';
    document.getElementById('toggle-show-locked').checked = false;
    updateRegionTabCounts();
    updateScheduleTogglesUI();
    renderResults();
  };

  window.resetAllAndScrollTop = function () {
    state.region = 'tphcm';
    document.getElementById('advisor-input').value = '';
    state.query = '';
    state.activeScenario = '';
    resetFiltersOnly();
    populateDistrictDropdown();
    updateClearBtn();
    updateQuickChipsUI();
    document.getElementById('advisor-panel').classList.add('hidden');
    state.advisorVisible = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.loadMoreResults = function () {
    state.visibleCount += PAGE_SIZE;
    renderResults();
  };

  function init() {
    populateDistrictDropdown();
    updateRegionTabCounts();
    updateScheduleTogglesUI();
    renderResults();

    const input = document.getElementById('advisor-input');
    if (input) {
      input.addEventListener('input', updateClearBtn);
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal('compare-modal');
        closeModal('select-modal');
        toggleGuideModal(false);
      }
    });
  }

  init();
})();
