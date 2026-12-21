const PHAN9_REVIEW_DATA = {
  version: "2026-12-21-v5",
  title: "Góp Ý Nội Dung Phần 9: Chính Sách và Quy Định",
  liveQuizUrl: "https://daotao.banhmimahai.vn/nhuongquyen/",
  meetingDate: "22/12/2026",
  evergreenKeep: "Quy định, chính sách và quy trình đã ban hành chính thức.",
  evergreenExclude: "Bảng giá lẻ biến động, lịch giao cục bộ, khuyến mãi ngắn hạn, quy trình nội bộ chưa ban hành.",
  scopes: [
    { id: "all", label: "Tất cả 8 nhóm (30 mục và 3 câu cũ)", shortLabel: "Tất cả 8 nhóm và 3 câu cũ", desc: "Rà toàn bộ 30 mục quy định và 3 câu cũ." },
    { id: "g1_3", label: "Nhóm 1 đến 3: Đặt hàng, tiền ship, kiểm hàng và hóa đơn", shortLabel: "Nhóm 1 đến 3 (11 mục)", desc: "Đặt hàng, trả tiền, tiền ship, mở thùng kiểm hàng và hóa đơn." },
    { id: "g4_6", label: "Nhóm 4 đến 6: Hỗ trợ, nhận xe và bảo hành xe", shortLabel: "Nhóm 4 đến 6 (8 mục)", desc: "Nhóm Zalo hỗ trợ, số điện thoại, nhận xe và bảo hành xe." },
    { id: "g7_8", label: "Nhóm 7 đến 8: Hoàn cọc, trả xe, sang nhượng và quy định bán hàng", shortLabel: "Nhóm 7 đến 8 (11 mục)", desc: "Hoàn cọc, trả xe 60 ngày, sang xe, khoảng cách và vệ sinh." },
    { id: "legacy_only", label: "3 câu cũ trên web hiện hành cần chỉnh", shortLabel: "3 câu cũ cần chỉnh", desc: "Chỉnh câu theory-1, theory-2 và theory-8 cho khớp quy định." }
  ],
  groups: [
    {
      id: 1,
      title: "Đặt hàng, trả tiền nguyên liệu và đổi giá, đổi lịch giao",
      items: [
        {
          id: "1.1",
          groupId: 1,
          title: "Đặt hàng trước 1 ngày và giờ chốt đơn",
          detail: "Má Hải không giao hàng trong ngày, đặt hôm nay thì sớm nhất ngày mai giao. Giờ nhận đơn từ Thứ 2 đến Thứ 6 trước 16h30, Thứ 7 trước 11h30, Chủ nhật nghỉ. Đặt trễ hơn giờ này sẽ dời sang ngày làm việc hôm sau.",
          sourceRef: "CS Giao hàng Q4/2026 (Mục 5), QĐ 0926/QĐ-PTKHHH",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.2",
          groupId: 1,
          title: "Trả tiền trước khi nhận hàng",
          detail: "Anh chị ở TP.HCM hay ở tỉnh đều chuyển khoản trước khi giao, nhận đủ tiền thì Má Hải mới lên đơn giao ngày hôm sau. Trả tiền mặt lúc nhận hàng chỉ áp dụng ở TP.HCM.",
          sourceRef: "HĐ 2025 (Điều 2.2a, 2.2b)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.3",
          groupId: 1,
          title: "Nhờ người nhận hàng giúp khi trả tiền mặt ở TP.HCM",
          detail: "Nếu anh chị bận không tự nhận được, người nhận giúp cần kiểm hàng và trả đủ tiền cho người giao. Nếu người nhận giúp không trả được tiền, người giao sẽ mang hàng về lại kho.",
          sourceRef: "HĐ 2025 (Điều 2.2b)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "1.4",
          groupId: 1,
          title: "Báo trước khi đổi giá hoặc đổi lịch giao",
          detail: "Khi thay đổi giá bán nguyên liệu, Má Hải sẽ gửi thông báo chính thức trước ít nhất 7 ngày làm việc. Khi đổi giờ đặt hoặc lịch giao hàng, Má Hải báo trước ít nhất 3 ngày làm việc.",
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
          title: "Cách tính phí giao hàng và tiền thùng xốp",
          detail: "Tiền ship và tiền thùng xốp được tính tùy khu vực nhận hàng (TP.HCM, tỉnh miền Nam, miền Trung hay miền Bắc) và tùy tổng tiền đơn hàng theo mức quy định hiện hành.",
          sourceRef: "CS Giao hàng Q4/2026 (Mục 5)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "2.2",
          groupId: 2,
          title: "Tiền cước gửi chành xe hoặc xe buýt",
          detail: "Má Hải chỉ hỗ trợ tiền vận chuyển từ kho ra tới chành xe hoặc bến xe buýt. Tiền cước nhà xe chở từ chành về tận nhà hay chỗ bán do anh chị tự trả cho nhà xe khi nhận hàng.",
          sourceRef: "CS Giao hàng Q4/2026 (Mục 5)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "2.3",
          groupId: 2,
          title: "Phí giao hàng với đơn nguyên liệu được tặng",
          detail: "Khi nhận đơn nguyên liệu tặng kèm theo chương trình khuyến mãi, anh chị vẫn có thể phải trả tiền ship và tiền thùng xốp theo quy định hiện hành nếu có phát sinh.",
          sourceRef: "QĐ 05 và 06/2026/QĐ-PTNQ",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 3,
      title: "Kiểm hàng, hóa đơn đỏ và giấy tờ nguồn gốc",
      items: [
        {
          id: "3.1",
          groupId: 3,
          title: "Quay phim liền mạch lúc mở thùng hàng",
          detail: "Lúc nhận hàng, anh chị cần quay một đoạn phim liền mạch từ khi thùng còn nguyên băng keo cho tới lúc đếm và kiểm tra xong từng món. Đoạn phim này là bằng chứng để Má Hải đổi trả đủ 100% nếu hàng thiếu hoặc hư.",
          sourceRef: "Cẩm nang ATVSTP (Mục II.1)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.2",
          groupId: 3,
          title: "Cách làm khi thấy nguyên liệu có dấu hiệu lạ",
          detail: "Thấy chả cá, nước xốt hay nguyên liệu có dấu hiệu lạ thì tuyệt đối không đem bán tạm. Anh chị giữ nguyên bịch để trong tủ lạnh làm mẫu đối chiếu và báo ngay qua Zalo OA hoặc gọi 0989 481 775.",
          sourceRef: "Cẩm nang ATVSTP (Mục II.1, II.5)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.3",
          groupId: 3,
          title: "Xuất hóa đơn VAT cho mọi đơn hàng",
          detail: "Mọi đơn mua nguyên liệu của Má Hải đều được xuất đầy đủ hóa đơn VAT theo đúng quy định của Nhà nước.",
          sourceRef: "Cẩm nang ATVSTP (Mục I.5), Sale_Policy_V1",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "3.4",
          groupId: 3,
          title: "Giấy tờ cần đưa ra khi đoàn kiểm tra ghé xe",
          detail: "Khi cơ quan chức năng tới kiểm tra, anh chị đưa hóa đơn mua hàng kèm bộ giấy tờ của Má Hải (giấy an toàn thực phẩm, bản tự công bố, phiếu kiểm nghiệm) để chứng minh nguyên liệu có nguồn gốc rõ ràng.",
          sourceRef: "Cẩm nang ATVSTP (Mục I.5, II.5)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 4,
      title: "Đầu mối hỗ trợ và số điện thoại chính thức",
      items: [
        {
          id: "4.1",
          groupId: 4,
          title: "Nhóm Zalo hỗ trợ sau khi ký hợp đồng",
          detail: "Ký hợp đồng xong, anh chị được mời vào nhóm Zalo chung với các bạn chăm sóc khách hàng và quản lý đơn hàng của Má Hải để nhận tài liệu học, lịch giao hàng và nhờ hỗ trợ suốt thời gian bán.",
          sourceRef: "QT_PTNQ_001 (Bước B6)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "4.2",
          groupId: 4,
          title: "Hai số điện thoại chính thức và Zalo OA",
          detail: "Cần đặt hàng, hỏi đơn hay bảo hành xe thì gọi 0989 481 775. Cần chăm sóc hoặc hỏi về chính sách thì gọi 0981 051 510, hoặc nhắn trực tiếp vào Zalo OA Bánh Mì Má Hải.",
          sourceRef: "CS Bảo hành Q4/2026 (Mục 3), ATVSTP (Mục II.1)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 5,
      title: "Trả tiền hợp đồng và cách nhận xe ban đầu",
      items: [
        {
          id: "5.1",
          groupId: 5,
          title: "Chia 2 đợt trả tiền mua xe trong 30 ngày",
          detail: "Anh chị đặt cọc Đợt 1 ngay lúc ký hợp đồng. Số tiền còn lại trả đủ trước ngày giao xe 2 ngày hoặc trả cho bên giao hàng do Má Hải chỉ định, chậm nhất trong vòng 30 ngày từ lúc đóng Đợt 1.",
          sourceRef: "HĐ 2025 (Điều 2.1c)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.2",
          groupId: 5,
          title: "Ba cách gửi xe và bộ đồ nhận diện về nhà",
          detail: "Xe đóng thùng chưa lắp và gói chỉ lấy bộ nhận diện được Má Hải miễn phí gửi tận nhà theo bên giao hàng của công ty. Nếu chọn xe đã lắp sẵn hoặc tự thuê nhà xe ngoài, Má Hải chỉ hỗ trợ một phần tiền ship, phần dư ra anh chị tự trả.",
          sourceRef: "CS Vận chuyển gói hợp tác Q4/2026 (Mục 2)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.3",
          groupId: 5,
          title: "Tự chạy qua kho Má Hải lấy xe",
          detail: "Nếu anh chị tự đến kho Má Hải lấy xe (xe đóng thùng hay xe lắp sẵn đều được), Má Hải hỗ trợ một khoản tiền trừ thẳng vào đơn mua nguyên liệu đầu tiên. Khoản này không áp dụng cho gói chỉ lấy bộ nhận diện.",
          sourceRef: "CS Vận chuyển gói hợp tác Q4/2026 (Mục 2)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 6,
      title: "Bảo hành xe và giữ nguyên hình ảnh xe",
      items: [
        {
          id: "6.1",
          groupId: 6,
          title: "Điều kiện bắt buộc để được bảo hành xe",
          detail: "Lúc nhận xe phải quay phim liền mạch cảnh khui thùng và lắp xe, không cắt ghép, kèm thông tin hợp đồng mua xe. Nếu không có đoạn phim này hoặc xe hư do dùng sai cách thì không được bảo hành.",
          sourceRef: "CS Bảo hành Q4/2026 (Mục 3)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.2",
          groupId: 6,
          title: "Hạn bảo hành 3 ngày, 3 tháng và trường hợp đổi xe mới",
          detail: "Xe vừa nhận bị bể kính, cong khung hay lỗi decal thì báo trong vòng 3 ngày. Bánh xe hư cao su hay rớt ốc, thiếu ốc khi dùng được bảo hành trong 3 tháng. Nếu lúc nhận phát hiện trên 5 chỗ lỗi nặng không sửa nhanh được thì Má Hải hỗ trợ đổi xe mới.",
          sourceRef: "CS Bảo hành Q4/2026 (Mục 3)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.3",
          groupId: 6,
          title: "Mua thêm đồ bán hàng và giữ nguyên kiểu dáng xe",
          detail: "Anh chị có thể tự mua thêm đồ dùng phục vụ bán hàng nhưng cần báo trước cho Má Hải biết, và không được tự ý sửa lại kiểu dáng, kết cấu hay màu sắc nhận diện của xe bánh mì Má Hải.",
          sourceRef: "HĐ 2025 (Điều 6.9b)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 7,
      title: "Hoàn tiền cọc, trả lại xe, sang nhượng và thời hạn hợp đồng",
      items: [
        {
          id: "7.1",
          groupId: 7,
          title: "Hoàn tiền cọc Đợt 1 trong vòng 72 giờ",
          detail: "Má Hải chỉ trả lại tiền cọc Đợt 1 trong vòng 72 giờ từ lúc ký hợp đồng và khi xe chưa xuất kho. Một khi xe đã xuất kho rồi thì không hoàn tiền cọc trong mọi trường hợp.",
          sourceRef: "HĐ 2025 (Điều 2.1c)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.2",
          groupId: 7,
          title: "Trả lại xe trong 60 ngày và 6 điều kiện cần giữ",
          detail: "Chỉ người đứng tên trên hợp đồng mới được làm thủ tục trả xe trong vòng 60 ngày cho xe lắp ráp và bộ dụng cụ. Xe trả phải giữ đủ 6 điều kiện gồm còn thùng giấy lúc đầu, không bể kính, đủ bánh xe, không móp trầy nặng, đủ ốc vít và đủ bộ dụng cụ.",
          sourceRef: "CS Thu hồi xe Q4/2026 (Mục 7)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.3",
          groupId: 7,
          title: "Hai bước gửi xe về kho và nhận tiền hoàn",
          detail: "Trước hết anh chị chụp hình và quay phim tình trạng xe gửi Má Hải xem và báo mức tiền thu hồi. Nếu đồng ý, anh chị tự tháo xe bỏ vào thùng giấy cũ, quay phim lúc đóng gói và tự trả tiền gửi xe về kho. Kho nhận kiểm tra đúng tình trạng thì hoàn tiền trong vòng 7 ngày.",
          sourceRef: "CS Thu hồi xe Q4/2026 (Mục 7)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.4",
          groupId: 7,
          title: "Sang lại xe và hợp đồng cho người khác",
          detail: "Anh chị không được tự ý sang xe hay cho người khác đứng tên bán thương hiệu Má Hải. Muốn sang nhượng phải có giấy đồng ý của Má Hải và đóng phí chuyển nhượng theo quy định hiện hành.",
          sourceRef: "HĐ 2025 (Điều 9.1, 9.2)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "7.5",
          groupId: 7,
          title: "Hợp đồng 2 năm, ký tiếp miễn phí và trả bộ nhận diện khi nghỉ",
          detail: "Hợp đồng có thời hạn 2 năm, nếu bán đúng quy định và muốn ký tiếp thì Má Hải không thu thêm phí. Khi hết hạn không bán nữa hoặc bị dừng hợp tác, anh chị cần tháo xuống, ngưng dùng và gửi lại bộ nhận diện Má Hải.",
          sourceRef: "HĐ 2025 (Điều 7.1, 8.1, 8.2, 11.2)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 8,
      title: "Khoảng cách điểm bán, nguyên liệu, giá bán, bảo mật và vệ sinh",
      items: [
        {
          id: "8.1",
          groupId: 8,
          title: "Khoảng cách giữa các xe và báo trước khi dời chỗ bán",
          detail: "Má Hải giữ khoảng cách tối thiểu giữa 2 xe cùng một con đường và cùng chiều chạy tùy khu vực lớn nhỏ (300m ở đô thị đặc biệt, 500m ở đô thị loại I và II, 750m ở loại III và IV, 1.000m ở vùng còn lại). Khi muốn dời xe sang chỗ mới phải báo trước để Má Hải xem chỗ và làm giấy bổ sung hợp đồng, chuyện thuê mặt bằng anh chị tự lo.",
          sourceRef: "HĐ 2025 (Điều 6.1, 6.4)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.2",
          groupId: 8,
          title: "Chỉ dùng nguyên liệu Má Hải và không bán thêm món ngoài",
          detail: "Anh chị phải mua và dùng 100% nguyên liệu, túi giấy, khăn, tăm của Má Hải. Không lấy nguyên liệu ngoài về bán dưới tên Má Hải, không bán lại nguyên liệu Má Hải cho người khác, và không bán thêm món khác hay bắt tay thương hiệu bánh mì khác khi Má Hải chưa đồng ý.",
          sourceRef: "HĐ 2025 (Điều 6.3b, 6.5, 6.6, 6.7, 7.2.2d)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.3",
          groupId: 8,
          title: "Giá bán tối thiểu, mặc đồng phục và dùng đúng tên thương hiệu",
          detail: "Giá bán bánh mì khuyến nghị tối thiểu là 15.000đ mỗi ổ và không bán thấp hơn 15.000đ mỗi ổ. Lúc đứng bán cần mặc đúng áo, nón, tạp dề đồng phục. Không tự ý chạy quảng cáo riêng hay lấy tên Bánh Mì Má Hải đi đăng ký giấy phép kinh doanh riêng.",
          sourceRef: "HĐ 2025 (Điều 4c, 6.2, 6.3a, 6.9a)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.4",
          groupId: 8,
          title: "Giữ kín công thức và làm đúng cách hướng dẫn",
          detail: "Anh chị cần giữ kín tài liệu hướng dẫn, công thức và cách chia nguyên liệu trong suốt thời gian hợp tác lẫn sau khi nghỉ bán. Không tự ý chế lại công thức hay gửi tài liệu của Má Hải ra ngoài.",
          sourceRef: "HĐ 2025 (Điều 5.7, 6.8)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.5",
          groupId: 8,
          title: "Giữ vệ sinh thực phẩm và cách ứng xử khi đoàn kiểm tra đến",
          detail: "Má Hải lo chất lượng và giấy tờ nguồn gốc nguyên liệu gửi xuống. Anh chị lo giữ sạch quầy xe, bảo quản nguyên liệu đúng cách và không bán đồ đã quá giờ cho khách. Khi cơ quan chức năng ghé kiểm tra, anh chị hợp tác lịch sự, đưa đủ hóa đơn mua hàng và bộ giấy tờ nguồn gốc, không cự cãi hay đẩy xe bỏ chạy.",
          sourceRef: "Cẩm nang ATVSTP (Mục II.4, II.5), HĐ 2025 (Điều 6.5b)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "8.6",
          groupId: 8,
          title: "Những lỗi khiến Má Hải dừng hợp tác ngay",
          detail: "Tự ý nghỉ bán hoặc ngưng đặt hàng từ 30 ngày trở lên mà chưa có giấy đồng ý của Má Hải, bị nhắc nhở 3 lần vẫn không sửa hoặc tái phạm, lấy nguyên liệu ngoài vào bán, làm lộ tài liệu công thức hoặc tự mở thêm điểm bán khác đều khiến hợp đồng bị dừng ngay.",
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
      title: "Câu theory-1 (Số điện thoại hỗ trợ)",
      detail: "Thêm số Hotline 0989 481 775 bên cạnh số 0981 051 510.",
      sourceRef: "CS Bảo hành Q4/2026 (Mục 3)",
      needsVerify: false,
      verifyQuestion: ""
    },
    {
      id: "theory-2",
      groupId: 13,
      title: "Câu theory-2 (Người hỗ trợ và tiền ship)",
      detail: "Đổi chữ nhân viên kinh doanh sang đội ngũ hỗ trợ vận hành. Đổi câu miễn ship đơn trên 2 triệu sang quy định hỗ trợ tiền ship tùy theo tổng tiền đơn hàng hiện hành.",
      sourceRef: "QT_PTNQ_001, CS Giao hàng Q4/2026 (Mục 5)",
      needsVerify: false,
      verifyQuestion: ""
    },
    {
      id: "theory-8",
      groupId: 13,
      title: "Câu theory-8 (Quy định giao hàng chung)",
      detail: "Viết theo cách tính tiền ship chung cho cả nước, tiền nhà xe chở từ chành về chỗ bán anh chị tự trả. Bỏ danh sách 14 phường xã và lịch giao riêng từng đại lý.",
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
