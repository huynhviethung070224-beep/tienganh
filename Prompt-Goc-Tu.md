# Prompt xây dựng Góc Từ

Hãy trực tiếp xây dựng **Góc Từ**, một web app tiếng Việt để tôi giao từ vựng tiếng Anh cho em tôi đang học lớp 10. Em đang yếu từ vựng. Tôi là người chọn từ mới mỗi ngày, soạn bài, xem kết quả và trực tiếp giải đáp. Hãy bàn giao một ứng dụng chạy được, có hai tài khoản thật tương tác với cùng một bài học trên hai thiết bị. Hãy tự thiết kế, lập trình, chạy thử và hoàn thiện cả giao diện lẫn luồng dữ liệu.

Trải nghiệm quan trọng nhất của em là mở điện thoại, bấm **Bắt đầu học**, làm một bài vừa sức và hỏi tôi ngay chỗ đang vướng. Trải nghiệm quan trọng nhất của tôi là dán danh sách cô vừa giao, xem trước, giao bài trong vài thao tác, rồi biết chính xác em cần tôi giúp từ nào. Khi đưa ra quyết định sản phẩm, hãy ưu tiên hai trải nghiệm này.

## 1. Quyền quyết định và phạm vi của hai tài khoản

| Việc | Tôi · Người kèm / admin | Em · Học sinh |
|---|---|---|
| Từ mới | Tự gõ, dán danh sách, nhập ảnh, chọn từ nền hoặc duyệt từ em đề xuất. Tôi quyết định từ nào đi vào từng bài. | Gợi ý từ vừa gặp bằng cách lưu từ và câu gốc vào **Muốn học**. Thấy khi đề xuất đã được giao. |
| Giao bài | Tạo nháp, sửa, xem thử như học sinh, giao ngay hoặc chọn ngày, giao thêm một bài ôn riêng. | Nhận bài khi đến ngày, xem lời nhắn, tiến độ và các bài còn dở. |
| Học và ôn | Chọn mục tiêu linh hoạt. Xem từ, kỹ năng và lỗi cụ thể. | Học, nhận gợi ý, nghe lại, làm bài, tự đặt câu, nộp bài và ôn các từ đã học. |
| Hỏi đáp và sửa bài | Nhận câu hỏi gắn với đúng từ, xem đáp án em đã nhập, giải thích, yêu cầu em thử lại và nhận xét bản sửa. | Đặt câu hỏi, đọc phản hồi, gửi câu mới và xác nhận **Em đã hiểu**. |
| Dữ liệu | Xem đúng lớp riêng đã ghép với mình. Thay đổi nội dung và cấu hình học của lớp đó. | Xem nội dung đã giao, các lượt làm và cuộc trao đổi của mình. |

- Một lớp riêng có một người kèm và một học sinh. Mỗi người đăng nhập bằng tài khoản của mình. Với project mới, mặc định dùng email và mật khẩu. Khởi tạo người kèm bằng cấu hình phía máy chủ hoặc quy trình thiết lập có xác thực. Người kèm có thể sao chép liên kết mời em dùng một lần, có hạn sử dụng. Sau lần ghép đầu, cả hai đăng nhập lại bình thường. Đăng xuất, quên mật khẩu và mở lại liên kết hết hạn đều có đường xử lý rõ.
- Cho đặt tên hiển thị và cách xưng hô. Những câu như “Anh đã trả lời em” lấy từ cấu hình, có cách viết trung tính khi chưa đặt. Giao diện bằng tiếng Việt tự nhiên, từ, câu mẫu và bài luyện dùng tiếng Anh khi cần.
- **Mọi từ mục tiêu mới phải nằm trong bài do tôi bấm giao.** AI, danh sách từ nền, bài đọc sở thích và gợi ý của em đều có thể đề xuất. Web tự lên lịch ôn những từ em đã học. Sáng chưa có bài mới, em vẫn thấy phần ôn đến hạn.
- Mặc định theo ngày học ở **Asia/Ho_Chi_Minh**. Tên trường, bộ sách, Unit, sở thích, tên hai người và số từ mỗi buổi đều chỉnh được. Cho dùng ngay khi chưa nhập tên sách. Bộ từ mẫu do ứng dụng tự viết và mang nhãn **Bộ mẫu**.

## 2. Định hướng mỹ thuật và trải nghiệm

Thiết kế như một **cuốn sổ học tiếng Anh hiện đại trên bàn học**. Nền giấy ngà, chữ xanh mực đậm, nút chính xanh rừng, thẻ bài hôm nay vàng ấm. Học sinh lớp 10 nên thấy giao diện đủ trưởng thành để thích dùng mỗi ngày. Trang người kèm chung nhận diện nhưng có mật độ thông tin cao hơn và thao tác nhanh bằng bàn phím.

### Màu, chữ và bố cục

| Thành phần | Chỉ dẫn thiết kế |
|---|---|
| Nền và bề mặt | Nền giấy `#F7F5EE`, bề mặt sáng `#FFFDF8`, đường phân cách `#D8DED6`. Dùng khoảng trắng và đường kẻ mảnh để nhóm nội dung. |
| Chữ và hành động | Chữ chính `#20342F`, chữ phụ `#50635B`, nút chính `#195547` với chữ trắng. Một hành động chính nổi bật trong mỗi tác vụ. |
| Điểm nhấn | Vàng `#F3CC70` cho bài hôm nay, xanh nhạt `#DFECE2` cho kết quả đã hiểu, nền đất hồng `#F7E3DC` và chữ `#893929` cho chỗ cần sửa. Mỗi trạng thái có chữ hoặc biểu tượng kèm theo. |
| Kiểu chữ | Ưu tiên **Bricolage Grotesque** cho tiêu đề và từ đang học, **Source Sans 3** cho giao diện và nội dung. Có phông dự phòng hệ thống. Kiểm tra đủ dấu tiếng Việt trong “Nguyễn”, “Hôm nay”, “Mượn”, “Từ vựng”. Chữ nội dung khoảng 16–18 px, từ chính 36–52 px tùy chiều rộng. |
| Nhịp và hình khối | Khoảng cách theo thang 4, 8, 12, 16, 24, 32 và 48 px. Thẻ chính bo khoảng 18–24 px, nút 12–14 px, bóng nhẹ ở lớp nổi. Giữ cùng cách căn chữ và khoảng cách ở toàn bộ màn hình. |
| Hình ảnh | Trên thẻ lớn ở trang Hôm nay, có thể dùng ảnh tĩnh cận cảnh sổ mở, bút chì và ánh sáng cửa sổ, bố trí bên phải. Dùng tài nguyên có quyền sử dụng, lưu cùng dự án. Khi thiếu ảnh phù hợp, dùng bố cục chữ đẹp cùng mép giấy và đường kẻ của sổ tay bằng CSS. Giữ vùng đọc chữ và nút rõ ở mọi kích thước. |

### Ba màn hình phải được chăm chút nhất

1. **Hôm nay của em.** Trên điện thoại, thứ tự là ngày học → tên bài/lời nhắn ngắn → thẻ vàng ghi số từ mới, từ ôn và thời gian ước tính → nút chính → nhận xét mới nếu có. Thanh điều hướng dưới gồm **Hôm nay · Sổ từ · Ôn kiểm tra · Tiến bộ**. Trên desktop có thể đặt phần học ở trái, lời nhắn và tiến độ tuần ở phải. Thông tin trong thẻ lấy từ dữ liệu thật của ngày đó.
2. **Màn đang học.** Mỗi lần tập trung vào một câu. Phía trên có “Từ 2/5”, tiến độ và nút thoát có lưu. Phần giữa có từ, audio hoặc câu hỏi theo dạng bài. Phía dưới là vùng trả lời, nút **Kiểm tra**, **Gợi ý** và liên kết **Hỏi về câu này**. Sau khi nộp câu, hiện phản hồi ngay tại đó và đổi nút thành **Tiếp tục**. Trên màn nhỏ, bàn phím mở lên vẫn thấy ô đang gõ và với tới nút gửi.
3. **Bàn giao bài của tôi.** Trên desktop, dùng menu bên trái với **Hôm nay · Giao bài · Kho từ · Câu hỏi · Tiến bộ**. Trang chính có nút nổi bật **Giao từ hôm nay**, danh sách bài theo ngày, số câu hỏi đang chờ và bài cần nhận xét. Màn soạn có trình nhập bên trái, bản xem trước như trên điện thoại bên phải. Trên điện thoại, chuyển thành hai tab **Soạn bài / Xem trước**, giữ bản nháp khi đổi tab.

### Những chi tiết làm giao diện dễ dùng lâu dài

- Dùng các nhãn hành động thật như **Tiếp tục từ câu 4**, **Gửi câu đã sửa**, **Giao ôn 2 từ**. Chỉ hiện số đếm khi có ý nghĩa. Tùy trạng thái, màn Hôm nay có một nút chính như **Bắt đầu học**, **Học tiếp**, **Ôn 6 từ** hoặc **Xem nhận xét**.
- Cho chuyển cảnh nhẹ khoảng 150–220 ms, nhất là khi mở thẻ nghĩa và hiện phản hồi. Tôn trọng cài đặt giảm chuyển động. Giữ bố cục ổn định khi tải. Lời khen dựa trên việc thật, ví dụ “Hôm nay em đã tự dùng đúng *borrow from*.”
- Kiểm tra 360, 390, 768 và 1440 px. Nút chạm tối thiểu khoảng 44 × 44 px. Văn bản dài và chữ phóng to vẫn xuống dòng được. Hỗ trợ bàn phím, focus rõ, nhãn cho nút loa, thông báo kết quả cho trình đọc màn hình, chữ thường đạt tương phản tối thiểu 4.5:1. Giữ thanh điều hướng và nút dưới tránh vùng an toàn trên điện thoại.
- Mỗi màn có trạng thái chờ, trống, thành công và lỗi có đường xử lý. Ví dụ “Hôm nay em chưa có bài mới. Còn 6 từ đến hạn ôn.”, “Đã lưu bài nháp”, “Câu trả lời chưa gửi được. Thử lại”. Giữ lại nội dung em hoặc tôi đã gõ khi thao tác lỗi.

## 3. Giao từ hằng ngày và quản lý nội dung

Trong **Kho từ**, cho tôi ba điểm bắt đầu. **Từ nền** có các bộ nhỏ soạn sẵn, ví dụ từ để hiểu đề bài như *choose, complete, describe, compare, explain* và cụm thông dụng ở trường. **Theo sách em học** cho tôi tự tạo bộ sách, Unit và chủ đề theo tài liệu em đang dùng. **Gặp trong bài tập** giữ lại câu gốc em hoặc tôi đã ghi. Tôi có thể chọn mục từ cả ba nguồn cho cùng một bài. Những bộ chưa giao chỉ hiện trong phần chuẩn bị của người kèm.

### Từ vở của em đến một bài đã giao

1. Bấm **Giao từ hôm nay**. Ngày mặc định là hôm nay. Được đổi ngày, nhập tên bài, Unit/chủ đề, lời nhắn và chọn mục tiêu như đọc hiểu, nghe hoặc tập dùng từ trong câu.
2. Nhập từng từ, dán nhiều dòng, nhập từ bảng CSV hoặc chọn từ trong kho. Chấp nhận chỉ có từ tiếng Anh. Dạng nhiều cột có thể gồm từ/cụm, nghĩa, ví dụ, ghi chú. Cho xem trước cách tách cột, giữ nguyên cụm như *take part in*, hỗ trợ dấu tiếng Việt và dấu phẩy trong trường được đặt trong dấu ngoặc kép.
3. Khi nhập ảnh vở, cho chụp/tải ảnh, xem và cắt vùng cần đọc. Hiển thị văn bản trích xuất cạnh danh sách từ. Cho sửa từ OCR đọc nhầm, gộp dòng, bỏ mục và đối chiếu ảnh trước khi tạo thẻ. Mọi mục từ ảnh ở trạng thái nháp.
4. Khi từ đã có trong kho, gợi dùng lại đúng **từ + loại từ + nghĩa đang học**. Có thể gán cùng một từ vào nhiều Unit. Ví dụ *book* nghĩa “sách” và *book* nghĩa “đặt chỗ” có thẻ nghĩa riêng. Khi gặp lại cùng một nghĩa, dùng tiếp lịch sử học của em.
5. Tôi được sửa thứ tự, bổ sung nghĩa/ví dụ, chọn câu bắt buộc, xem những mục còn thiếu và nhờ AI soạn phần thiếu. Yêu cầu tối thiểu để giao là có từ, nghĩa đã duyệt và ít nhất một hoạt động làm được cho mỗi mục. Có mẫu tạo bài thủ công khi dịch vụ AI chưa cấu hình. Cho xem **Em sẽ thấy gì?** mà không ghi kết quả học.
6. Bấm **Giao ngay** hoặc chọn ngày trong tương lai. Hiện kết quả lưu thật và nút mở bài vừa giao. Cho phép giao bổ sung hoặc giao ôn cùng ngày. Màn hình em ưu tiên bài đang làm dở, sau đó đến bài đến hạn được xếp trước. Khi khối lượng nhiều, chia thành chặng và hiển thị số còn lại.

### Vòng đời bài

| Trạng thái | Hành vi |
|---|---|
| Nháp | Chỉ người kèm xem, có tự lưu và thời điểm lưu gần nhất. |
| Đã lên lịch | Người kèm thấy trong lịch. Nội dung và thông báo tới học sinh cùng khả dụng khi đến ngày học theo giờ Việt Nam. |
| Đã giao | Học sinh có thể mở. Người kèm thấy số mục, ngày giao và lời nhắn. |
| Đang học | Lưu từng câu và vị trí tiếp tục. Nếu em chuyển thiết bị, mở tiếp từ dữ liệu đã lưu. |
| Đã nộp | Người kèm nhận thông báo và xem được từng lượt làm, phần cần giúp, câu em đặt. |
| Đã nhận xét | Em đọc nhận xét, có thể trả lời hoặc làm bài ôn bổ sung. Giữ dấu thời gian của bài gốc và các lần sửa. |

Lưu phiên bản nội dung của bài đã giao. Cho chỉnh bài chưa bắt đầu. Khi đã có lượt làm hoặc cuộc trao đổi, giữ phiên bản gắn với lịch sử đó. Nếu phát hiện đề lỗi, cho người kèm đính chính, loại câu lỗi khỏi điểm tổng và giao mục bổ sung. Nếu thay nháp cùng lúc trên hai thiết bị, báo có phiên bản mới và giữ phần đang gõ để người kèm đối chiếu. Thao tác bấm hai lần hoặc thử lại sau khi mất mạng phải dẫn tới cùng một kết quả cho cùng một lần giao.

## 4. Một buổi học từ đầu tới cuối

### Buổi đầu tiên

Người kèm có thể bật **Thử sức 5 phút** với khoảng 8–10 câu ngắn từ một bộ khởi động đã duyệt. Trộn nhận nghĩa, tự viết và nghe nếu có audio. Luôn có **Em chưa biết** và **Để sau**. Sau bài chỉ mô tả điều quan sát được, ví dụ “Em nhận ra nghĩa 4/5 từ và tự viết được 2/4 từ đã thử.” Dùng kết quả để gợi ý bài tập và từ nền cho người kèm chọn. Kết quả khảo sát lưu riêng với kết quả học hằng ngày.

### Buổi hằng ngày

| Chặng | Trải nghiệm của em |
|---|---|
| Vào bài | Ví dụ khi dữ liệu phù hợp, thẻ hiện **Ôn 6 từ cũ · Học 4 từ mới · 2 câu vận dụng · khoảng 12 phút**. Mục tiêu khởi đầu là 10–15 phút với 3–5 từ mới mỗi buổi, cho người kèm chỉnh. Danh sách người kèm giao được giữ đủ. |
| Ôn cũ | Hỏi em trước khi hiện đáp án. Từ đến hạn được luyện ở đúng kỹ năng em hay vướng. Em có thể vào thẳng bài được giao nếu sắp đến giờ học. |
| Gặp từ mới | Cho nghe, xem nghĩa đang học, đọc câu ví dụ và hiểu từ đó đi với từ nào. Chuyển từ thẻ học sang một câu hỏi vừa sức. |
| Tự nhớ và vận dụng | Tăng dần từ nhận nghĩa sang tự viết và dùng trong câu. Xen câu ôn lại sau vài mục khi em vừa quên một từ. Có **Em chưa biết** để nhận lời giải và tiếp tục. |
| Kết buổi | Tóm tắt số từ đã gặp, số tự trả lời đúng, từ cần ôn lại và câu đang chờ phản hồi. Nêu một ví dụ thực tế từ kết quả của em. Cho **Nộp bài**, **Xem các từ vừa học**, hoặc **Tiếp tục sau** tùy tiến độ. |

**Ôn nhanh 3 phút** lấy một nhóm nhỏ từ đã học và đang đến hạn, tự lưu khi dừng. Bài ôn nhanh và các từ ôn ngoài bài giao có tiến độ riêng. Em nộp được bài chính khi đã xử lý các mục bắt buộc bằng một lượt trả lời, chọn “Em chưa biết”, hoặc hoàn thành hoạt động thay thế hợp lệ. Khi còn thiếu, hiện chính xác mục còn lại.

### Nội dung của một thẻ từ

Mỗi thẻ tập trung vào **một nghĩa trong một ngữ cảnh**. Bắt buộc có từ/cụm và nghĩa tiếng Việt đã duyệt. Khi có dữ liệu, thêm loại từ, phát âm mẫu, câu tiếng Anh, bản dịch có thể mở, một cụm thường đi cùng, và ghi chú về lỗi hay gặp. Phiên âm và thông tin biến thể chỉ hiển thị khi có dữ liệu đáng tin. Giữ chi tiết mở rộng sau thao tác **Xem cách dùng** để thẻ đầu tiên dễ đọc.

Thẻ **borrow** có thể trình bày như sau.

- Động từ. Nghĩa trong bài là **mượn**.
- Cụm cần dùng là **borrow something from someone**.
- *Can I borrow your pen?* / *Mình mượn bút của bạn được không?*
- Nút **Nghe từ**, **Nghe cả câu**, **Nghe chậm**. Ưu tiên audio tiếng Anh đã có, sau đó dùng giọng tiếng Anh của thiết bị nếu khả dụng. Phát khi em bấm, có thể dừng và nghe lại. Nếu thiết bị thiếu giọng phù hợp hoặc tệp lỗi, chuyển sang bài chữ và để kỹ năng nghe ở trạng thái **Chưa kiểm tra**.

### Các dạng luyện và cách chấm

| Hoạt động | Điều thực sự được đo | Quy tắc |
|---|---|---|
| Nhìn tiếng Anh, chọn nghĩa | Nhận ra nghĩa | Đáp án nhiễu cùng dạng, một đáp án rõ trong ngữ cảnh. Lưu là nhận biết có lựa chọn. |
| Nhìn nghĩa/câu tiếng Việt, tự gõ tiếng Anh | Tự nhớ cách viết từ | Chỉ hiện gợi ý khi em yêu cầu. Với câu có nhiều từ đồng nghĩa, nêu phạm vi từ được hỏi hoặc chấp nhận các đáp án hợp lệ đã duyệt. |
| Nghe từ/câu | Nhận ra âm thanh, hoặc nghe và viết tùy đề | Phân biệt “nghe rồi chọn” với “nghe rồi gõ”. Nghe lại âm thanh vốn là dữ kiện của bài nghe. Mở đáp án/chữ gợi ý được ghi là có hỗ trợ. |
| Điền từ/cụm vào tình huống mới | Nghĩa, cụm từ hoặc giới từ trong câu | Chỉ rõ mục tiêu. Ví dụ *I borrowed the book ___ Lan* kiểm tra giới từ **from**. Dùng câu mới cho lượt kiểm tra lại. |
| Tự đặt hoặc sửa một câu | Dùng đúng nghĩa, kết hợp từ, ngữ pháp khi cần | Lưu nguyên câu, phần phản hồi và từng bản sửa. Cho người kèm nhận xét những cách diễn đạt hợp lý ngoài đáp án mẫu. |

- Hiển thị các kết quả **Tự trả lời đúng**, **Đúng sau gợi ý**, **Cần ôn lại** và khi cần **Chờ nhận xét**. Kết quả do hệ thống chấm tự động và phản hồi của người kèm có nguồn rõ ràng.
- Chuẩn hóa khoảng trắng, Unicode, viết hoa và dấu câu theo yêu cầu của bài. Bài hỏi nghĩa chấp nhận cách diễn đạt tương đương đã duyệt. Bài chính tả chỉ ra khác biệt của chữ. Dùng danh sách biến thể được chấp nhận cho từng câu, ví dụ *color/colour* khi biến thể vùng miền đều phù hợp. Lưu nguyên câu người học đã gõ.
- Nếu em gõ *enviroment*, chỉ vị trí chữ **n** bị thiếu và cho gõ lại *environment*. Ghi nhận đây là lỗi chính tả. Nếu em viết *Yesterday I borrow a book from Mai*, phản hồi “Em dùng đúng cụm **borrow a book from Mai**. Vì việc xảy ra hôm qua, đổi **borrow** thành **borrowed** nhé.” Ghi riêng kết quả dùng từ và lỗi về thì.
- Ví dụ xuyên suốt cho cặp *borrow/lend* là *Can I borrow your pen?* và *Can you lend me your pen?* Khi em chọn nhầm, giải thích ai là người mượn, ai cho mượn. Lần sau hỏi trong tình huống khác, ví dụ cho em chọn giữa hai từ trong câu *Mai agreed to ___ me her bike*. Đáp án là *lend*. Lượt chọn giữa hai từ được ghi đúng loại hoạt động.

## 5. Lịch ôn, sổ từ và đo tiến bộ

### Lịch ôn có thể kiểm chứng

1. Lưu tiến độ theo **học sinh + nghĩa cụ thể + kỹ năng**. Nhận ra nghĩa, tự viết, nghe và dùng trong câu có lịch sử riêng. Ghi thêm dạng trả lời của bài như chọn, gõ hoặc tự đặt câu. Khi thẻ Hôm nay ghi “6 từ ôn”, số 6 là số nghĩa riêng biệt đến lượt hôm nay. Nếu một nghĩa có hai kỹ năng đến hạn, ưu tiên kỹ năng yếu hơn và ghi riêng số hoạt động trong buổi.
2. Lần đầu giới thiệu từ, đưa mục tiêu ôn vào ngày hôm sau. Với một chuỗi tự nhớ đúng, dùng dãy khoảng cách **1, 3, 7, 14, 30 ngày** và giữ 30 ngày cho các lần tiếp theo. Đây là khoảng cách giữa các lượt ôn thành công. Ví dụ thứ Hai tự nhớ đúng lần đầu thì hẹn thứ Ba, thứ Ba lại tự nhớ đúng thì hẹn thứ Sáu. Đặt dãy trong cấu hình để chỉnh được.
3. Trả lời sai hoặc chọn “Em chưa biết” đưa mục đó trở về bậc đầu và hẹn ngày mai, đồng thời có thể cho thử lại sau 2–3 câu khác trong buổi hiện tại. Đúng khi có gợi ý cũng hẹn ngày mai và giữ bậc hiện tại. Câu chưa chấm đợi kết quả phù hợp mới cập nhật kỹ năng liên quan.
4. Mỗi kỹ năng của một nghĩa chỉ được tăng bậc tối đa một lần trong cùng ngày học. Sửa đúng ngay sau khi vừa được xem đáp án là **luyện lại**. Nếu em chỉ chọn đúng nghĩa, chỉ cập nhật kỹ năng nhận nghĩa. Khi em trả lời sai ở một lượt độc lập về sau, đưa lịch của chính kỹ năng đó về ôn sớm.
5. Ưu tiên các từ đến hạn, quá hạn và hay nhầm. Nếu em nghỉ vài hôm, dàn từ tồn theo các buổi vừa sức. Cho người kèm chọn khối lượng hoặc để em học thêm. Luôn phân biệt **từ người kèm đã giao cho hôm nay** với **từ cũ được gợi ý ôn**. Khi một nghĩa xuất hiện ở cả hai phần, dùng chung một lượt làm nếu mục tiêu trùng và ghi tiến độ mỗi nơi đúng một lần.

### Sổ từ, sổ lỗi và ôn kiểm tra

- **Sổ từ.** Tìm kiếm bằng tiếng Anh hoặc tiếng Việt. Lọc theo từ nền, bộ sách/Unit, từ gặp trong bài tập, nguồn nhập, cần ôn, đã tự nhớ và từ em đánh dấu. Trang chi tiết có audio, ví dụ gốc, câu em tự đặt, lịch ôn tiếp theo, lịch sử và cuộc trao đổi liên quan.
- **Sổ lỗi.** Từ một lượt sai, lưu câu hỏi gốc, câu em trả lời, cách dùng đúng và loại lỗi như chính tả, nghĩa, chiều của hành động, cụm từ, giới từ, hoặc chưa nghe ra. Cho luyện một câu mới cùng mục tiêu. Các từ trong sổ lỗi liên kết về thẻ từ và bài gốc.
- **Ôn kiểm tra trên lớp.** Chọn Unit hoặc bộ do người kèm giao, nhập ngày kiểm tra. Có chế độ luyện với gợi ý và chế độ làm thử. Khi làm thử, lưu tiến độ, giữ đáp án và lời giải đến lúc nộp. Sau khi nộp, xem từng lỗi và tạo buổi ôn từ các mục sai. Phạm vi từ lấy từ các bộ đã được giao.
- **Hỏi em 5 phút.** Trong trang người kèm, chọn tối đa 5 từ đáng hỏi dựa trên lịch ôn và lỗi. Tạo câu hỏi để tôi đọc trực tiếp cho em, cho tôi tự mở đáp án rồi ghi “Tự trả lời / Có gợi ý / Ôn lại”. Lưu rõ đây là lượt hỏi miệng do người kèm ghi. Nếu chỉ có hai từ phù hợp thì hiển thị hai từ.

### Báo cáo có số liệu truy ngược được

- **Phía em** thấy số buổi đã học, từ đang tiến bộ, việc đã làm được tuần này và từ cần ôn tiếp. **Phía tôi** thấy bài chờ xem, câu đang chờ trả lời, từ hay nhầm, khả năng nhận nghĩa/tự viết/nghe/dùng trong câu, và danh sách từ để kèm cuối tuần. Bấm một con số phải mở được danh sách tạo nên con số đó.
- Chỉ số **Tự nhớ sau ít nhất 7 ngày** mặc định đo bài tự gõ từ. Trong khoảng báo cáo, lấy lượt tự gõ đầu tiên đủ điều kiện của mỗi nghĩa sau ít nhất 7 ngày kể từ lần ôn/xem đáp án nghĩa đó trước đó. Hỏi trước khi lộ đáp án. Mẫu số là số nghĩa được thử đủ điều kiện, tử số là số nghĩa trả lời đúng ngay và không dùng gợi ý. Ví dụ 12/16 tương ứng 75%. Khi chưa có lượt đủ điều kiện, hiện **Chưa đủ dữ liệu**. Có thể tách kỹ năng khác thành chỉ số riêng với tên đúng.
- Gắn “Tự nhớ vững” theo từng kỹ năng khi đã tự đưa ra đáp án đúng ở ít nhất hai ngày khác nhau, trong đó có một lượt đủ khoảng cách 7 ngày. Với bài có lựa chọn, gọi tiến bộ tương ứng là **Nhận ra nghĩa**. Xem thẻ, nghe mẫu và sửa ngay sau khi xem đáp án là các hoạt động luyện tập. Khi một kết quả do đề lỗi bị loại, tính lại các chỉ số liên quan.

## 6. Tương tác hai chiều và thông báo

Đây là luồng bắt buộc phải chạy xuyên suốt trên hai tài khoản và hai thiết bị.

1. Trong khi làm bài, em bấm **Hỏi về câu này**. Một bảng nhỏ mở trên màn hình, giữ nguyên phần em đang gõ. Em có thể chọn **Em chưa hiểu nghĩa**, **Vì sao câu này sai?**, **Câu này quá khó**, hoặc viết tự do.
2. Khi gửi, tạo cuộc trao đổi gắn với lớp riêng, bài, phiên bản câu hỏi, từ/nghĩa và lượt trả lời liên quan. Chụp lại ngữ cảnh cần thiết để sau này câu hỏi vẫn dễ hiểu. Em được tiếp tục học ngay.
3. Người kèm thấy số chưa đọc và hàng đợi **Em đang cần giúp**. Khi mở, thấy ngay đề, đáp án em đã nhập, các gợi ý em đã dùng và tin nhắn. Có nút **Trả lời**, **Đề nghị em thử lại** hoặc **Đính chính câu hỏi**.
4. Em nhận thông báo trong ứng dụng. Bấm thông báo mở đúng cuộc trao đổi, kể cả khi bài đã nộp. Em có thể trả lời, nộp câu đã sửa hoặc bấm **Em đã hiểu**. Hiển thị câu cũ bên trên câu sửa cùng các mốc thời gian. Nếu em vẫn còn thắc mắc, em mở lại cuộc trao đổi được.
5. Tách trạng thái học của bài, trạng thái đã đọc của thông báo và trạng thái xử lý câu hỏi. Một bài đã nộp vẫn có thể có câu đang chờ giải thích. Thông báo gồm **Bài mới**, **Câu hỏi mới**, **Đã trả lời**, **Cần thử lại**, **Bản sửa mới**, **Bài đã nộp**, **Đã nhận xét**. Gộp các thông báo lặp từ cùng một hành động. Chỉ người nhận thấy thông báo của mình.
6. Khi cả hai đang mở app, phản hồi mới xuất hiện mà vẫn giữ nội dung đang gõ. Khi một người quay lại sau, tải lại từ dữ liệu đã lưu. Cho mở toàn bộ trao đổi liên quan khi đang ở trong thẻ từ. Trên điện thoại, có cách đóng bảng hỏi để quay đúng vị trí trong bài.

**Kịch bản mẫu để xây giao diện hội thoại.** Em viết *I’m interested on music.* Người kèm chỉ vào chữ *on*, giải thích “Mình dùng **interested in** nhé. Em thử đổi sang một sở thích khác xem.” Em gửi *I’m interested in photography.* Người kèm chọn **Đã dùng đúng sau góp ý**. Hai tài khoản đều xem được cả hai câu trong đúng ngữ cảnh. Trang tiến bộ ghi nguồn đánh giá và mức hỗ trợ. Việc chỉ mở xem tin nhắn đánh dấu đã đọc.

## 7. AI, nhập ảnh và nội dung cá nhân hóa

Ưu tiên lần lượt **ảnh vở → bài nháp**, **nhận xét câu em tự viết**, rồi **đoạn đọc theo sở thích**. Triển khai cả ba theo khả năng của môi trường. Các thao tác nhập tay, giao bài, học, ôn và trao đổi phải chạy độc lập với dịch vụ AI.

| Tác vụ | Đầu vào và đầu ra mong muốn | Quyền quyết định / cách xử lý lỗi |
|---|---|---|
| Đọc ảnh và soạn thẻ | Ảnh do người kèm chọn, vùng cắt và chữ nhận diện. Đầu ra gồm từ/cụm, nghĩa trong ngữ cảnh, từ loại, một ví dụ ngắn, bản dịch, cụm đi cùng và mục cần kiểm tra lại. | Cho so chữ với ảnh, sửa từng dòng rồi chọn **Dùng các mục đã duyệt**. Nếu ảnh mờ, đánh dấu chỗ chưa chắc. Luôn có nhập/dán văn bản. |
| Tạo câu luyện | Chỉ dùng từ mục tiêu, nghĩa, mức hỗ trợ và ngữ cảnh do người kèm chọn. Trả về loại câu, đề, đáp án chấp nhận, gợi ý và lời giải tiếng Việt. | Trước khi đưa vào bài, kiểm tra thiếu trường, câu có nhiều đáp án, ví dụ dùng sai nghĩa và trùng đề cũ. Người kèm được sửa hoặc thay ví dụ. Khi thiếu ví dụ đáng tin, đánh dấu cần bổ sung. |
| Góp ý câu học sinh | Nhận từ mục tiêu, đề đang làm và câu em viết. Phản hồi tối đa 1–2 điểm cần sửa. Nêu phần em đã dùng đúng, một cách sửa giữ ý của em, giải thích ngắn bằng tiếng Việt và mời thử lại. | Hiện nhãn **Gợi ý của AI**. Với nhiều cách diễn đạt hợp lệ hoặc câu còn mơ hồ, cho chọn **Nhờ người kèm xem**. Giữ riêng kết quả đã chấm bằng đáp án rõ và nhận xét mở. |
| Đọc theo sở thích | Em tự chọn chủ đề như âm nhạc, thể thao, phim, động vật hoặc viết sở thích của mình. Tạo đoạn 50–90 từ với 3–5 từ mục tiêu đã được giao, 2 câu hỏi hiểu bài, một câu để em dùng lại một từ và nút nghe nếu có audio. | Cho em chạm xem nghĩa của từ mục tiêu sau khi đọc. Từ lạ khác chỉ được lưu vào **Muốn học** nếu em chọn. Lần sau có thể tạo ngữ cảnh mới với chính các từ ấy. |

- Đặt các tác vụ AI/nhận diện ảnh sau API phía máy chủ, có kiểm tra phiên, vai trò, kích thước đầu vào và định dạng trả về. Gửi phần ngữ cảnh vừa đủ cho tác vụ. Lưu ảnh trong vùng riêng của lớp nếu cần giữ để đối chiếu. Để người kèm bỏ ảnh nguồn sau khi duyệt.
- Chỉ gọi tác vụ tạo nội dung khi người dùng yêu cầu hoặc ở bước đã được cấu hình rõ. Dùng lại bản nháp đã tạo khi tải lại trang. Giữ nguyên dữ liệu người dùng nhập nếu AI lỗi, phản hồi chậm hoặc trả sai cấu trúc, và hiển thị lựa chọn thử lại hay tiếp tục thủ công.
- Khi môi trường chưa có khóa AI, ghi trạng thái rõ tại đúng nút cần dịch vụ. Người kèm vẫn tạo được thẻ và giao bài, em vẫn gửi câu để người kèm nhận xét. Nếu có dữ liệu mẫu soạn sẵn cho bản trình diễn, ghi **Ví dụ soạn sẵn**. Mọi nhãn “Đã tạo từ ảnh”, “AI đã nhận xét” và “Đã lưu” phải tương ứng với thao tác thật đã thành công.

## 8. Cấu trúc triển khai và dữ liệu

Nếu đã có project, đọc cấu trúc và tái sử dụng phần đang chạy. Với project mới, dùng **React + TypeScript + Vite**, **Supabase Auth/Postgres/Storage** và **Vercel** cho frontend cùng các API server-side cần giữ bí mật. Tạo cấu hình riêng cho Góc Từ. Giữ các phiên bản phụ thuộc tương thích với môi trường và khóa phiên bản bằng lockfile. Chia mã theo tính năng để dễ bảo trì.

### Đường dẫn người dùng

| Khu vực | Màn hình cần truy cập trực tiếp được |
|---|---|
| Vào lớp | Đăng nhập, nhận lời mời, đặt lại mật khẩu, thiết lập tên hiển thị. Sau khi đăng nhập, về đúng màn hình theo vai trò, hoặc tiếp tục liên kết hợp lệ vừa mở. |
| Em học | Hôm nay, chi tiết bài, phiên học, kết quả, sổ từ, chi tiết một nghĩa, sổ lỗi, ôn kiểm tra, tiến bộ, thông báo/cuộc trao đổi. |
| Người kèm | Tổng quan hôm nay, lịch và danh sách bài, soạn/xem trước, chi tiết bài đã giao, kho từ, duyệt mục em muốn học, hộp câu hỏi, bài chờ xem, tiến bộ và hỏi miệng 5 phút. |
| Chung | Cài đặt tên hiển thị và cách xưng hô, thiết bị âm thanh nếu hỗ trợ, mục tiêu buổi học, đăng xuất. Chỉ người kèm sửa các cấu hình giao bài và ghép tài khoản. |

### Các nhóm dữ liệu tối thiểu

| Nhóm | Quan hệ và thuộc tính cần giữ |
|---|---|
| Lớp riêng, thành viên, lời mời | Liên kết hai định danh xác thực với cùng lớp và đúng vai trò. Lời mời có thời hạn, người nhận, trạng thái sử dụng. Quyền gắn vai trò được kiểm tra phía máy chủ. |
| Nguồn từ, Unit, nghĩa, ví dụ | Một từ có thể có nhiều nghĩa. Một nghĩa được dùng lại trong nhiều bài/Unit. Lưu nội dung đã duyệt, cụm từ, đáp án biến thể, audio nếu có, nguồn nhập và danh sách người học đề xuất. |
| Bài, mục trong bài, phiên bản | Người giao, người học, ngày khả dụng, trạng thái, lời nhắn, mục tiêu, thứ tự, câu bắt buộc, phiên bản và nội dung dùng để chấm tại thời điểm giao. Bài ôn thêm trỏ về bài hoặc lỗi gốc khi có. |
| Phiên học, lượt trả lời, bản sửa | Lưu nội dung gốc, loại bài, kỹ năng, đáp án, đã dùng gợi ý hay chưa, kết quả, thời điểm, phiên bản và mã yêu cầu ổn định. Có thể dựng lại diễn biến một câu và tiếp tục trên thiết bị khác. |
| Lịch ôn, lỗi, tiến độ | Mỗi học sinh có từng bản ghi theo nghĩa và kỹ năng, gồm bậc, hạn ôn tiếp, lần thử độc lập, lần tiếp xúc gần nhất và nguồn kết quả. Lượt làm là căn cứ để tính lại báo cáo. |
| Cuộc trao đổi, tin nhắn, thông báo | Gắn với người gửi, người nhận, lớp, bài, nghĩa/lượt làm. Giữ nội dung phiên bản câu được hỏi, trạng thái đã đọc, mốc thời gian và liên kết mở đúng chỗ. |
| Nháp nhập ảnh/AI | Trạng thái trích xuất, nội dung gợi ý, mục được người kèm duyệt và quan hệ tới thẻ đã tạo. Tách nháp khỏi dữ liệu học đã công bố. |

Thêm khóa duy nhất cho quan hệ thành viên, tiến độ theo kỹ năng và các thao tác cần chống lặp. Có chỉ mục cho bài theo ngày, từ đến hạn, câu hỏi đang chờ và thông báo của người nhận. Dữ liệu mẫu tách khỏi dữ liệu hai người dùng thật. Dùng migration có phiên bản và cách khởi tạo một lớp trống.

### Các quy tắc bắt buộc khi kết nối hai thiết bị

- Dùng cơ sở dữ liệu làm nguồn chính. Kiểm tra vai trò, quan hệ thành viên và phạm vi bản ghi ở phía máy chủ/Postgres. Áp dụng RLS cho các bảng ứng dụng và quyền đọc ảnh riêng tương ứng. Frontend chỉ dùng cấu hình công khai phù hợp. Khóa dịch vụ và khóa AI chỉ ở server. Bảo vệ cả đường dẫn trực tiếp tới dữ liệu nháp, bài tương lai và đáp án làm thử trước khi nộp.
- Khi nhận tín hiệu realtime, tải phần dữ liệu đã thay đổi, đối chiếu phiên bản và giữ nội dung đang gõ. Khi realtime tạm ngắt, tải lại lúc app lấy lại focus và có cách làm mới. Lưu thời điểm tuyệt đối nhất quán và so sánh ngày giao/ôn theo múi giờ lớp.
- Giao bài, gửi tin nhắn, lưu câu, nộp bài và giao ôn lại đều chịu được bấm lặp, mất phản hồi giữa chừng và thử lại. Tạo một mã cho mỗi ý định gửi, giữ mã đó khi retry. Ghi kết quả chính cùng các thay đổi liên quan trong một giao dịch khi cần. Một lần trả lời thành công chỉ tác động lịch ôn và số đếm một lần.
- Tự lưu nháp và lưu từng lượt khi có mạng. Phân biệt **Đang lưu**, **Đã lưu** và **Chưa gửi**. Nếu mạng rớt, giữ nội dung chưa gửi theo đúng tài khoản trên thiết bị, cho thử lại khi có mạng và đối chiếu với server. Khi đăng xuất, bảo vệ dữ liệu nháp riêng trên thiết bị dùng chung. Chỉ báo **Đã nộp** sau xác nhận của server.
- Câu người kèm đang sửa và câu em gửi lại đều có lịch sử. Nếu hai tab cùng mở, tiếp tục từ vị trí chưa hoàn thành có dữ liệu mới nhất. Cho cập nhật nháp có kiểm tra phiên bản để tránh mất phần sửa. Hạn chế lưu thông tin cá nhân trong log và tránh đưa nội dung cuộc trao đổi vào trang công khai.

## 9. Dữ liệu mẫu có ý nghĩa để trải nghiệm ngay

Tạo một lớp mẫu **chỉ trong môi trường phát triển** với hai tài khoản thử tách biệt. Cho người chạy dự án cách khởi tạo chúng bằng lệnh hoặc hướng dẫn ngắn. Khi dùng ngày tương đối, lấy “hôm nay” theo giờ Việt Nam tại lúc tạo dữ liệu. Tách rõ đường khởi tạo dữ liệu mẫu và đường khởi tạo lớp thật trống.

**Một bộ học minh họa** có thể dùng các thẻ dưới đây. Duy trì tính nhất quán giữa câu tiếng Anh, nghĩa tiếng Việt và đối tượng đang làm hành động.

| Từ/cụm | Nghĩa dùng trong bài | Ví dụ do ứng dụng soạn |
|---|---|---|
| borrow | mượn | Can I borrow your pen? |
| lend | cho mượn | Can you lend me your pen? |
| prepare for | chuẩn bị cho | We need to prepare for the English test. |
| take part in | tham gia | I want to take part in the school play. |
| return | trả lại | Please return the book to Lan. |
| improve | cải thiện | I read short stories to improve my English. |
| environment | môi trường | We can help protect the environment. |
| be interested in | thích, có hứng thú với | I’m interested in photography. |
| bring | mang đến | Please bring your notebook to class. |
| join | tham gia, gia nhập | My sister wants to join the music club. |

**Bố trí lớp mẫu.** Giao bốn mục đầu cho hôm nay với lời nhắn “Hôm nay em để ý ai mượn và ai cho mượn nhé.” Sáu mục còn lại đã học ở các ngày trước và đến hạn ôn. Có một bài đã nộp với câu *I’m interested on music*, một trao đổi đang chờ người kèm trả lời, một bài nháp và một bài lên lịch cho ngày mai. Cho người dùng thử toàn bộ đường đi từ sửa câu đến nhận thông báo. Dữ liệu mẫu hiển thị thông qua cùng các truy vấn và quy tắc của ứng dụng thật.

**Ba cảnh phải nhìn đẹp với dữ liệu thật.**

- Điện thoại mới vào buổi học thấy một thẻ bài hôm nay rõ chữ, lời nhắn của người kèm, một nút bắt đầu nổi bật và số từ đến hạn. Khi không có bài nào, hiện lời giải thích và hành động phù hợp như ôn lại hoặc mở sổ từ.
- Người kèm trên laptop dán tám dòng từ. Bố cục vẫn dễ quét khi một từ trùng, một từ thiếu nghĩa và một thẻ có ví dụ dài. Bản xem trước bên cạnh phản ánh chỉnh sửa vừa làm.
- Học sinh nhận được lời giải đáp giữa buổi. Em đọc, gửi câu sửa rồi quay lại đúng câu đang làm. Kiểm tra cả trạng thái bàn phím mở và thông báo chưa đọc đã giảm.

## 10. Ca nghiệm thu cụ thể

Dùng test tự động cho logic lịch ôn, chấm đáp án, quyền truy cập, chống trùng và các luồng hai vai trò. Kết hợp kiểm tra trình duyệt thực cho giao diện, âm thanh, nhập liệu và khả năng tiếp tục sau lỗi. Kiểm thử với hai phiên đăng nhập độc lập, không dựa vào một nút chuyển vai trong cùng phiên.

| # | Tình huống | Điều kiện đạt |
|---|---|---|
| 01 | Khởi tạo lớp và mời học sinh | Hai người đăng nhập độc lập, vào đúng giao diện. Liên kết đã sử dụng hoặc hết hạn có trạng thái rõ. Lớp mới trống thấy hành động bắt đầu thích hợp. |
| 02 | Admin dán bốn từ, sửa nghĩa, xem trước, bấm giao hai lần | Chỉ có một bài và một thông báo cho cùng thao tác. Nội dung trên máy em khớp bản admin duyệt. Chế độ xem trước giữ nguyên số lượt học. |
| 03 | Nháp và bài giao cho ngày mai | Hôm nay chỉ người kèm xem được nội dung tương lai. Sau nửa đêm theo giờ lớp, bài đã lên lịch tự xuất hiện đúng ngày, kể cả khi người kèm đang đăng xuất. |
| 04 | Nhập từ đã học và từ đồng dạng khác nghĩa | Cùng từ và nghĩa dùng lại lịch sử. Nghĩa khác có thẻ riêng. Cụm nhiều từ được giữ nguyên khi nhập, hiển thị và chấm. |
| 05 | Làm ba câu trên điện thoại rồi mở máy khác | Tiếp tục ở mục phù hợp. Câu đã lưu, gợi ý đã mở và trạng thái bài khớp trên hai máy. |
| 06 | Chọn đúng nghĩa nhưng tự gõ sai | Bảng tiến bộ cho thấy chênh lệch hai kỹ năng. Lịch ôn ưu tiên kỹ năng tự gõ. Học sinh nhận phản hồi đúng loại lỗi. |
| 07 | Gõ gần đúng, dùng biến thể hoặc đáp án nghĩa tương đương | Lỗi *enviroment* có phản hồi chỉ rõ chữ thiếu. Biến thể hợp lệ đã duyệt được tính đúng. Sửa sau lời giải được ghi là luyện lại. |
| 08 | Ôn đúng liên tiếp, sai, dùng gợi ý và ôn lại cùng ngày | Đối chiếu được ngày hẹn với dãy khoảng cách trong mục 5. Luyện ngay sau khi xem đáp án và gửi lặp không làm tăng bậc. |
| 09 | Nhiều từ quá hạn, hôm nay chưa có bài mới | Em vào được **Ôn nhanh 3 phút**. Phần tồn chia được thành buổi vừa sức. Từ mới do em đề xuất vẫn chờ người kèm duyệt và giao. |
| 10 | Em hỏi về một câu, người kèm trả lời, em gửi bản sửa | Hai máy nhận đúng thông báo. Bấm mở đúng đề và câu trả lời ban đầu. Cả hai thấy lịch sử và bản sửa, kể cả sau khi tải lại. |
| 11 | Nộp bài còn một cuộc trao đổi mở, sau đó giao ôn hai từ | Bài vẫn nộp được khi các mục bắt buộc đã xử lý. Người kèm lọc được câu hỏi mở. Bài ôn riêng chỉ chứa đúng hai mục được chọn. |
| 12 | Mất mạng khi gửi tin nhắn, trả lời câu hoặc nộp bài | Nội dung đang gõ được giữ. Khi thử lại sau khi có mạng, kết quả và thông báo được ghi đúng một lần. Nhãn trạng thái trên giao diện đúng với dữ liệu đã lưu. |
| 13 | Làm thử theo Unit và nộp bài | Trong lúc làm thử, đáp án và lời giải được giữ tới lúc nộp. Sau khi nộp, xem được từng lỗi và có thể bắt đầu ôn các mục đó. |
| 14 | Mở báo cáo tuần và chi tiết chỉ số 7 ngày | Số đếm khớp danh sách có thể mở. Fixture có 16 nghĩa đủ điều kiện, 12 đúng độc lập cho ra 12/16. Lượt có gợi ý tính vào số được thử, không được ghi tự nhớ đúng. Mẫu số bằng 0 hiện “Chưa đủ dữ liệu”. |
| 15 | Người kèm mở **Hỏi em 5 phút** | Có tối đa 5 câu thực sự phù hợp. Người kèm tự mở đáp án và lưu kết quả hỏi miệng, kết quả mang đúng nguồn. |
| 16 | Nhập ảnh mờ, AI trả lỗi, môi trường thiếu khóa, thiết bị thiếu audio | Có cách sửa chữ OCR, nhập tay, gửi câu cho người kèm hoặc làm hoạt động chữ tương ứng. Điểm nghe vẫn phản ánh đúng hoạt động đã thực hiện. |
| 17 | Tạo đoạn đọc theo sở thích | Đoạn đọc dùng đúng nghĩa của các từ đã duyệt. Trả lời được câu hỏi, lưu từ lạ vào danh sách đề xuất và giữ nguyên quyền giao từ của người kèm. |
| 18 | Sửa nội dung sau khi em đã làm và mở lại cuộc trao đổi cũ | Đề cũ, đáp án gốc và bản sửa của em xem lại được. Câu bị đính chính có ghi chú, số liệu được tính theo chính sách đã chọn. |
| 19 | Kiểm tra quyền bằng các tài khoản và bản ghi thử độc lập | Học sinh chỉ thấy dữ liệu được cấp và nội dung đã mở. Vai trò admin, ảnh riêng, bài nháp và dữ liệu của lớp thử khác được giới hạn đúng ở backend. |
| 20 | Kiểm tra giao diện và đường đi bằng bàn phím | Ở 390 px và 1440 px, thực hiện được cả ba cảnh ở mục 9. Ở 360 px và 768 px, không có cuộn ngang ngoài ý muốn. Nút loa, modal hỏi bài, phản hồi đúng/sai, bàn phím điện thoại và focus đều dùng được. |

## 11. Cách triển khai và bàn giao

1. **Dựng một vòng dùng thật sớm.** Đọc repo, tạo hệ thống màu/chữ, cơ sở dữ liệu, xác thực và seed. Hoàn thành trước đường đi **tôi giao 4 từ → em học 1 từ → em hỏi → tôi trả lời → em đọc trên thiết bị khác**. Dùng vòng này để quyết định cấu trúc màn hình.
2. **Hoàn thiện phần học.** Thêm các dạng luyện, cơ chế chấm, lịch ôn, lưu giữa buổi, sổ từ/sổ lỗi, bài kiểm tra, thống kê và hỏi miệng 5 phút. Viết test cho các trường hợp ở trên trước khi coi phần tính toán đã hoàn tất.
3. **Hoàn thiện công việc của người kèm.** Soạn hàng loạt, xem trước, lịch giao, duyệt đề xuất, phiên bản bài, hộp câu hỏi, nhận xét, giao ôn và báo cáo có thể bấm xem chi tiết.
4. **Tích hợp AI và tinh chỉnh giao diện.** Hoàn tất nhập ảnh, sửa câu và đoạn đọc qua API có cấu hình. Tự mở ứng dụng ở desktop và mobile, chạy các tình huống đủ dữ liệu, trống, lỗi mạng, câu chữ dài, thiết bị thiếu audio. Sửa những chi tiết gây khó đọc hoặc khó thao tác.
5. **Bàn giao bản chạy được.** Cung cấp mã nguồn, migration, dữ liệu demo tách biệt, file cấu hình môi trường mẫu, hướng dẫn ngắn để chạy local, khởi tạo hai tài khoản, nối dịch vụ thật và cấu hình khi triển khai lên Vercel. Nêu rõ biến nào công khai, biến nào ở server. Dùng môi trường local hoặc dự án riêng cho các phép thử. Giữ bí mật thật ngoài mã nguồn và dữ liệu mẫu.
6. Chạy kiểm tra kiểu, lint nếu dự án có, test nghiệp vụ, test hai vai trò và production build. Báo kết quả đã chạy, màn hình đã xem ở từng kích thước và phần tích hợp nào còn cần khóa dịch vụ hoặc phép thử trên thiết bị thật. Nếu môi trường giới hạn một tích hợp bên ngoài, hoàn thiện những luồng độc lập và bàn giao chính xác bước cấu hình còn lại.

Hãy bắt đầu triển khai trong workspace hiện tại. Mặc định tên app là **Góc Từ**, múi giờ Việt Nam, hai tài khoản riêng và mọi từ mới do người kèm bấm giao. Khi bàn giao, hãy chỉ rõ cách tôi đăng nhập ở hai cửa sổ, giao bài đầu tiên và nhận được câu hỏi đầu tiên của em.
