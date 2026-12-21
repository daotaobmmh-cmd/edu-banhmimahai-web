const PHAN9_REVIEW_DATA = {
  version: "2026-12-21-v11",
  title: "Góp Ý Nội Dung Phần 9: Chính Sách và Quy Định",
  liveQuizUrl: "https://daotao.banhmimahai.vn/nhuongquyen/",
  meetingDate: "22/12/2026",
  evergreenKeep: "Quy định, chính sách và quy trình đã ban hành chính thức.",
  evergreenExclude: "Bảng giá lẻ biến động, lịch giao cục bộ, khuyến mãi ngắn hạn, quy trình nội bộ chưa ban hành.",
  scopes: [
    { id: "all", label: "Tất cả 6 nhóm (25 mục)", shortLabel: "Tất cả 6 nhóm (25 mục)", desc: "Rà toàn bộ 25 mục quy định." },
    { id: "g1_3", label: "Nhóm 1 đến 3: Đặt hàng, tiền ship, kiểm hàng và hóa đơn", shortLabel: "Nhóm 1 đến 3 (10 mục)", desc: "Đặt hàng, trả tiền, tiền ship, mở thùng kiểm hàng và hóa đơn." },
    { id: "g4_5", label: "Nhóm 4 và 5: Giao xe, bảo hành, hoàn cọc, trả xe và hợp đồng", shortLabel: "Nhóm 4 và 5 (9 mục)", desc: "Giao xe lần đầu, bảo hành, đóng tiền gói, hoàn cọc 72 giờ, trả xe 60 ngày và sang xe." },
    { id: "g6", label: "Nhóm 6: Khoảng cách, nguyên liệu, giá bán, bảo mật và vệ sinh", shortLabel: "Nhóm 6 (6 mục)", desc: "Khoảng cách điểm bán, nguyên liệu, giá bán, công thức và vệ sinh." }
  ],
  groups: [
    {
      id: 1,
      title: "Đặt hàng và trả tiền nguyên liệu",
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
          detail: "Anh chị ở TP.HCM hay ở tỉnh đều chuyển khoản trước khi giao, chỉ chuyển vào đúng tài khoản ngân hàng mang tên Công ty ghi trên hợp đồng hoặc thông báo chính thức, không chuyển vào tài khoản cá nhân. Nhận đủ tiền thì Má Hải mới lên đơn giao ngày hôm sau, còn trả tiền mặt lúc nhận hàng chỉ áp dụng ở TP.HCM.",
          sourceRef: "HĐ 2025 (Điều 2.1b, 2.2a, 2.2b), TB xử lý chuyển sai STK",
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
          detail: "Thấy chả cá, nước xốt hay nguyên liệu có dấu hiệu lạ thì tuyệt đối không đem bán tạm. Anh chị giữ nguyên bịch để trong tủ lạnh làm mẫu đối chiếu và báo ngay qua Zalo OA hoặc Hotline chính thức của Má Hải.",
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
      title: "Giao xe lần đầu, bảo hành và giữ nguyên hình ảnh xe",
      items: [
        {
          id: "4.1",
          groupId: 4,
          title: "Giao gói xe lần đầu và hỗ trợ tiền vận chuyển",
          detail: "Xe chưa lắp ráp và gói chỉ lấy bộ nhận diện được Má Hải giao miễn phí tận nhà trên toàn quốc. Với xe lắp ráp sẵn, Má Hải hỗ trợ tiền vận chuyển tối đa 300.000đ từ kho tới chỗ anh chị hoặc ra nhà xe ở TP.HCM, phần vượt thêm anh chị tự trả. Nếu anh chị tự tới kho lấy xe (trừ gói chỉ lấy bộ nhận diện) sẽ được hỗ trợ lại 300.000đ trừ vào đơn nguyên liệu đầu tiên. Nếu anh chị tự chọn nhà xe ngoài danh sách Má Hải chỉ định thì Má Hải chỉ hỗ trợ tối đa 300.000đ tiền chở từ kho ra nhà xe đó.",
          sourceRef: "CS Vận chuyển gói hợp tác Q4/2026 (Mục 2)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "4.2",
          groupId: 4,
          title: "Điều kiện bắt buộc để được bảo hành xe",
          detail: "Lúc nhận xe phải quay phim liền mạch cảnh khui thùng và lắp xe, không cắt ghép, kèm thông tin hợp đồng mua xe. Nếu không có đoạn phim này hoặc xe hư do dùng sai cách thì không được bảo hành.",
          sourceRef: "CS Bảo hành Q4/2026 (Mục 3)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "4.3",
          groupId: 4,
          title: "Hạn bảo hành 3 ngày khi nhận xe và 3 tháng khi sử dụng",
          detail: "Xe vừa nhận bị bể kính, cong khung hay lỗi decal thì báo trong vòng 3 ngày. Bánh xe hư cao su hay rớt ốc, thiếu ốc khi dùng được hỗ trợ bảo hành trong vòng 3 tháng.",
          sourceRef: "CS Bảo hành Q4/2026 (Mục 3)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "4.4",
          groupId: 4,
          title: "Mua thêm đồ bán hàng và giữ nguyên hình ảnh xe",
          detail: "Anh chị có thể tự mua thêm đồ dùng hỗ trợ bán hàng, nhưng không được tự ý sửa lại kiểu dáng, kết cấu hay màu sắc nhận diện của xe bánh mì Má Hải.",
          sourceRef: "HĐ 2025 (Điều 6.9b)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 5,
      title: "Thanh toán gói, hoàn cọc, trả xe, sang nhượng và hợp đồng",
      items: [
        {
          id: "5.1",
          groupId: 5,
          title: "Đóng phần tiền gói còn lại trong vòng 30 ngày",
          detail: "Sau khi đóng tiền cọc lần đầu ngay lúc ký hợp đồng, chậm nhất trong vòng 30 ngày anh chị cần đóng đủ phần tiền gói còn lại. Anh chị có thể chuyển khoản cho Má Hải trước 2 ngày giao xe hoặc trả trực tiếp cho đơn vị giao hàng khi nhận xe.",
          sourceRef: "HĐ 2025 (Điều 2.1c)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.2",
          groupId: 5,
          title: "Hoàn lại tiền cọc trong 72 giờ sau khi ký hợp đồng",
          detail: "Má Hải chỉ hỗ trợ hoàn lại tiền đóng lần đầu trong vòng 72 giờ kể từ lúc ký hợp đồng. Nếu Má Hải đã xuất xe đi giao, hoặc đã bắt đầu thiết kế làm decal với gói chỉ lấy bộ nhận diện, thì sẽ không hoàn lại tiền lần đầu trong mọi trường hợp.",
          sourceRef: "HĐ 2025 (Điều 2.1c)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.3",
          groupId: 5,
          title: "Trả lại xe trong 60 ngày và các điều kiện cần giữ",
          detail: "Chỉ người đứng tên hợp đồng mới được làm thủ tục trả xe lắp ráp và bộ dụng cụ trong vòng 60 ngày. Anh chị cần giữ lại thùng giấy lúc đầu, giữ xe không bể kính, đủ bánh xe, không móp trầy nặng, đủ ốc vít và đủ bộ dụng cụ. Khi trả xe, gửi hình và phim kiểm tra báo giá trước, sau đó tự đóng thùng quay phim và tự trả tiền gửi về kho để hoàn tiền trong 7 ngày.",
          sourceRef: "CS Thu hồi xe Q4/2026 (Mục 7)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.4",
          groupId: 5,
          title: "Sang lại xe và hợp đồng cho người khác",
          detail: "Anh chị không được tự ý sang xe hay cho người khác đứng tên bán thương hiệu Má Hải. Muốn sang nhượng phải có giấy đồng ý của Má Hải và đóng phí chuyển nhượng theo quy định hiện hành.",
          sourceRef: "HĐ 2025 (Điều 9.1, 9.2)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "5.5",
          groupId: 5,
          title: "Hợp đồng 2 năm, ký tiếp miễn phí và trả bộ nhận diện khi nghỉ",
          detail: "Hợp đồng có thời hạn 2 năm, nếu bán đúng quy định và muốn ký tiếp thì Má Hải không thu thêm phí. Khi hết hạn không bán nữa hoặc bị dừng hợp tác, anh chị cần tháo xuống, ngưng dùng và gửi lại bộ nhận diện Má Hải.",
          sourceRef: "HĐ 2025 (Điều 7.1, 8.1, 8.2, 11.2)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    },
    {
      id: 6,
      title: "Khoảng cách điểm bán, nguyên liệu, giá bán, bảo mật và vệ sinh",
      items: [
        {
          id: "6.1",
          groupId: 6,
          title: "Khoảng cách giữa các xe và báo trước khi dời chỗ bán",
          detail: "Má Hải giữ khoảng cách tối thiểu giữa 2 xe cùng một con đường và cùng chiều chạy tùy khu vực lớn nhỏ. Khi muốn dời xe sang chỗ mới phải báo trước để Má Hải kiểm tra chỗ và làm giấy bổ sung hợp đồng, chuyện thuê mặt bằng anh chị tự lo.",
          sourceRef: "HĐ 2025 (Điều 6.1, 6.4)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.2",
          groupId: 6,
          title: "Chỉ dùng nguyên liệu Má Hải và không bán thêm món ngoài",
          detail: "Anh chị phải mua và dùng 100% nguyên liệu, túi giấy, khăn, tăm của Má Hải. Không lấy nguyên liệu ngoài về bán dưới tên Má Hải, không bán lại nguyên liệu Má Hải cho người khác, và không bán thêm món khác hay bắt tay thương hiệu bánh mì khác khi Má Hải chưa đồng ý.",
          sourceRef: "HĐ 2025 (Điều 6.3b, 6.5, 6.6, 6.7, 7.2.2d)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.3",
          groupId: 6,
          title: "Giá bán tối thiểu, mặc đồng phục và dùng đúng tên thương hiệu",
          detail: "Giá bán bánh mì khuyến nghị tối thiểu là 15.000đ mỗi ổ và không bán thấp hơn 15.000đ mỗi ổ. Lúc đứng bán cần mặc đúng áo, nón, tạp dề đồng phục. Không tự ý chạy quảng cáo trả tiền, không lập trang mạo danh hay lấy tên Bánh Mì Má Hải đi đăng ký giấy phép kinh doanh riêng.",
          sourceRef: "HĐ 2025 (Điều 4c, 6.2, 6.3a, 6.9a)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.4",
          groupId: 6,
          title: "Giữ kín công thức và làm đúng cách hướng dẫn",
          detail: "Anh chị cần giữ kín tài liệu hướng dẫn, công thức và cách chia nguyên liệu trong suốt thời gian hợp tác lẫn sau khi nghỉ bán. Không tự ý chế lại công thức hay gửi tài liệu của Má Hải ra ngoài.",
          sourceRef: "HĐ 2025 (Điều 5.7, 6.8)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.5",
          groupId: 6,
          title: "Giữ vệ sinh thực phẩm, xử lý khi khách phản ánh và khi đoàn kiểm tra đến",
          detail: "Má Hải lo chất lượng và giấy tờ nguồn gốc nguyên liệu gửi xuống, còn anh chị lo giữ sạch quầy xe, bảo quản đúng cách và không bán đồ quá giờ. Nếu khách ăn xong quay lại phản ánh về thực phẩm, anh chị hỏi thăm chân thành, ghi lại thông tin khách, ngưng bán mẻ nguyên liệu nghi ngờ, cất mẫu kín trong tủ lạnh và báo ngay cho Má Hải xử lý. Khi cơ quan chức năng ghé kiểm tra, anh chị hợp tác lịch sự, đưa đủ hóa đơn mua hàng và bộ giấy tờ nguồn gốc, không cự cãi hay đẩy xe bỏ chạy.",
          sourceRef: "Cẩm nang ATVSTP (Mục II.4, II.5), HĐ 2025 (Điều 6.5b)",
          needsVerify: false,
          verifyQuestion: ""
        },
        {
          id: "6.6",
          groupId: 6,
          title: "Kiểm tra điểm bán và những lỗi khiến Má Hải dừng hợp tác ngay",
          detail: "Má Hải có quyền ghé kiểm tra định kỳ hoặc đột xuất tại điểm bán và lập biên bản nếu phát hiện sai quy định. Tự ý nghỉ bán hoặc ngưng đặt hàng từ 30 ngày trở lên mà chưa có giấy đồng ý của Má Hải, bị nhắc nhở 3 lần vẫn không sửa hoặc tái phạm, lấy nguyên liệu ngoài vào bán, làm lộ tài liệu công thức hoặc tự mở thêm điểm bán khác đều khiến hợp đồng bị dừng ngay.",
          sourceRef: "HĐ 2025 (Điều 5.8, 7.2.2)",
          needsVerify: false,
          verifyQuestion: ""
        }
      ]
    }
  ],
  legacyFixes: []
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
