const PHAN9_REVIEW_DATA = {
  version: "2026-12-21-v4",
  title: "Góp Ý Nội Dung Phần 9: Chính Sách và Quy Định",
  liveQuizUrl: "https://daotao.banhmimahai.vn/nhuongquyen/",
  meetingDate: "22/12/2026",
  evergreenKeep: "Quy định, chính sách và quy trình đã ban hành chính thức.",
  evergreenExclude: "Bảng giá lẻ biến động, lịch giao cục bộ, CTKM ngắn hạn, quy trình nội bộ chưa ban hành.",
  scopes: [
    { id: "all", label: "Tất cả 8 nhóm (30 đầu mục và 3 câu cũ)", shortLabel: "Tất cả 8 nhóm và 3 câu cũ", desc: "Rà toàn bộ 30 đầu mục và 3 câu cũ." },
    { id: "g1_3", label: "Nhóm 1 đến 3: Đặt hàng, phí vận chuyển, kiểm hàng và VAT", shortLabel: "Nhóm 1 đến 3 (11 mục)", desc: "Đặt hàng, thanh toán, phí giao hàng, kiểm hàng và VAT." },
    { id: "g4_6", label: "Nhóm 4 đến 6: Đầu mối hỗ trợ, nhận xe và bảo hành", shortLabel: "Nhóm 4 đến 6 (8 mục)", desc: "Đầu mối bàn giao, Hotline, nhận xe và bảo hành." },
    { id: "g7_8", label: "Nhóm 7 đến 8: Hoàn cọc, thu hồi xe và hợp đồng", shortLabel: "Nhóm 7 đến 8 (11 mục)", desc: "Hoàn cọc, thu hồi xe, sang nhượng và nghĩa vụ hợp đồng." },
    { id: "legacy_only", label: "3 câu cũ trên web hiện hành cần chỉnh", shortLabel: "3 câu cũ cần chỉnh", desc: "Chỉnh câu theory-1, theory-2 và theory-8 cho khớp quy định." }
  ],
  groups: [
    {
      id: 1,
      title: "Đặt hàng, thanh toán nguyên vật liệu và thay đổi giá, lịch giao",
      items: [
        {
          id: "1.1",
          groupId: 1,
          title: "Đặt hàng trước 1 ngày và giờ chốt đơn",
          detail: "Không giao hàng trong ngày, giao sớm nhất từ ngày hôm sau (T+1). Giờ nhận đơn từ Thứ 2 đến Thứ 6 trước 16h30, Thứ 7 trước 11h30, Chủ nhật nghỉ. Đơn sau mốc chốt chuyển sang ngày làm việc kế tiếp.",
          sourceRef: "CS Giao hàng Q4/2026 (Mục 5), QĐ 0926/QĐ-PTKHHH",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.2",
          groupId: 1,
          title: "Thanh toán trước khi nhận hàng",
          detail: "Chuyển khoản trước khi giao cho cả TP.HCM và tỉnh, nhận đủ tiền mới giao vào ngày hôm sau. Thanh toán tiền mặt khi nhận hàng chỉ áp dụng tại TP.HCM.",
          sourceRef: "HĐ 2025 (Điều 2.2a, 2.2b)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.3",
          groupId: 1,
          title: "Ủy quyền nhận hàng khi thanh toán tiền mặt tại TP.HCM",
          detail: "Người nhận hộ phải kiểm hàng và thanh toán tiền hàng. Nếu không thanh toán được, nhân viên giao nhận mang hàng về lại kho Công ty.",
          sourceRef: "HĐ 2025 (Điều 2.2b)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.4",
          groupId: 1,
          title: "Thời hạn báo trước khi đổi giá hoặc lịch giao",
          detail: "Công ty thông báo bằng văn bản trước ít nhất 7 ngày làm việc khi đổi giá nguyên vật liệu, và trước ít nhất 3 ngày làm việc khi đổi lịch đặt và giao hàng.",
          sourceRef: "HĐ 2025 (Điều 1.3b, 3b, 5.3)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 2,
      title: "Phí giao hàng, thùng xốp, chành xe và đơn tặng",
      items: [
        {
          id: "2.1",
          groupId: 2,
          title: "Phí giao hàng và đóng gói thùng xốp",
          detail: "Biểu phí vận chuyển và đóng gói áp dụng theo khu vực nhận hàng (TP.HCM, tỉnh miền Nam và miền Trung, miền Bắc) và theo mức giá trị đơn hàng hiện hành.",
          sourceRef: "CS Giao hàng Q4/2026 (Mục 5)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "2.2",
          groupId: 2,
          title: "Cước vận chuyển chành xe và xe buýt",
          detail: "Chính sách hỗ trợ phí vận chuyển của Công ty áp dụng cho chặng từ kho ra chành xe hoặc xe buýt. Cước vận chuyển từ chành xe về điểm bán do khách hàng tự thanh toán cho nhà xe.",
          sourceRef: "CS Giao hàng Q4/2026 (Mục 5)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "2.3",
          groupId: 2,
          title: "Đơn nguyên vật liệu tặng kèm",
          detail: "Đơn nguyên vật liệu tặng kèm theo chương trình khuyến mãi vẫn áp dụng phí giao hàng và phí thùng xốp theo chính sách bán hàng hiện hành nếu có.",
          sourceRef: "QĐ 05 và 06/2026/QĐ-PTNQ",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 3,
      title: "Kiểm hàng, hóa đơn VAT và hồ sơ nguồn gốc",
      items: [
        {
          id: "3.1",
          groupId: 3,
          title: "Quay video mở thùng liền mạch",
          detail: "Quay video liền mạch từ lúc thùng còn nguyên băng keo đến khi đếm và kiểm tra xong cảm quan từng món để làm căn cứ đổi trả 100%.",
          sourceRef: "Cẩm nang ATVSTP (Mục II.1)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.2",
          groupId: 3,
          title: "Xử lý khi hàng có dấu hiệu bất thường",
          detail: "Không dùng tạm nguyên liệu nghi lỗi, giữ nguyên mẫu bảo quản lạnh và báo ngay qua Zalo OA hoặc Hotline 0989 481 775.",
          sourceRef: "Cẩm nang ATVSTP (Mục II.1, II.5)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.3",
          groupId: 3,
          title: "Xuất hóa đơn VAT 100%",
          detail: "Mọi đơn hàng nguyên vật liệu đều xuất đầy đủ hóa đơn VAT theo đúng quy định pháp luật.",
          sourceRef: "Cẩm nang ATVSTP (Mục I.5), Sale_Policy_V1",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.4",
          groupId: 3,
          title: "Hóa đơn VAT và hồ sơ pháp lý khi bị kiểm tra",
          detail: "Xuất trình hóa đơn VAT cùng Bộ hồ sơ pháp lý nguyên liệu (GCN ATTP, Bản Tự công bố, Phiếu kiểm nghiệm) để chứng minh nguồn gốc hợp pháp.",
          sourceRef: "Cẩm nang ATVSTP (Mục I.5, II.5)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 4,
      title: "Đầu mối bàn giao và Hotline chính thức",
      items: [
        {
          id: "4.1",
          groupId: 4,
          title: "Nhóm Zalo bàn giao vận hành",
          detail: "Sau khi ký hợp đồng, khách hàng được đưa vào nhóm Zalo bàn giao với bộ phận Phát triển khách hàng hiện hữu, Quản lý đơn hàng và Chăm sóc khách hàng để nhận tài liệu và hỗ trợ vận hành.",
          sourceRef: "QT_PTNQ_001 (Bước B6)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "4.2",
          groupId: 4,
          title: "Hai số Hotline chính thức và Zalo OA",
          detail: "Liên hệ Hotline 0989 481 775 (đơn hàng, hỗ trợ vận hành, bảo hành), Hotline 0981 051 510 (chăm sóc và chính sách khách hàng) hoặc Zalo OA Bánh Mì Má Hải.",
          sourceRef: "CS Bảo hành Q4/2026 (Mục 3), ATVSTP (Mục II.1)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 5,
      title: "Thanh toán gói hợp tác và vận chuyển nhận xe",
      items: [
        {
          id: "5.1",
          groupId: 5,
          title: "Tiến độ thanh toán gói hợp tác (2 lần, hạn 30 ngày)",
          detail: "Thanh toán Đợt 1 ngay khi ký hợp đồng. Phần còn lại thanh toán đủ trước 2 ngày giao thiết bị hoặc qua đơn vị vận chuyển Công ty chỉ định, chậm nhất trong 30 ngày kể từ ngày thanh toán Đợt 1.",
          sourceRef: "HĐ 2025 (Điều 2.1c)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.2",
          groupId: 5,
          title: "Ba hình thức vận chuyển xe và bộ nhận diện",
          detail: "Xe chưa lắp ráp và Gói bộ nhận diện được miễn phí vận chuyển tận nhà theo đơn vị vận chuyển Công ty chỉ định. Chọn xe lắp sẵn hoặc tự chỉ định đơn vị vận chuyển ngoài chỉ được hỗ trợ một phần, phần vượt khách hàng tự trả.",
          sourceRef: "CS Vận chuyển gói hợp tác Q4/2026 (Mục 2)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.3",
          groupId: 5,
          title: "Tự đến kho Công ty nhận xe",
          detail: "Khách hàng tự đến kho Công ty nhận xe (chưa lắp ráp hoặc lắp sẵn) được hỗ trợ giảm trừ vào đơn nguyên vật liệu đầu tiên. Chính sách này không áp dụng cho gói chỉ có bộ nhận diện.",
          sourceRef: "CS Vận chuyển gói hợp tác Q4/2026 (Mục 2)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 6,
      title: "Bảo hành xe và giữ nguyên nhận diện",
      items: [
        {
          id: "6.1",
          groupId: 6,
          title: "Điều kiện bảo hành xe lắp ráp",
          detail: "Bắt buộc quay video liền mạch quá trình khui kiện và lắp ráp kèm thông tin mua hàng. Không bảo hành nếu thiếu video hoặc hư hỏng do sử dụng sai cách.",
          sourceRef: "CS Bảo hành Q4/2026 (Mục 3)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.2",
          groupId: 6,
          title: "Thời hạn bảo hành (3 ngày, 3 tháng) và đổi xe mới",
          detail: "Lỗi khi nhận hàng (bể kính, cong khung, lỗi decal) báo trong 3 ngày. Lỗi bộ phận khi dùng (bánh xe, ốc vít) bảo hành trong 3 tháng. Phát hiện trên 5 bộ phận lỗi nặng không khắc phục nhanh được sẽ hỗ trợ đổi xe mới.",
          sourceRef: "CS Bảo hành Q4/2026 (Mục 3)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.3",
          groupId: 6,
          title: "Mua thêm dụng cụ và giữ nguyên cấu trúc xe",
          detail: "Khách hàng có thể mua thêm dụng cụ bán hàng nhưng phải báo trước và không được thay đổi hình thái, cấu trúc hay giao diện nhận diện của xe Má Hải.",
          sourceRef: "HĐ 2025 (Điều 6.9b)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 7,
      title: "Hoàn cọc, thu hồi xe, sang nhượng và thời hạn hợp đồng",
      items: [
        {
          id: "7.1",
          groupId: 7,
          title: "Hoàn cọc Lần 1 trong 72 giờ",
          detail: "Chỉ hoàn cọc Lần 1 trong vòng 72 giờ kể từ lúc ký hợp đồng và trước khi xuất xe. Khi Công ty đã xuất xe thì không hỗ trợ hoàn cọc trong mọi trường hợp.",
          sourceRef: "HĐ 2025 (Điều 2.1c)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.2",
          groupId: 7,
          title: "Thu hồi xe trong 60 ngày và 6 điều kiện hiện trạng",
          detail: "Áp dụng cho đúng người đứng tên hợp đồng trong 60 ngày với xe lắp ráp và bộ công cụ dụng cụ. Phải đủ 6 điều kiện gồm còn thùng gốc, không bể kính, đủ bánh xe, không móp trầy nặng, đủ ốc vít và đủ bộ công cụ dụng cụ.",
          sourceRef: "CS Thu hồi xe Q4/2026 (Mục 7)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.3",
          groupId: 7,
          title: "Quy trình 2 bước gửi trả xe và hoàn tiền",
          detail: "Khách hàng gửi ảnh và video hiện trạng để đánh giá báo giá trước. Nếu đồng ý, tự tháo đóng vào thùng gốc, quay video đóng gói và tự trả phí gửi xe về kho. Hoàn tiền trong 7 ngày sau khi nghiệm thu đạt.",
          sourceRef: "CS Thu hồi xe Q4/2026 (Mục 7)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.4",
          groupId: 7,
          title: "Sang nhượng hợp đồng",
          detail: "Không được tự ý chuyển nhượng hợp đồng hoặc nhãn hiệu Má Hải. Việc sang nhượng phải có văn bản đồng ý của Công ty và đóng phí chuyển nhượng theo chính sách hiện hành.",
          sourceRef: "HĐ 2025 (Điều 9.1, 9.2)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.5",
          groupId: 7,
          title: "Thời hạn 2 năm, tái ký miễn phí và thu hồi nhận diện",
          detail: "Hợp đồng có thời hạn 2 năm, khi đủ điều kiện gia hạn không thu phí tái ký. Khi chấm dứt hợp đồng, khách hàng phải tháo gỡ, ngưng dùng và Công ty thu hồi bộ nhận diện thương hiệu.",
          sourceRef: "HĐ 2025 (Điều 7.1, 8.1, 8.2, 11.2)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 8,
      title: "Khoảng cách, độc quyền, giá bán, bảo mật, ATVSTP và chấm dứt hợp đồng",
      items: [
        {
          id: "8.1",
          groupId: 8,
          title: "Cự ly bảo vệ và dời điểm bán",
          detail: "Bảo vệ khoảng cách tối thiểu trên cùng tuyến đường, cùng chiều đường tùy khu vực (300m đô thị đặc biệt, 500m loại I và II, 750m loại III và IV, 1.000m khu vực còn lại). Khi dời điểm bán phải báo khảo sát, ký phụ lục hợp đồng và khách hàng tự chịu trách nhiệm pháp lý mặt bằng.",
          sourceRef: "HĐ 2025 (Điều 6.1, 6.4)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.2",
          groupId: 8,
          title: "Độc quyền nguyên liệu và không bán sản phẩm ngoài",
          detail: "Bắt buộc dùng 100% nguyên liệu và bao bì Má Hải. Không đưa nguyên liệu ngoài vào bán, không bán lại nguyên liệu Má Hải cho bên thứ 3, không bán thêm sản phẩm ngoài hay hợp tác thương hiệu bánh mì tương tự khi chưa được đồng ý.",
          sourceRef: "HĐ 2025 (Điều 6.3b, 6.5, 6.6, 6.7, 7.2.2d)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.3",
          groupId: 8,
          title: "Giá bán tối thiểu, đồng phục và sử dụng thương hiệu",
          detail: "Giá bán khuyến nghị tối thiểu 15.000đ mỗi ổ và không bán thấp hơn 15.000đ mỗi ổ. Mặc đúng đồng phục áo, nón, tạp dề khi bán hàng. Không tự chạy quảng cáo riêng hay lấy tên Bánh Mì Má Hải đăng ký kinh doanh.",
          sourceRef: "HĐ 2025 (Điều 4c, 6.2, 6.3a, 6.9a)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.4",
          groupId: 8,
          title: "Bảo mật công thức và quy cách chế biến",
          detail: "Bảo mật toàn bộ tài liệu hướng dẫn, công thức và định lượng trong lẫn sau khi chấm dứt hợp đồng. Không tự biến tấu công thức hoặc phát tán tài liệu ra ngoài.",
          sourceRef: "HĐ 2025 (Điều 5.7, 6.8)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.5",
          groupId: 8,
          title: "Trách nhiệm ATVSTP và ứng xử khi bị kiểm tra",
          detail: "Công ty chịu trách nhiệm chất lượng và hồ sơ pháp lý nguyên liệu cung cấp. Khách hàng chịu trách nhiệm vệ sinh quầy xe, bảo quản đúng chuẩn và không bán thực phẩm quá hạn trong ca. Khi cơ quan chức năng kiểm tra phải hợp tác lịch sự, xuất trình hóa đơn VAT và bộ hồ sơ pháp lý.",
          sourceRef: "Cẩm nang ATVSTP (Mục II.4, II.5), HĐ 2025 (Điều 6.5b)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.6",
          groupId: 8,
          title: "Căn cứ đơn phương chấm dứt hợp đồng ngay lập tức",
          detail: "Tự ý ngưng bán hoặc ngưng đặt hàng từ 30 ngày không có văn bản đồng ý, tái vi phạm hoặc không khắc phục sau 3 lần nhắc nhở, dùng nguyên liệu ngoài, vi phạm bảo mật hoặc tự ý mở điểm khác dùng thương hiệu.",
          sourceRef: "HĐ 2025 (Điều 7.2.2)",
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
      title: "Câu theory-1 (Hotline)",
      detail: "Bổ sung Hotline 0989 481 775 bên cạnh số 0981 051 510.",
      sourceRef: "CS Bảo hành Q4/2026 (Mục 3)",
      needsVerify: false,
      verifyQuestion: ""
    },
    {
      id: "theory-2",
      groupId: 13,
      title: "Câu theory-2 (Đầu mối và phí vận chuyển)",
      detail: "Đổi cụm nhân viên kinh doanh sang đầu mối hỗ trợ vận hành. Đổi cụm miễn ship đơn trên 2 triệu sang nguyên tắc hỗ trợ phí vận chuyển theo mức đơn hàng hiện hành.",
      sourceRef: "QT_PTNQ_001, CS Giao hàng Q4/2026 (Mục 5)",
      needsVerify: false,
      verifyQuestion: ""
    },
    {
      id: "theory-8",
      groupId: 13,
      title: "Câu theory-8 (Chính sách vận chuyển chung)",
      detail: "Chỉnh về nguyên tắc vận chuyển chung toàn quốc, cước từ chành xe về điểm bán do khách hàng tự trả. Bỏ danh sách 14 phường xã và lịch giao đại lý cục bộ.",
      sourceRef: "CS Giao hàng Q4/2026 (Mục 5)",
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
