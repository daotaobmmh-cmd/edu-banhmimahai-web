(function (root) {
    const PHAN9_REVIEW_DATA = {
        version: "2026-12-21",
        title: "Góp Ý Nội Dung Phần 9 — Chính Sách & Quy Định",
        liveQuizUrl: "https://daotao.banhmimahai.vn/nhuongquyen/",
        meetingDate: "22/12/2026",
        evergreenKeep: "Cơ chế, nguyên tắc vận hành, điều kiện bắt buộc và trách nhiệm dài hạn giữa hai bên.",
        evergreenExclude: "Không đưa bảng giá lẻ biến động (in đổi giá decal, thùng xốp), địa giới hoặc lịch giao cục bộ (14 phường/xã, lịch đại lý Thủ Đức & Quận 7), CTKM hết hạn 31/12/2026 và SLA nội bộ (2h / 10h).",
        scopes: [
            { id: "all", label: "Tất cả 12 nhóm (44 đầu mục + 3 câu cũ)", shortLabel: "Tất cả 12 nhóm & 3 câu cũ" },
            { id: "verify_only", label: "Chỉ 4 điểm cần Khối Kinh doanh xác nhận thực tế", shortLabel: "4 điểm cần xác nhận thực tế" },
            { id: "g1_4", label: "Nhóm 1–4: Đặt hàng, Thanh toán, Phí ship & Chành xe (14 mục)", shortLabel: "Nhóm 1–4 (14 mục)" },
            { id: "g5_8", label: "Nhóm 5–8: Kiểm hàng, VAT, CSKH & Nhận xe (13 mục)", shortLabel: "Nhóm 5–8 (13 mục)" },
            { id: "g9_12", label: "Nhóm 9–12: Lắp xe, Bảo hành, Thu hồi xe & Quy định chung (17 mục)", shortLabel: "Nhóm 9–12 (17 mục)" },
            { id: "legacy_only", label: "3 câu cũ trên web hiện hành cần rà sửa", shortLabel: "3 câu cũ cần chỉnh" }
        ],
        groups: [
            {
                id: 1,
                title: "Đặt hàng trên Zalo Mini App, Mốc giờ & Kho mặc định",
                items: [
                    {
                        id: "1.1",
                        groupId: 1,
                        title: "Kênh đặt & Tài khoản",
                        detail: "Đặt hàng qua Zalo Mini App Bánh Mì Chả Cá Má Hải gắn SĐT/Mã khách hàng (đăng nhập 1 chạm). Sở hữu từ 2 xe trở lên muốn tách lịch sử đơn riêng phải dùng SĐT/Zalo riêng hoặc đặt chung 1 tài khoản chính.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "1.2",
                        groupId: 1,
                        title: "Đặt trước T+1 & Mốc chốt đơn",
                        detail: "Không giao hàng trong ngày, bắt buộc đặt trước tối thiểu 1 ngày (T+1). Đơn sau mốc chốt hoặc đặt ngày Thứ 7 chuyển sang lịch giao kế tiếp.",
                        needsVerify: true,
                        verifyQuestion: "Chốt mốc giờ công bố cho đối tác là 12h00 theo Hợp đồng hay 16h30 theo vận hành Mini App mới?"
                    },
                    {
                        id: "1.3",
                        groupId: 1,
                        title: "Kho mặc định & Lịch giao khu vực",
                        detail: "Hệ thống tự gán sẵn kho mặc định theo khu vực, không tự đến kho lấy hàng khi chưa đặt đơn. Một số khu vực/đại lý giao theo lịch cố định hiển thị trên Mini App.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "1.4",
                        groupId: 1,
                        title: "Sửa đơn sau chuyển khoản & Hàng thiết kế",
                        detail: "Chỉ điều chỉnh đơn trước khi kho in phiếu xuất, muốn mua bổ sung sau khi đã thanh toán đủ (ví dụ thêm 5 kg chả) thì tạo đơn phụ thanh toán riêng. Vật phẩm thiết kế cần thời gian in ấn (standee, decal...) không ký gửi chờ chung phiếu xuất với chả cá giao ngay.",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 2,
                title: "Thanh toán trước, Công nợ & Mã cấn trừ",
                items: [
                    {
                        id: "2.1",
                        groupId: 2,
                        title: "Thanh toán trước 100% qua VietQR / CPay",
                        detail: "Quét mã QR khóa cứng sẵn số tiền và nội dung chuyển khoản (không tự sửa). Đơn chỉ chuyển xuống kho sau khi hệ thống xác nhận đủ 100% tiền (chuyển thiếu sẽ tự sinh QR thu bù phần thiếu).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "2.2",
                        groupId: 2,
                        title: "Không công nợ & Giới hạn COD",
                        detail: "Tuyệt đối không áp dụng công nợ nguyên vật liệu. Khách hàng ở tỉnh không áp dụng COD. Tiền mặt (COD) nếu có chỉ xét ngoại lệ riêng cho địa bàn TP.HCM theo cấu hình từng mã khách (người nhận hộ không thanh toán được thì nhân viên giao nhận mang hàng về kho).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "2.3",
                        groupId: 2,
                        title: "Cơ chế Mã cấn trừ (chuyển dư / trả hộ cước chành)",
                        detail: "Không tự ý trừ tay vào tiền hàng đợt sau. Mọi khoản chênh lệch phải báo đối soát, duyệt cấp mã cấn trừ chính thức (theo trần quy định) và bắt buộc dùng hết ngay ở đơn hàng kế tiếp.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "2.4",
                        groupId: 2,
                        title: "Hủy nhận nguyên đơn & Thông báo thay đổi bảng giá/lịch giao",
                        detail: "Hủy nhận nguyên đơn trả hàng về xử lý đối soát theo quy trình đơn bù, không tự trừ ngang. Khi Công ty điều chỉnh giá nguyên vật liệu sẽ thông báo văn bản trước tối thiểu 7 ngày làm việc (đổi lịch đặt/giao báo trước 3 ngày làm việc).",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 3,
                title: "Phí giao hàng, Thùng xốp, Chành xe & Đơn tặng",
                items: [
                    {
                        id: "3.1",
                        groupId: 3,
                        title: "Nguyên tắc tính phí giao hàng & thùng xốp",
                        detail: "Biểu phí vận chuyển và đóng gói áp dụng theo từng khu vực (nội thành, ngoại thành, giao chành tỉnh, miền Bắc) và theo mức giá trị đơn hàng hiện hành trên Mini App (không khóa cứng đơn giá lẻ từng vùng lên đề thi chung).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "3.2",
                        groupId: 3,
                        title: "Phân định cước chành xe / xe buýt",
                        detail: "Phí vận chuyển từ kho ra chành áp dụng theo chính sách đơn hàng, còn cước chở từ chành xe hoặc xe buýt về điểm bán luôn do đối tác tự trả cho nhà xe khi nhận hàng.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "3.3",
                        groupId: 3,
                        title: "Đơn hàng tặng & Ưu đãi đi kèm",
                        detail: "Ngay cả đơn nguyên vật liệu tặng kèm hoặc hưởng chương trình khuyến mãi vẫn có thể phát sinh phí giao hàng và phí thùng xốp theo chính sách bán hàng hiện hành.",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 4,
                title: "Địa chỉ nhận hàng & Đặc thù giao chành xe",
                items: [
                    {
                        id: "4.1",
                        groupId: 4,
                        title: "Khai báo địa chỉ nhận hàng",
                        detail: "Ưu tiên đăng ký địa chỉ nhà riêng thay vì chỉ ghi điểm bán ngoài đường (nhất là tuyến chành hay giao chuyến tối để khỏi phải đứng chờ). Mini App hỗ trợ lưu nhiều sổ địa chỉ.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "4.2",
                        groupId: 4,
                        title: "Đặc thù giao chành không có SĐT tài xế",
                        detail: "Chành xe tập kết nhiều chuyến liên tục nên tại lúc gửi hàng không có sẵn SĐT cá nhân của tài xế từng chuyến. Công ty hỗ trợ ghi chú nhờ chành xe gọi hẹn giờ nhận hàng.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "4.3",
                        groupId: 4,
                        title: "Ủy quyền người nhận hàng",
                        detail: "Nếu không trực tiếp nhận hàng được thì cần báo trước và dặn kỹ người nhận hộ quy trình kiểm đếm, quay video mở thùng và thanh toán (nếu thuộc diện COD TP.HCM).",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 5,
                title: "Kiểm hàng & Đổi trả nguyên vật liệu",
                items: [
                    {
                        id: "5.1",
                        groupId: 5,
                        title: "Video mở thùng liền mạch là căn cứ bắt buộc",
                        detail: "Quay rõ thùng còn nguyên băng keo đến khi kiểm xong số lượng và cảm quan từng món (chả cá còn lạnh, không rách/xì hơi/phồng bịch, chai xốt/tương kín tem, túi/khăn/tăm khô ráo) để làm căn cứ đổi trả 100% (biên soạn né trùng ý đã có ở practice-6 và practice-9).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "5.2",
                        groupId: 5,
                        title: "Xử lý khi thấy hàng bất thường",
                        detail: "Tuyệt đối không dùng tạm nguyên liệu nghi ngờ lỗi, giữ nguyên mẫu bảo quản lạnh đúng cách để Công ty đối chiếu và báo ngay lúc nhận hàng qua Zalo OA hoặc Hotline 0989 481 775.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "5.3",
                        groupId: 5,
                        title: "Phân biệt lỗi giao nhận với lỗi bảo quản tại điểm bán",
                        detail: "Đổi trả 100% áp dụng cho lỗi sản xuất hoặc hư hại giao nhận có đủ video mở thùng. Hư hỏng do rã đông sai cách, cấp đông lại hoặc bảo quản sai nhiệt độ tại điểm bán không thuộc diện đổi trả.",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 6,
                title: "Hóa đơn VAT & Chứng từ nguồn gốc",
                items: [
                    {
                        id: "6.1",
                        groupId: 6,
                        title: "Bắt buộc xuất hóa đơn VAT 100%",
                        detail: "Mọi đơn hàng nguyên vật liệu đều xuất hóa đơn VAT điện tử đầy đủ theo quy định pháp luật (không có lựa chọn bỏ qua hóa đơn).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "6.2",
                        groupId: 6,
                        title: "Phân quyền đổi thông tin hóa đơn",
                        detail: "Đối tác chỉ tự sửa được email nhận hóa đơn điện tử trên ứng dụng. Mọi thay đổi tên pháp nhân/cá nhân, CCCD, mã số thuế hoặc sang nhượng xe bắt buộc báo Công ty xác minh để cập nhật hồ sơ hoặc cấp mã mới.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "6.3",
                        groupId: 6,
                        title: "Sử dụng hóa đơn VAT & Hồ sơ pháp lý khi bị kiểm tra",
                        detail: "Hóa đơn VAT nhập hàng kết hợp Bộ hồ sơ pháp lý nguyên liệu của Công ty (GCN ATTP, Bản Tự công bố, Phiếu kiểm nghiệm) là căn cứ chứng minh nguồn gốc hợp pháp khi cơ quan chức năng kiểm tra điểm bán.",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 7,
                title: "Đầu mối hỗ trợ sau khai trương & Kênh liên hệ chính thức",
                items: [
                    {
                        id: "7.1",
                        groupId: 7,
                        title: "Chuyển giao đầu mối khi vào vận hành",
                        detail: "Sau khai trương, mọi vấn đề đặt hàng, khiếu nại hay bảo hành cần liên hệ đúng Phòng Quản lý nhượng quyền / Bộ phận CSKH và Zalo OA Bánh Mì Má Hải (không gọi ngược lại nhân sự tư vấn mở mới ban đầu để tránh xử lý chậm hoặc lệch thông tin).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "7.2",
                        groupId: 7,
                        title: "Hai số Hotline chính thức",
                        detail: "0989 481 775 (quản lý đơn hàng và hỗ trợ vận hành) và 0981 051 510 (chăm sóc và chính sách khách hàng).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "7.3",
                        groupId: 7,
                        title: "Kênh công bố chính sách & biểu phí chính thức",
                        detail: "Mọi thay đổi bảng giá, khuyến mãi, lịch giao chỉ tính theo thông báo chính thức trên Zalo OA, Mini App hoặc văn bản của Công ty (không căn cứ theo lời truyền miệng hay tin nhắn cũ hết hiệu lực).",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 8,
                title: "Tiến độ thanh toán hợp đồng & Vận chuyển nhận xe ban đầu",
                items: [
                    {
                        id: "8.1",
                        groupId: 8,
                        title: "Tiến độ thanh toán gói hợp tác (2 đợt & hạn 30 ngày)",
                        detail: "Thanh toán Đợt 1 ngay khi ký hợp đồng, phần còn lại thanh toán đủ trước khi giao xe (hoặc thanh toán qua ĐVVC do Công ty chỉ định) và chậm nhất trong 30 ngày kể từ ngày thanh toán Đợt 1.",
                        needsVerify: true,
                        verifyQuestion: "Hiện tại còn áp dụng thu hộ phần còn lại qua ĐVVC hay chuyển khoản 100% trước xuất xe?"
                    },
                    {
                        id: "8.2",
                        groupId: 8,
                        title: "Ba hình thức vận chuyển xe & Bộ nhận diện",
                        detail: "Xe chưa lắp ráp và gói chỉ có bộ nhận diện được hỗ trợ gửi tận nhà theo ĐVVC Công ty chỉ định. Chọn xe lắp sẵn hoặc tự chỉ định ĐVVC ngoài chỉ hỗ trợ một phần theo chính sách hiện hành, phần vượt đối tác tự trả.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "8.3",
                        groupId: 8,
                        title: "Tự đến kho nhận xe",
                        detail: "Đối tác đến kho nhận xe (lắp ráp hoặc lắp sẵn) được hỗ trợ một khoản giảm trừ vào đơn nguyên vật liệu đầu tiên, không áp dụng khoản hỗ trợ này cho gói chỉ có bộ nhận diện.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "8.4",
                        groupId: 8,
                        title: "Thời gian giao nhận & Kiểm đếm bàn giao",
                        detail: "Quản trị kỳ vọng thời gian vận chuyển thực tế theo tuyến (đặc biệt khách tỉnh), kiểm đếm đủ thùng xe, bộ CCDC và bộ nhận diện ngay khi nhận theo danh mục hợp đồng.",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 9,
                title: "Tự lắp xe, Dán decal & Yêu cầu đổi giá bán trên decal",
                items: [
                    {
                        id: "9.1",
                        groupId: 9,
                        title: "Quy chuẩn nhận & tự lắp xe ở tỉnh",
                        detail: "Xe gửi tỉnh ở dạng lắp ráp đóng thùng giúp gọn nhẹ và hạn chế bể kính. Đối tác tự lắp xe và dán decal theo video và hình ảnh hướng dẫn Công ty gửi kèm.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "9.2",
                        groupId: 9,
                        title: "Lỗi decal từ Công ty vs Tự in đổi giá bán",
                        detail: "Decal vừa nhận bị lỗi in, dán ngược hoặc bung keo cần báo sớm trong hạn bảo hành để Công ty gửi tấm mới. Tự muốn in lại decal để thay đổi mức giá bán trên xe thuộc hạng mục phát sinh có tính phí theo báo giá hiện hành.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "9.3",
                        groupId: 9,
                        title: "Mua thêm thiết bị & Giữ nguyên nhận diện xe",
                        detail: "Có thể mua thêm dụng cụ phục vụ bán hàng nhưng phải báo trước và không được tự ý thay đổi hình thái, cấu trúc hay giao diện nhận diện của xe bánh mì Má Hải.",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 10,
                title: "Bảo hành xe lắp ráp & Hỗ trợ thay mới bộ nhận diện",
                items: [
                    {
                        id: "10.1",
                        groupId: 10,
                        title: "Điều kiện tiên quyết để bảo hành xe",
                        detail: "Bắt buộc có video quay liền mạch quá trình khui kiện và lắp ráp xe (không cắt ghép) kèm thông tin hợp đồng/mua hàng. Không bảo hành nếu thiếu video hoặc hư hỏng do sử dụng sai cách.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "10.2",
                        groupId: 10,
                        title: "Phân tách nhóm lỗi bảo hành & Đổi xe mới",
                        detail: "Phân biệt lỗi nhận hàng từ nhà sản xuất / ĐVVC (bể kính, cong khung, lỗi decal, báo trong 3 ngày) với lỗi bộ phận khi dùng (bánh xe, ốc vít, trong 3 tháng). Nhận xe phát hiện trên 5 bộ phận lỗi nặng không khắc phục nhanh được tại địa phương sẽ được xem xét đổi xe mới.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "10.3",
                        groupId: 10,
                        title: "Hỗ trợ thay bộ nhận diện cho khách hàng hiện hữu",
                        detail: "Mỗi điểm bán đủ điều kiện chọn tối đa 1 trong 2 hạng mục (bộ decal mẫu mới hoặc bạt dù, không áp dụng đồng thời cả hai và không bắt buộc thay nếu bộ cũ vẫn ổn).",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 11,
                title: "Hoàn cọc, Thu hồi xe 2 cổng, Sang nhượng & Chấm dứt hợp đồng",
                items: [
                    {
                        id: "11.1",
                        groupId: 11,
                        title: "Điều kiện hoàn cọc 72h",
                        detail: "Chỉ hoàn trả khoản thanh toán Đợt 1 trong vòng 72 giờ kể từ lúc ký hợp đồng và trước khi xuất xe. Khi xe đã xuất kho, không hỗ trợ hoàn cọc trong mọi trường hợp.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "11.2",
                        groupId: 11,
                        title: "Thu hồi xe trong 60 ngày & 6 điều kiện hiện trạng",
                        detail: "Chỉ áp dụng cho người đứng tên hợp đồng, trong vòng 60 ngày kể từ ngày ký, với mẫu xe lắp ráp và bộ CCDC. Bắt buộc đủ điều kiện hiện trạng (còn thùng giấy ban đầu, không bể kính, không mất/hư bánh xe, không móp/trầy nặng, đủ ốc vít linh kiện và đủ CCDC).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "11.3",
                        groupId: 11,
                        title: "Quy trình Thẩm định Thu hồi 2 Cổng & Phí gửi về",
                        detail: "Cổng 1 thẩm định trực tiếp hoặc video call hiện trạng trước khi gửi. Cổng 2 đối tác tự tháo đóng vào thùng gốc, quay video liền mạch lúc tháo đóng gói, tự trả phí gửi xe về kho để kho nghiệm thu đối chiếu trước khi hoàn tiền (hoàn tiền trong 7 ngày sau khi nghiệm thu đạt).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "11.4",
                        groupId: 11,
                        title: "Sang nhượng hợp đồng / điểm bán",
                        detail: "Không tự ý sang nhượng xe hay thương hiệu cho người khác. Sang nhượng bắt buộc có văn bản đồng ý của Công ty, hoàn tất cập nhật hợp đồng, định vị, mã khách hàng/hóa đơn và đóng phí chuyển nhượng theo chính sách hiện hành (nếu có).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "11.5",
                        groupId: 11,
                        title: "Thời hạn 2 năm, Tái ký miễn phí & Thu hồi nhận diện khi chấm dứt",
                        detail: "Hợp đồng có thời hạn 2 năm, khi gia hạn/tái ký đủ điều kiện không thu phí tái ký. Khi hết hạn không gia hạn hoặc bị chấm dứt do vi phạm, bắt buộc tháo gỡ, ngưng dùng bộ nhận diện Má Hải và Công ty thu hồi bộ nhận diện theo hợp đồng.",
                        needsVerify: false,
                        verifyQuestion: ""
                    }
                ]
            },
            {
                id: 12,
                title: "Khoảng cách bảo vệ, Độc quyền, Giá bán, Bảo mật, ATVSTP & Tạm ngưng",
                items: [
                    {
                        id: "12.1",
                        groupId: 12,
                        title: "Cự ly bảo vệ & Dời điểm bán",
                        detail: "Bảo vệ khoảng cách tối thiểu trên cùng tuyến đường cùng chiều theo phân loại đô thị (300m đô thị đặc biệt, 500m loại I–II, 750m loại III–IV, 1.000m khu vực còn lại, tùy khảo sát thực tế). Dời điểm bán bắt buộc báo Công ty khảo sát duyệt vị trí và ký phụ lục hợp đồng, đối tác tự chịu trách nhiệm pháp lý mặt bằng.",
                        needsVerify: true,
                        verifyQuestion: "Bản Hợp đồng mẫu 2026 (nếu có) có thay đổi mốc cự ly bảo vệ điểm bán không?"
                    },
                    {
                        id: "12.2",
                        groupId: 12,
                        title: "Độc quyền nguyên liệu & bao bì 100%",
                        detail: "Bắt buộc dùng 100% nguyên liệu và bao bì mang nhãn hiệu Má Hải do Công ty hoặc đơn vị chỉ định cung cấp. Không đưa nguyên liệu ngoài vào bán dưới thương hiệu Má Hải, không tự cung cấp lại nguyên liệu Má Hải cho bên thứ 3, và không bán thêm sản phẩm khác hay hợp tác thương hiệu bánh mì tương tự khi chưa được đồng ý.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "12.3",
                        groupId: 12,
                        title: "Giá bán tối thiểu, Đồng phục & Quảng cáo",
                        detail: "Giữ giá bán tối thiểu theo quy định (không phá giá thấp hơn sàn 15.000đ/ổ), mặc đúng đồng phục (áo, nón, tạp dề) khi bán hàng, không tự ý chạy quảng cáo riêng hay lấy cụm từ Bánh Mì Má Hải đăng ký tên kinh doanh riêng.",
                        needsVerify: true,
                        verifyQuestion: "Có cần nêu thêm định hướng giá bán tối thiểu TP.HCM hay chỉ giữ nguyên tắc tuân thủ giá sàn theo khu vực?"
                    },
                    {
                        id: "12.4",
                        groupId: 12,
                        title: "Bảo mật công thức & Quy cách chế biến",
                        detail: "Bảo mật tài liệu hướng dẫn, công thức và định lượng trong lẫn sau thời hạn hợp đồng, không tự biến tấu công thức hay phát tán tài liệu nội bộ ra ngoài.",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "12.5",
                        groupId: 12,
                        title: "Phân định trách nhiệm ATVSTP & Ứng xử khi kiểm tra",
                        detail: "Công ty cung cấp hồ sơ pháp lý nguyên liệu và hóa đơn VAT. Đối tác chịu trách nhiệm trực tiếp về vệ sinh quầy xe, bảo quản, quy tắc hết giờ bỏ đi và xử lý sự cố thực phẩm tại điểm bán (khi cơ quan chức năng kiểm tra phải hợp tác, xuất trình đủ hóa đơn VAT và bộ hồ sơ pháp lý, không cự cãi hay bỏ chạy).",
                        needsVerify: false,
                        verifyQuestion: ""
                    },
                    {
                        id: "12.6",
                        groupId: 12,
                        title: "Căn cứ đơn phương chấm dứt hợp đồng",
                        detail: "Tự ý ngưng bán hoặc ngưng đặt hàng từ 30 ngày trở lên không có văn bản đồng ý của Công ty, tái vi phạm hoặc không khắc phục sau 3 lần nhắc nhở, dùng nguyên liệu ngoài hay tự ý mở điểm khác dùng thương hiệu đều là căn cứ để Công ty đơn phương chấm dứt hợp đồng ngay lập tức.",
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
                needsVerify: false,
                verifyQuestion: ""
            },
            {
                id: "theory-2",
                groupId: 13,
                title: "Câu cũ theory-2 (Đầu mối & Miễn phí ship)",
                detail: "Đổi nhân viên kinh doanh sang đầu mối hỗ trợ vận hành và đổi miễn ship đơn trên 2 triệu sang nguyên tắc hỗ trợ phí vận chuyển theo mức đơn hàng hiện hành.",
                needsVerify: false,
                verifyQuestion: ""
            },
            {
                id: "theory-8",
                groupId: 13,
                title: "Câu cũ theory-8 (Chính sách vận chuyển chung)",
                detail: "Chỉnh về nguyên tắc vận chuyển chung toàn quốc (ngưỡng miễn phí theo khu vực trên Mini App, cước từ chành xe/xe buýt về điểm bán đối tác tự trả), bỏ danh sách 14 phường/xã và lịch đại lý cục bộ.",
                needsVerify: false,
                verifyQuestion: ""
            }
        ]
    };

    root.PHAN9_REVIEW_DATA = PHAN9_REVIEW_DATA;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = PHAN9_REVIEW_DATA;
    }
})(typeof window !== "undefined" ? window : globalThis);
