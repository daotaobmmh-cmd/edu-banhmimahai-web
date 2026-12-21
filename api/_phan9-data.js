const PHAN9_REVIEW_DATA = {
  version: "2026-12-21-v2",
  title: "Góp Ý Nội Dung Phần 9 — Chính Sách & Quy Định",
  liveQuizUrl: "https://daotao.banhmimahai.vn/nhuongquyen/",
  meetingDate: "22/12/2026",
  evergreenKeep: "Chỉ đưa quy định, chính sách và quy trình đã ban hành chính thức (Hợp đồng mẫu 2025, 4 PDF Chính sách Q4/2026 & CTKM, Cẩm nang ATVSTP 27/11/2026, Quy trình QT_PTNQ_001) viết theo góc nhìn khách hàng.",
  evergreenExclude: "Không đưa bảng giá lẻ biến động (in đổi giá decal, thùng xốp), địa giới hoặc lịch giao cục bộ (14 phường/xã, lịch đại lý Thủ Đức & Quận 7), CTKM hết hạn 31/12/2026, chính sách riêng cho KHHH lâu năm, quy trình hậu trường CMS chưa ban hành và SLA nội bộ (2h / 10h).",
  scopes: [
    { id: "all", label: "Tất cả 8 nhóm (30 đầu mục + 3 câu cũ)", shortLabel: "Tất cả 8 nhóm & 3 câu cũ", desc: "Rà toàn diện 30 đầu mục bám văn bản chính thức và 3 câu cũ cần chỉnh sửa." },
    { id: "verify_only", label: "Chỉ 5 điểm cần xác nhận thực tế", shortLabel: "5 điểm cần xác nhận", desc: "Ưu tiên chốt nhanh 5 mục đang lệch giữa Hợp đồng, PDF chính sách và Sổ tay đề web." },
    { id: "g1_3", label: "Nhóm 1–3: Đặt hàng, Phí ship, Kiểm hàng & VAT", shortLabel: "Nhóm 1–3 (11 mục)", desc: "Đặt hàng T+1, thanh toán NVL, phí giao hàng, chành xe, video mở thùng và hóa đơn VAT." },
    { id: "g4_6", label: "Nhóm 4–6: Đầu mối CSKH, Nhận xe & Bảo hành", shortLabel: "Nhóm 4–6 (8 mục)", desc: "Nhóm Zalo bàn giao, Hotline chính thức, nhận xe ban đầu và bảo hành xe lắp ráp." },
    { id: "g7_8", label: "Nhóm 7–8: Hoàn cọc, Thu hồi xe & Hợp đồng", shortLabel: "Nhóm 7–8 (11 mục)", desc: "Hoàn cọc 72h, thu hồi xe 60 ngày, sang nhượng, cự ly bảo vệ, độc quyền và ATVSTP." },
    { id: "legacy_only", label: "3 câu cũ trên web hiện hành cần chỉnh", shortLabel: "3 câu cũ cần chỉnh", desc: "Rà sửa nhanh theory-1, theory-2 và theory-8 cho khớp quy định mới." }
  ],
  groups: [
    {
      id: 1,
      title: "Đặt hàng, Thanh toán NVL & Thay đổi Bảng giá / Lịch giao",
      items: [
        {
          id: "1.1",
          groupId: 1,
          title: "Đặt hàng trước tối thiểu 1 ngày (T+1) & Mốc chốt đơn",
          detail: "Không giao hàng trong ngày, giao sớm nhất từ ngày hôm sau (T+1) kể từ ngày đặt; đơn đặt sau mốc chốt chuyển sang ngày làm việc kế tiếp.",
          sourceRef: "Chính sách Giao hàng NVL Q4/2026 (Mục 5, Trang 8) · Hợp đồng mẫu 2025 (Điều 3a)",
          needsVerify: true,
          verifyQuestion: "Chốt mốc giờ công bố thống nhất cho khách hàng là trước 12h00 (Hợp đồng Điều 3a) hay trước 16h30 T2–T6 / 11h30 T7 (theo vận hành hiện hành & QĐ 0926)?"
        },
        {
          id: "1.2",
          groupId: 1,
          title: "Thanh toán trước khi nhận hàng & Hình thức thanh toán",
          detail: "Nguyên vật liệu áp dụng nguyên tắc thanh toán trước khi nhận hàng. Chuyển khoản áp dụng cho cả TP.HCM và các tỉnh (nhận đủ tiền mới lên đơn giao ngày hôm sau); hình thức tiền mặt khi nhận hàng chỉ áp dụng tại TP.HCM.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 2.2a, 2.2b)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.3",
          groupId: 1,
          title: "Ủy quyền người nhận hàng (khi thanh toán tiền mặt tại TP.HCM)",
          detail: "Trường hợp khách hàng tại TP.HCM không trực tiếp nhận hàng được thì người được ủy quyền lấy hàng có trách nhiệm kiểm tra và thanh toán tiền hàng; nếu không thanh toán được, nhân viên giao hàng sẽ mang hàng về lại kho Công ty.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 2.2b)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.4",
          groupId: 1,
          title: "Thời hạn báo trước khi đổi giá bán NVL hoặc lịch đặt/giao hàng",
          detail: "Khi Công ty điều chỉnh tăng/giảm giá bán nguyên vật liệu sẽ thông báo chính thức bằng văn bản trước ít nhất 7 ngày làm việc; khi thay đổi thời gian đặt và giao hàng sẽ thông báo bằng văn bản trước tối thiểu 3 ngày làm việc.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 1.3b, Điều 3b, Điều 5.3)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 2,
      title: "Phí giao hàng, Đóng gói thùng xốp, Chành xe & Đơn tặng",
      items: [
        {
          id: "2.1",
          groupId: 2,
          title: "Nguyên tắc tính phí giao hàng & phí đóng gói thùng xốp",
          detail: "Biểu phí vận chuyển và đóng gói thùng xốp áp dụng theo từng khu vực nhận hàng (TP.HCM nội thành/ngoại thành, tỉnh miền Nam–Trung, miền Bắc) và theo mức giá trị đơn hàng trong Chính sách giao hàng nguyên vật liệu hiện hành (không khóa đơn giá lẻ lên đề thi chung).",
          sourceRef: "Chính sách Giao hàng NVL Q4/2026 (Mục 5, Trang 8–10)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "2.2",
          groupId: 2,
          title: "Phân định cước vận chuyển chành xe / xe buýt",
          detail: "Chính sách hỗ trợ phí vận chuyển của Công ty tính cho chặng từ kho ra chành xe hoặc xe buýt; cước vận chuyển từ chành xe hoặc xe buýt về điểm bán do khách hàng tự thanh toán trực tiếp cho nhà xe khi nhận hàng.",
          sourceRef: "Chính sách Giao hàng NVL Q4/2026 (Mục 5, Trang 9)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "2.3",
          groupId: 2,
          title: "Phí giao hàng & thùng xốp với đơn nguyên vật liệu tặng kèm",
          detail: "Các đơn hàng nguyên vật liệu tặng kèm theo chương trình khuyến mãi vẫn áp dụng chi phí giao hàng và chi phí thùng xốp phát sinh theo Chính sách bán hàng hiện hành (nếu có).",
          sourceRef: "Quyết định 05/2026/QĐ-PTNQ & 06/2026/QĐ-PTNQ (26/09/2026)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 3,
      title: "Kiểm tra hàng hóa, Hóa đơn VAT & Hồ sơ nguồn gốc",
      items: [
        {
          id: "3.1",
          groupId: 3,
          title: "Quay video mở thùng liền mạch khi nhận nguyên vật liệu",
          detail: "Khi nhận hàng phải quay video liền mạch từ lúc thùng còn nguyên băng keo đến khi đếm và kiểm tra xong cảm quan từng món (chả cá còn lạnh, bao nguyên vẹn, chai xốt/tương kín tem, túi/khăn/tăm khô ráo) để làm căn cứ đổi trả 100% (biên soạn né trùng ý đã có ở practice-6 và practice-9).",
          sourceRef: "Cẩm nang tóm tắt ATVSTP cho KHNQ (27/11/2026, Mục II.1)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.2",
          groupId: 3,
          title: "Xử lý khi phát hiện nguyên vật liệu có dấu hiệu bất thường",
          detail: "Khi thấy nguyên liệu có dấu hiệu bất thường không nên chủ quan dùng tạm, giữ nguyên mẫu bảo quản lạnh đúng cách để Công ty đối chiếu đổi trả và báo ngay qua Zalo OA Bánh Mì Má Hải hoặc Hotline 0989 481 775.",
          sourceRef: "Cẩm nang tóm tắt ATVSTP cho KHNQ (27/11/2026, Mục II.1 & II.5)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.3",
          groupId: 3,
          title: "Quy định xuất hóa đơn VAT 100% cho mọi đơn hàng",
          detail: "Công ty xuất đầy đủ 100% hóa đơn VAT cho mọi đơn hàng nguyên vật liệu theo đúng quy định của pháp luật về thuế.",
          sourceRef: "Cẩm nang tóm tắt ATVSTP cho KHNQ (27/11/2026, Mục I.5) · Sale_Policy_V1 (Chương II, Mục 9)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.4",
          groupId: 3,
          title: "Sử dụng hóa đơn VAT & Bộ hồ sơ pháp lý khi cơ quan chức năng kiểm tra",
          detail: "Hóa đơn VAT nhập hàng kết hợp Bộ hồ sơ pháp lý nguyên liệu do Công ty cung cấp (GCN ATTP, Bản Tự công bố, Phiếu kiểm nghiệm) là căn cứ chứng minh nguồn gốc nguyên liệu hợp pháp khi cơ quan chức năng kiểm tra điểm bán.",
          sourceRef: "Cẩm nang tóm tắt ATVSTP cho KHNQ (27/11/2026, Mục I.5 & II.5)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 4,
      title: "Đầu mối bàn giao vận hành & Hotline chính thức",
      items: [
        {
          id: "4.1",
          groupId: 4,
          title: "Nhóm Zalo bàn giao vận hành sau khi ký hợp đồng",
          detail: "Sau khi ký hợp đồng, khách hàng được đưa vào nhóm Zalo bàn giao cùng bộ phận Phát triển khách hàng hiện hữu, Quản lý đơn hàng và Trung tâm Chăm sóc khách hàng để nhận tài liệu đào tạo, chính sách đặt–giao hàng và hỗ trợ xuyên suốt khi vận hành.",
          sourceRef: "Quy trình Tiếp nhận KHNQ QT_PTNQ_001 (Bước B6, 13/01/2026)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "4.2",
          groupId: 4,
          title: "Hai số Hotline chính thức tiếp nhận hỗ trợ & bảo hành",
          detail: "0989 481 775 (quản lý đơn hàng, phát triển khách hàng hiện hữu và tiếp nhận bảo hành) và 0981 051 510 (Trung tâm Chăm sóc và Chính sách khách hàng), song song kênh Zalo OA Bánh Mì Má Hải.",
          sourceRef: "Chính sách Bảo hành Q4/2026 (Mục 3, Trang 5) · Cẩm nang ATVSTP (Mục II.1)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 5,
      title: "Thanh toán gói hợp tác & Vận chuyển nhận xe ban đầu",
      items: [
        {
          id: "5.1",
          groupId: 5,
          title: "Tiến độ thanh toán gói hợp tác (2 lần & hạn 30 ngày)",
          detail: "Thanh toán Lần 1 ngay sau khi ký hợp đồng; số tiền còn lại thanh toán đủ trước 2 ngày giao thiết bị (hoặc thanh toán trực tiếp cho đơn vị giao hàng do Công ty chỉ định) và chậm nhất trong vòng 30 ngày kể từ ngày thanh toán Lần 1.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 2.1c)",
          needsVerify: true,
          verifyQuestion: "Thực tế hiện nay còn áp dụng phương thức thanh toán phần còn lại qua đơn vị giao hàng (COD xe), hay yêu cầu chuyển khoản đủ 100% trước khi xuất xe?"
        },
        {
          id: "5.2",
          groupId: 5,
          title: "Ba hình thức vận chuyển xe & Bộ nhận diện ban đầu",
          detail: "Xe chưa lắp ráp và Gói bộ nhận diện được miễn phí vận chuyển tận nhà qua đơn vị vận chuyển Công ty chỉ định. Nếu chọn xe lắp ráp sẵn hoặc tự chỉ định đơn vị vận chuyển ngoài thì Công ty chỉ hỗ trợ một phần theo chính sách hiện hành, phần chi phí vượt mức khách hàng tự thanh toán.",
          sourceRef: "Chính sách Vận chuyển gói hợp tác Q4/2026 (Mục 2, Trang 4)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.3",
          groupId: 5,
          title: "Quyền lợi khi tự đến kho Công ty nhận xe",
          detail: "Khách hàng tự đến kho Công ty nhận xe (chưa lắp ráp hoặc đã lắp ráp sẵn) được hỗ trợ một khoản giảm trừ trực tiếp vào đơn hàng nguyên vật liệu đầu tiên; chính sách hỗ trợ này không áp dụng cho gói chỉ có bộ nhận diện.",
          sourceRef: "Chính sách Vận chuyển gói hợp tác Q4/2026 (Mục 2, Trang 4)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 6,
      title: "Bảo hành xe lắp ráp & Giữ nguyên cấu trúc nhận diện",
      items: [
        {
          id: "6.1",
          groupId: 6,
          title: "Điều kiện bắt buộc để được bảo hành xe bánh mì lắp ráp",
          detail: "Bắt buộc quay video liền mạch quá trình khui kiện và lắp ráp xe (không chỉnh sửa, cắt ghép) kèm thông tin mua hàng hoặc hợp đồng nhượng quyền. Không hỗ trợ bảo hành nếu không có video khui kiện hoặc hư hỏng do sử dụng không đúng cách.",
          sourceRef: "Chính sách Bảo hành xe lắp ráp Q4/2026 (Mục 3, Trang 4–5)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.2",
          groupId: 6,
          title: "Phân nhóm thời hạn bảo hành (3 ngày vs 3 tháng) & Đổi xe mới",
          detail: "Lỗi khi nhận hàng từ nhà sản xuất / vận chuyển (bể kính, cong vênh khung xe, lỗi decal dán ngược hoặc bung keo) cần báo trong 3 ngày; lỗi bộ phận khi sử dụng (hư/bể cao su bánh xe, bung/rớt/thiếu ốc) bảo hành trong 3 tháng. Nhận hàng phát hiện trên 5 bộ phận lỗi không khắc phục nhanh được tại địa phương sẽ được hỗ trợ đổi xe mới.",
          sourceRef: "Chính sách Bảo hành xe lắp ráp Q4/2026 (Mục 3, Trang 5–6)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.3",
          groupId: 6,
          title: "Mua thêm dụng cụ & Giữ nguyên cấu trúc, giao diện xe",
          detail: "Khách hàng có thể mua thêm trang thiết bị, dụng cụ phục vụ bán hàng nhưng phải báo trước cho Công ty biết và không được làm thay đổi hình thái, cấu trúc hay giao diện nhận diện của xe bánh mì Má Hải.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 6.9b)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 7,
      title: "Hoàn cọc 72h, Thu hồi xe 60 ngày, Sang nhượng & Thời hạn hợp đồng",
      items: [
        {
          id: "7.1",
          groupId: 7,
          title: "Điều kiện hoàn cọc Lần 1 trong 72 giờ",
          detail: "Công ty chỉ hoàn trả khoản thanh toán Lần 1 trong thời gian 72 giờ kể từ lúc ký hợp đồng và trước khi xuất xe. Khi Công ty đã xuất xe thì không hỗ trợ hoàn trả khoản thanh toán Lần 1 trong mọi trường hợp.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 2.1c)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.2",
          groupId: 7,
          title: "Điều kiện thu hồi xe lắp ráp trong 60 ngày (6 tiêu chuẩn hiện trạng)",
          detail: "Chỉ áp dụng cho đúng người đứng tên hợp đồng, trong vòng 60 ngày kể từ ngày ký, với mẫu xe lắp ráp và bộ công cụ dụng cụ. Phải đủ 6 điều kiện hiện trạng (không bể kính, không mất/hư bánh xe, không móp/trầy xước nhiều, đủ ốc vít linh kiện, còn thùng giấy ban đầu và đủ bộ CCDC); thiếu bất kỳ điều kiện nào Công ty có thể từ chối thu hồi.",
          sourceRef: "Chính sách Thu hồi xe Q4/2026 (Mục 7, Trang 11–12)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.3",
          groupId: 7,
          title: "Quy trình 2 bước gửi trả xe thu hồi & Thời hạn hoàn tiền",
          detail: "Bước 1 khách hàng gửi ảnh/video hiện trạng để Công ty đánh giá trực tuyến và báo giá thu hồi; Bước 2 nếu đồng ý, khách hàng tự tháo rời đóng vào thùng giấy ban đầu, quay video toàn bộ quá trình đóng gói và tự thanh toán phí vận chuyển xe về Công ty. Công ty đối chiếu nghiệm thu đạt và hoàn tiền trong vòng 7 ngày.",
          sourceRef: "Chính sách Thu hồi xe Q4/2026 (Mục 7, Trang 12)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.4",
          groupId: 7,
          title: "Quy định chuyển nhượng (sang nhượng) hợp đồng",
          detail: "Không được tự ý chuyển nhượng hợp đồng hoặc quyền sử dụng nhãn hiệu Má Hải cho chủ thể khác. Việc sang nhượng chỉ được phép khi có văn bản đồng ý của Công ty và khách hàng thanh toán phí chuyển nhượng theo chính sách hiện hành tại thời điểm sang nhượng.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 9.1, 9.2)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.5",
          groupId: 7,
          title: "Thời hạn 2 năm, Gia hạn miễn phí tái ký & Thu hồi bộ nhận diện",
          detail: "Hợp đồng có thời hạn 2 năm kể từ ngày ký; khi đủ điều kiện gia hạn/tái ký Công ty không thu phí tái ký. Khi hết hạn không gia hạn hoặc bị chấm dứt do vi phạm, khách hàng bắt buộc tháo gỡ, ngưng dùng bộ nhận diện và Công ty tiến hành thu hồi bộ nhận diện thương hiệu Má Hải.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 7.1, 7.2.2, 8.1, 8.2, 11.2)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 8,
      title: "Khoảng cách bảo vệ, Độc quyền, Giá bán, Bảo mật, ATVSTP & Chấm dứt hợp đồng",
      items: [
        {
          id: "8.1",
          groupId: 8,
          title: "Khoảng cách bảo vệ điểm bán & Quy định dời địa điểm",
          detail: "Điểm bán được bảo vệ khoảng cách tối thiểu trên cùng một con đường, cùng chiều đường tùy khu vực theo khảo sát của Công ty (Hợp đồng 2025 ghi 300m đô thị đặc biệt, 500m loại I–II, 750m loại III–IV, 1.000m khu vực còn lại). Khi muốn dời điểm bán phải báo trước để Công ty khảo sát xác nhận và ký phụ lục hợp đồng; khách hàng tự chịu trách nhiệm pháp lý về mặt bằng.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 6.1, 6.4.1, 6.4.2)",
          needsVerify: true,
          verifyQuestion: "Bản Hợp đồng mẫu 2026 (nếu có) có đổi mốc cự ly bảo vệ không? Và lên đề thi khách hàng chỉ cần hỏi nguyên tắc bảo vệ cự ly + báo trước khi dời điểm, không bắt thuộc bảng phân loại đô thị I–IV đúng không?"
        },
        {
          id: "8.2",
          groupId: 8,
          title: "Độc quyền nguyên vật liệu, bao bì & Không bán sản phẩm ngoài",
          detail: "Phải mua và sử dụng 100% nguyên liệu, bao bì gắn nhãn hiệu Má Hải do Công ty hoặc nhà phân phối chỉ định cung cấp; không đưa nguyên liệu ngoài vào bán, không tự cung cấp lại nguyên liệu Má Hải cho bên thứ 3, và không bán sản phẩm khác hoặc hợp tác thương hiệu bánh mì trùng lặp khi chưa được Công ty đồng ý.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 6.3b, 6.5, 6.6, 6.7, 7.2.2d)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.3",
          groupId: 8,
          title: "Quy định giá bán tối thiểu, Đồng phục & Sử dụng thương hiệu",
          detail: "Tuân thủ quy định giá bán khuyến nghị tối thiểu (Hợp đồng Điều 4c ghi không thấp hơn 15.000đ/ổ), mặc đúng đồng phục (áo, nón, tạp dề) khi bán hàng, không tự ý chạy quảng cáo riêng và không lấy cụm từ Bánh Mì Má Hải (hoặc biến thể gây nhầm lẫn) để đặt tên thương mại hay đăng ký kinh doanh.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 4c, 6.2, 6.3a, 6.9a)",
          needsVerify: true,
          verifyQuestion: "Hợp đồng Điều 4c ghi 'giá khuyến nghị tối thiểu, không thấp hơn 15.000đ/ổ', trong khi Sổ tay đề web hiện hành gọi 15.000đ là mức gợi ý (không gọi giá sàn bắt buộc). Chốt 1 cách diễn đạt thống nhất để khớp cả web cũ lẫn Phần 9?"
        },
        {
          id: "8.4",
          groupId: 8,
          title: "Cam kết bảo mật công thức & Tuân thủ quy cách chế biến",
          detail: "Bảo mật toàn bộ tài liệu hướng dẫn, bí quyết, công thức và định lượng trong suốt lẫn sau khi chấm dứt hợp đồng; không tự ý biến tấu công thức hoặc phát tán tài liệu nội bộ ra ngoài.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 5.7, 6.8a, 6.8b, 6.8c)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.5",
          groupId: 8,
          title: "Phân định trách nhiệm ATVSTP & Ứng xử khi cơ quan chức năng kiểm tra",
          detail: "Công ty chịu trách nhiệm chất lượng và hồ sơ pháp lý nguyên liệu cung cấp; khách hàng chịu trách nhiệm vệ sinh cá nhân, quầy xe, bảo quản nguyên liệu đúng chuẩn, không bán lại thực phẩm hết hạn trong ca và phải hợp tác lịch sự, xuất trình đủ hóa đơn VAT + bộ hồ sơ pháp lý khi cơ quan chức năng kiểm tra (không cự cãi hay bỏ chạy).",
          sourceRef: "Cẩm nang tóm tắt ATVSTP cho KHNQ (27/11/2026, Mục II.4 & II.5) · Hợp đồng mẫu 2025 (Điều 6.5b)",
          needsVerify: true,
          verifyQuestion: "Cẩm nang ATVSTP ghi quy tắc 'hết giờ — bỏ đi', còn Sổ tay đề /nhuongquyen/ v2.1 (Mục 8.4) quy định diễn đạt là 'ngưng bán cho khách, phần còn dùng được mang về nhà ăn'. Chốt theo cách diễn đạt mềm trên web cho thống nhất?"
        },
        {
          id: "8.6",
          groupId: 8,
          title: "Các căn cứ Công ty đơn phương chấm dứt hợp đồng ngay lập tức",
          detail: "Tự ý ngưng bán hoặc ngưng đặt hàng từ 30 ngày trở lên không có văn bản đồng ý, không khắc phục hoặc tái vi phạm từ 3 lần trở lên sau khi đã nhắc nhở, dùng nguyên liệu ngoài, tự cung cấp nguyên liệu cho bên thứ 3, vi phạm bảo mật hoặc tự ý dùng thương hiệu ở địa điểm khác đều là căn cứ Công ty đơn phương chấm dứt hợp đồng ngay lập tức.",
          sourceRef: "Hợp đồng mẫu 2025 (Điều 7.2.2)",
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
      title: "Câu cũ theory-1 (Hotline)",
      detail: "Bổ sung đủ Hotline 0989 481 775 bên cạnh 0981 051 510.",
      sourceRef: "Chính sách Bảo hành xe lắp ráp Q4/2026 (Mục 3, Trang 5)",
      needsVerify: false,
      verifyQuestion: ""
    },
    {
      id: "theory-2",
      groupId: 13,
      title: "Câu cũ theory-2 (Đầu mối & Miễn phí ship)",
      detail: "Đổi nhân viên kinh doanh sang đầu mối hỗ trợ vận hành và đổi miễn ship đơn trên 2 triệu sang nguyên tắc hỗ trợ phí vận chuyển theo mức đơn hàng hiện hành.",
      sourceRef: "Quy trình QT_PTNQ_001 (Bước B6) · Chính sách Giao hàng NVL Q4/2026 (Mục 5)",
      needsVerify: false,
      verifyQuestion: ""
    },
    {
      id: "theory-8",
      groupId: 13,
      title: "Câu cũ theory-8 (Chính sách vận chuyển chung)",
      detail: "Chỉnh về nguyên tắc vận chuyển chung toàn quốc (ngưỡng miễn phí theo khu vực, cước từ chành xe/xe buýt về điểm bán khách hàng tự trả), bỏ danh sách 14 phường/xã và lịch đại lý cục bộ.",
      sourceRef: "Chính sách Giao hàng NVL Q4/2026 (Mục 5, Trang 8–10)",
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
