const PHAN9_REVIEW_DATA = {
  version: "2026-12-21-v3",
  title: "Góp Ý Nội Dung Phần 9 — Chính Sách & Quy Định",
  liveQuizUrl: "https://daotao.banhmimahai.vn/nhuongquyen/",
  meetingDate: "22/12/2026",
  evergreenKeep: "Quy định, chính sách và quy trình đã ban hành chính thức.",
  evergreenExclude: "Bảng giá lẻ biến động, lịch giao cục bộ, CTKM ngắn hạn, quy trình nội bộ chưa ban hành.",
  scopes: [
    { id: "all", label: "Tất cả 8 nhóm (30 đầu mục + 3 câu cũ)", shortLabel: "Tất cả 8 nhóm & 3 câu cũ", desc: "Rà toàn bộ 30 đầu mục và 3 câu cũ." },
    { id: "verify_only", label: "Chỉ 5 điểm cần xác nhận thực tế", shortLabel: "5 điểm cần xác nhận", desc: "Chốt nhanh 5 điểm đang lệch giữa các tài liệu." },
    { id: "g1_3", label: "Nhóm 1–3: Đặt hàng, Phí ship, Kiểm hàng & VAT", shortLabel: "Nhóm 1–3 (11 mục)", desc: "Đặt hàng, thanh toán, phí giao hàng, kiểm hàng và VAT." },
    { id: "g4_6", label: "Nhóm 4–6: Đầu mối CSKH, Nhận xe & Bảo hành", shortLabel: "Nhóm 4–6 (8 mục)", desc: "Đầu mối bàn giao, Hotline, nhận xe và bảo hành." },
    { id: "g7_8", label: "Nhóm 7–8: Hoàn cọc, Thu hồi xe & Hợp đồng", shortLabel: "Nhóm 7–8 (11 mục)", desc: "Hoàn cọc, thu hồi xe, sang nhượng và nghĩa vụ hợp đồng." },
    { id: "legacy_only", label: "3 câu cũ trên web hiện hành cần chỉnh", shortLabel: "3 câu cũ cần chỉnh", desc: "Chỉnh theory-1, theory-2, theory-8 cho khớp quy định." }
  ],
  groups: [
    {
      id: 1,
      title: "Đặt hàng, Thanh toán NVL & Thay đổi giá / lịch giao",
      items: [
        {
          id: "1.1",
          groupId: 1,
          title: "Đặt hàng trước T+1 & Mốc chốt đơn",
          detail: "Không giao trong ngày, giao sớm nhất ngày hôm sau (T+1); đặt sau mốc chốt chuyển sang ngày làm việc kế tiếp.",
          sourceRef: "CS Giao hàng Q4/2026 · Mục 5 · HĐ 2025 · Điều 3a",
          needsVerify: true,
          verifyQuestion: "Chốt mốc giờ công bố: trước 12h00 (HĐ Điều 3a) hay 16h30 T2–T6 / 11h30 T7?"
        },
        {
          id: "1.2",
          groupId: 1,
          title: "Thanh toán trước khi nhận hàng",
          detail: "Chuyển khoản trước khi giao cho cả TP.HCM và tỉnh (đủ tiền mới giao ngày hôm sau); tiền mặt chỉ áp dụng tại TP.HCM.",
          sourceRef: "HĐ 2025 · Điều 2.2a, 2.2b",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.3",
          groupId: 1,
          title: "Ủy quyền nhận hàng (tiền mặt TP.HCM)",
          detail: "Người nhận hộ phải kiểm hàng và trả tiền; không thanh toán được thì nhân viên giao nhận mang hàng về kho.",
          sourceRef: "HĐ 2025 · Điều 2.2b",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.4",
          groupId: 1,
          title: "Báo trước khi đổi giá NVL hoặc lịch giao",
          detail: "Đổi giá nguyên vật liệu báo văn bản trước ít nhất 7 ngày làm việc; đổi lịch đặt/giao báo trước ít nhất 3 ngày làm việc.",
          sourceRef: "HĐ 2025 · Điều 1.3b, 3b, 5.3",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 2,
      title: "Phí giao hàng, Thùng xốp, Chành xe & Đơn tặng",
      items: [
        {
          id: "2.1",
          groupId: 2,
          title: "Phí giao hàng & đóng gói thùng xốp",
          detail: "Tính theo khu vực nhận hàng (TP.HCM, tỉnh miền Nam–Trung, miền Bắc) và giá trị đơn hàng theo chính sách hiện hành.",
          sourceRef: "CS Giao hàng Q4/2026 · Mục 5",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "2.2",
          groupId: 2,
          title: "Cước vận chuyển chành xe / xe buýt",
          detail: "Công ty áp dụng chính sách vận chuyển từ kho ra chành/xe buýt; cước từ chành về điểm bán khách tự trả cho nhà xe.",
          sourceRef: "CS Giao hàng Q4/2026 · Mục 5",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "2.3",
          groupId: 2,
          title: "Đơn nguyên vật liệu tặng kèm",
          detail: "Đơn tặng theo CTKM vẫn áp dụng phí giao hàng và phí thùng xốp theo chính sách bán hàng hiện hành (nếu có).",
          sourceRef: "QĐ 05 & 06/2026/QĐ-PTNQ",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 3,
      title: "Kiểm hàng, Hóa đơn VAT & Hồ sơ nguồn gốc",
      items: [
        {
          id: "3.1",
          groupId: 3,
          title: "Quay video mở thùng liền mạch",
          detail: "Quay liền mạch từ lúc thùng còn nguyên băng keo đến khi đếm, kiểm cảm quan từng món để làm căn cứ đổi trả 100%.",
          sourceRef: "Cẩm nang ATVSTP · Mục II.1",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.2",
          groupId: 3,
          title: "Xử lý khi hàng có dấu hiệu bất thường",
          detail: "Không dùng tạm nguyên liệu nghi lỗi; giữ nguyên mẫu bảo quản lạnh và báo ngay qua Zalo OA hoặc Hotline 0989 481 775.",
          sourceRef: "Cẩm nang ATVSTP · Mục II.1, II.5",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.3",
          groupId: 3,
          title: "Xuất hóa đơn VAT 100%",
          detail: "Mọi đơn hàng nguyên vật liệu đều xuất đầy đủ hóa đơn VAT theo quy định pháp luật.",
          sourceRef: "Cẩm nang ATVSTP · Mục I.5 · Sale_Policy_V1",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.4",
          groupId: 3,
          title: "Hóa đơn VAT & Hồ sơ pháp lý khi kiểm tra",
          detail: "Xuất trình hóa đơn VAT cùng Bộ hồ sơ pháp lý nguyên liệu (GCN ATTP, Tự công bố, Phiếu kiểm nghiệm) để chứng minh nguồn gốc.",
          sourceRef: "Cẩm nang ATVSTP · Mục I.5, II.5",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 4,
      title: "Đầu mối bàn giao & Hotline chính thức",
      items: [
        {
          id: "4.1",
          groupId: 4,
          title: "Nhóm Zalo bàn giao vận hành",
          detail: "Sau ký hợp đồng, khách vào nhóm Zalo bàn giao với PTKHHH, Quản lý đơn hàng và CSKH để nhận tài liệu và hỗ trợ vận hành.",
          sourceRef: "QT_PTNQ_001 · Bước B6",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "4.2",
          groupId: 4,
          title: "Hai số Hotline chính thức & Zalo OA",
          detail: "0989 481 775 (đơn hàng, hỗ trợ vận hành, bảo hành), 0981 051 510 (chăm sóc & chính sách khách hàng) và Zalo OA Bánh Mì Má Hải.",
          sourceRef: "CS Bảo hành Q4/2026 · Mục 3 · ATVSTP · II.1",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 5,
      title: "Thanh toán hợp đồng & Vận chuyển nhận xe",
      items: [
        {
          id: "5.1",
          groupId: 5,
          title: "Tiến độ thanh toán gói hợp tác (2 lần · 30 ngày)",
          detail: "Đợt 1 ngay khi ký hợp đồng; phần còn lại đóng trước 2 ngày giao thiết bị (hoặc trả qua ĐVVC chỉ định), tối đa trong 30 ngày.",
          sourceRef: "HĐ 2025 · Điều 2.1c",
          needsVerify: true,
          verifyQuestion: "Hiện còn áp dụng thu hộ phần còn lại qua ĐVVC (COD xe) hay chuyển khoản 100% trước khi xuất xe?"
        },
        {
          id: "5.2",
          groupId: 5,
          title: "Ba hình thức vận chuyển xe & bộ nhận diện",
          detail: "Xe chưa lắp ráp và Gói nhận diện miễn ship tận nhà theo ĐVVC Công ty; chọn xe lắp sẵn hoặc ĐVVC ngoài chỉ hỗ trợ một phần, vượt mức khách trả.",
          sourceRef: "CS Vận chuyển gói hợp tác Q4/2026 · Mục 2",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.3",
          groupId: 5,
          title: "Tự đến kho Công ty nhận xe",
          detail: "Nhận xe (lắp ráp hoặc lắp sẵn) tại kho được giảm trừ một khoản vào đơn NVL đầu tiên; không áp dụng cho gói chỉ có bộ nhận diện.",
          sourceRef: "CS Vận chuyển gói hợp tác Q4/2026 · Mục 2",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 6,
      title: "Bảo hành xe & Giữ nguyên nhận diện",
      items: [
        {
          id: "6.1",
          groupId: 6,
          title: "Điều kiện bảo hành xe lắp ráp",
          detail: "Bắt buộc có video liền mạch quá trình khui kiện và lắp ráp kèm thông tin mua hàng; không bảo hành nếu thiếu video hoặc dùng sai cách.",
          sourceRef: "CS Bảo hành Q4/2026 · Mục 3",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.2",
          groupId: 6,
          title: "Thời hạn bảo hành (3 ngày / 3 tháng) & Đổi xe mới",
          detail: "Lỗi nhận hàng (bể kính, cong khung, lỗi decal) báo trong 3 ngày; lỗi bộ phận dùng (bánh xe, ốc vít) bảo hành 3 tháng; trên 5 bộ phận lỗi nặng được đổi xe mới.",
          sourceRef: "CS Bảo hành Q4/2026 · Mục 3",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.3",
          groupId: 6,
          title: "Mua thêm dụng cụ & Giữ nguyên cấu trúc xe",
          detail: "Có thể mua thêm dụng cụ bán hàng nhưng phải báo trước và không được thay đổi hình thái, cấu trúc hay giao diện xe Má Hải.",
          sourceRef: "HĐ 2025 · Điều 6.9b",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 7,
      title: "Hoàn cọc, Thu hồi xe, Sang nhượng & Thời hạn HĐ",
      items: [
        {
          id: "7.1",
          groupId: 7,
          title: "Hoàn cọc Lần 1 trong 72 giờ",
          detail: "Chỉ hoàn cọc Lần 1 trong 72 giờ từ lúc ký hợp đồng và trước khi xuất xe; đã xuất xe không hoàn cọc trong mọi trường hợp.",
          sourceRef: "HĐ 2025 · Điều 2.1c",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.2",
          groupId: 7,
          title: "Thu hồi xe trong 60 ngày (6 điều kiện hiện trạng)",
          detail: "Áp dụng chính chủ trong 60 ngày cho xe lắp ráp & CCDC; phải đủ 6 điều kiện: còn thùng gốc, không bể kính, đủ bánh xe, không móp trầy nặng, đủ ốc vít và đủ CCDC.",
          sourceRef: "CS Thu hồi xe Q4/2026 · Mục 7",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.3",
          groupId: 7,
          title: "Quy trình 2 bước gửi trả xe & Hoàn tiền",
          detail: "Gửi ảnh/video đánh giá báo giá trước; nếu đồng ý tự tháo đóng thùng gốc, quay video đóng gói, tự trả ship về kho; hoàn tiền trong 7 ngày sau nghiệm thu.",
          sourceRef: "CS Thu hồi xe Q4/2026 · Mục 7",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.4",
          groupId: 7,
          title: "Sang nhượng hợp đồng",
          detail: "Không tự ý chuyển nhượng hợp đồng hay nhãn hiệu; phải có văn bản đồng ý của Công ty và đóng phí chuyển nhượng theo chính sách hiện hành.",
          sourceRef: "HĐ 2025 · Điều 9.1, 9.2",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.5",
          groupId: 7,
          title: "Thời hạn 2 năm, Tái ký miễn phí & Thu hồi nhận diện",
          detail: "Hợp đồng 2 năm, đủ điều kiện tái ký không thu phí; khi chấm dứt phải tháo gỡ, ngưng dùng và Công ty thu hồi bộ nhận diện.",
          sourceRef: "HĐ 2025 · Điều 7.1, 8.1, 8.2, 11.2",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 8,
      title: "Khoảng cách, Độc quyền, Giá bán, Bảo mật, ATVSTP & Chấm dứt HĐ",
      items: [
        {
          id: "8.1",
          groupId: 8,
          title: "Cự ly bảo vệ & Dời điểm bán",
          detail: "Bảo vệ khoảng cách tối thiểu cùng đường, cùng chiều theo khu vực (HĐ 2025: 300m / 500m / 750m / 1.000m); dời điểm phải báo khảo sát, ký phụ lục; khách tự chịu pháp lý mặt bằng.",
          sourceRef: "HĐ 2025 · Điều 6.1, 6.4",
          needsVerify: true,
          verifyQuestion: "HĐ mẫu 2026 có đổi mốc cự ly không? Lên đề chỉ hỏi nguyên tắc cự ly + báo trước khi dời điểm, không bắt thuộc bảng đô thị I–IV?"
        },
        {
          id: "8.2",
          groupId: 8,
          title: "Độc quyền nguyên liệu & Không bán món ngoài",
          detail: "Dùng 100% nguyên liệu, bao bì Má Hải; không đưa nguyên liệu ngoài vào bán, không bán lại nguyên liệu cho bên thứ 3, không bán món ngoài hay hợp tác thương hiệu tương tự khi chưa được đồng ý.",
          sourceRef: "HĐ 2025 · Điều 6.3b, 6.5–6.7, 7.2.2d",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.3",
          groupId: 8,
          title: "Giá bán tối thiểu, Đồng phục & Thương hiệu",
          detail: "Giá bán không thấp hơn 15.000đ/ổ (HĐ Điều 4c); mặc đúng đồng phục (áo, nón, tạp dề); không tự chạy quảng cáo riêng hay lấy tên Bánh Mì Má Hải đăng ký kinh doanh.",
          sourceRef: "HĐ 2025 · Điều 4c, 6.2, 6.3a, 6.9a",
          needsVerify: true,
          verifyQuestion: "Chốt 1 cách gọi thống nhất: 'giá khuyến nghị tối thiểu 15.000đ/ổ' (HĐ Điều 4c) hay 'mức gợi ý' (Sổ tay web hiện hành)?"
        },
        {
          id: "8.4",
          groupId: 8,
          title: "Bảo mật công thức & Quy cách chế biến",
          detail: "Bảo mật tài liệu, công thức, định lượng trong và sau hợp đồng; không tự biến tấu công thức hay phát tán tài liệu ra ngoài.",
          sourceRef: "HĐ 2025 · Điều 5.7, 6.8",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.5",
          groupId: 8,
          title: "Trách nhiệm ATVSTP & Khi bị kiểm tra",
          detail: "Công ty chịu trách nhiệm chất lượng & hồ sơ nguyên liệu; khách chịu vệ sinh xe, bảo quản, không bán đồ quá giờ; khi kiểm tra phải hợp tác, xuất trình VAT và hồ sơ pháp lý.",
          sourceRef: "Cẩm nang ATVSTP · Mục II.4, II.5 · HĐ 2025 · 6.5b",
          needsVerify: true,
          verifyQuestion: "Chốt cách diễn đạt trên web: 'hết giờ — bỏ đi' (ATVSTP) hay 'ngưng bán cho khách, phần còn ăn được mang về nhà' (Sổ tay v2.1)?"
        },
        {
          id: "8.6",
          groupId: 8,
          title: "Căn cứ đơn phương chấm dứt hợp đồng ngay",
          detail: "Tự ý ngưng bán/đặt hàng từ 30 ngày không có văn bản đồng ý, tái vi phạm hoặc không khắc phục 3 lần, dùng nguyên liệu ngoài, lộ bảo mật hoặc tự mở điểm khác.",
          sourceRef: "HĐ 2025 · Điều 7.2.2",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    }
  ],
  legacyFixes: [
    {
      id: "theory-1",
      groupId: 13,
      title: "theory-1 (Hotline)",
      detail: "Bổ sung Hotline 0989 481 775 cạnh 0981 051 510.",
      sourceRef: "CS Bảo hành Q4/2026 · Mục 3",
      needsVerify: false,
      verifyQuestion: ""
    },
    {
      id: "theory-2",
      groupId: 13,
      title: "theory-2 (Đầu mối & Ship)",
      detail: "Đổi 'nhân viên kinh doanh' sang đầu mối vận hành; đổi 'miễn ship trên 2 triệu' sang theo mức đơn hàng hiện hành.",
      sourceRef: "QT_PTNQ_001 · CS Giao hàng Q4/2026 · Mục 5",
      needsVerify: false,
      verifyQuestion: ""
    },
    {
      id: "theory-8",
      groupId: 13,
      title: "theory-8 (Vận chuyển chung)",
      detail: "Viết theo nguyên tắc chung toàn quốc (cước từ chành về điểm bán khách tự trả); bỏ danh sách 14 phường/xã và lịch đại lý.",
      sourceRef: "CS Giao hàng Q4/2026 · Mục 5",
      needsVerify: false,
      verifyQuestion: ""
    }
  ]
};

const ALL_ITEMS_MAP = new Map();
PHAN9_REVIEW_DATA.groups.forEach((g) => {
  g.items.forEach((item) => ALL_ITEMS_MAP.set(item.id, item));
});
PHAN9_REVIEW_DATA.legacyFixes.forEach((item) => ALL_ITEMS_MAP.set(item.id, item));

const VALID_SCOPES = new Map(PHAN9_REVIEW_DATA.scopes.map((s) => [s.id, s]));
const VALID_DECISIONS = new Set(["giu", "sua", "bo"]);
const VALID_PIN_CHOICES = new Set(["8 câu", "10 câu", "Ý kiến khác"]);

const DECISION_LABELS = {
  giu: "Giữ nguyên",
  sua: "Cần chỉnh sửa",
  bo: "Đề xuất bỏ"
};

module.exports = {
  PHAN9_REVIEW_DATA,
  ALL_ITEMS_MAP,
  VALID_SCOPES,
  VALID_DECISIONS,
  VALID_PIN_CHOICES,
  DECISION_LABELS
};
