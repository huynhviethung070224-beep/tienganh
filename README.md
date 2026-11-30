# Góc Từ

Sổ từ vựng tiếng Anh cho một người kèm và một học sinh. Múi giờ bài học là `Asia/Ho_Chi_Minh`. Mọi từ mới chỉ vào bài khi người kèm bấm giao.

## Chạy local

```bash
npm install
npm run dev
```

Mở http://localhost:5174. API nằm ở cổng 8787 và được Vite chuyển tiếp qua `/api`.

Lần chạy đầu tạo lớp mẫu trong `data/goc-tu.db`.

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Người kèm | anh@goctu.local | GocTu2026! |
| Học sinh | em@goctu.local | GocTu2026! |

## Hai cửa sổ

1. Cửa sổ người kèm: đăng nhập `anh@goctu.local`.
2. Cửa sổ riêng, hoặc hồ sơ trình duyệt riêng: đăng nhập `em@goctu.local`. Không có nút đổi vai trong cùng một phiên.
3. Em bấm **Bắt đầu học**, làm một câu, rồi **Hỏi về câu này**.
4. Anh mở **Câu hỏi**, trả lời. Em tải lại hoặc đợi vài giây, bấm thông báo để đọc đúng câu đó.

Bài mẫu hôm nay là “Ai mượn, ai cho mượn”, với 4 từ mới, 6 từ đến hạn ôn và lời nhắn về borrow/lend. Có sẵn một câu `I'm interested on music` đang chờ anh trả lời.

## Lệnh khác

```bash
npm test
npm run typecheck
npm run build
npm run demo:reset
npm run class:empty
```

`demo:reset` xóa dữ liệu local và tạo lại lớp mẫu. `class:empty` tạo lớp trống, in liên kết mời dùng một lần. Email và mật khẩu người kèm lấy từ `TUTOR_EMAIL` và `TUTOR_PASSWORD` nếu có.

## Biến môi trường

Xem `.env.example`.

| Biến | Ở đâu | Việc |
|---|---|---|
| `PORT`, `DATA_DIR` | máy chủ | Cổng API và thư mục SQLite, ảnh vở |
| `TUTOR_EMAIL`, `TUTOR_PASSWORD` | máy chủ | Tài khoản khi tạo lớp trống |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | máy chủ | Đọc ảnh, góp ý câu, đoạn đọc. Để trống thì các nút đó báo chưa có khóa; soạn tay, giao bài, học, ôn và hỏi đáp vẫn chạy |

Không có biến công khai cần nhúng vào frontend. Khóa AI không được đưa vào mã nguồn.

## Dữ liệu

Ứng dụng local dùng SQLite trong `data/`, với kiểm tra vai trò trên API. Schema nằm ở `server/schema.sql`. Đây là nguồn dữ liệu khi chạy trên máy. Supabase/Postgres và Vercel chưa được nối: bản này chạy một tiến trình Node để hai trình duyệt dùng chung bài học ngay, không cần tài khoản dịch vụ.

Khi môi trường có `AI_API_KEY`, các nút đọc ảnh, góp ý và đoạn đọc sẽ gọi API tương thích OpenAI. Nếu không có khóa, đoạn đọc ghi **Ví dụ soạn sẵn**.

Đặt lại mật khẩu ở local hiện liên kết ngay trên trang, vì chưa có dịch vụ gửi email.
