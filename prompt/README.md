# Sales AI Prompt Library — GĐPTNQ AI

Website tĩnh chạy tại route `/prompt/`, gồm 28 prompt biên tập sẵn.

## Cấu trúc

- `index.html` — giao diện chính.
- `assets/prompts.js` — dữ liệu 28 prompt.
- `assets/styles.css` — giao diện responsive.
- `assets/app.js` — tìm kiếm, lọc, sao chép, góp ý.
- `assets/config.js` — endpoint góp ý (`/api/prompt/feedback/`).
- `../api/prompt/feedback.js` — Vercel Serverless Function lưu góp ý vào Supabase (`public.edu_prompt_feedbacks`).
- `data/prompts.json` — dữ liệu nguồn dạng JSON.

## Chạy local

Từ thư mục gốc repo:

```bash
python -m http.server 4173 --directory prompt
```

Mở `http://localhost:4173/`.

## Deploy tại /prompt/

Website được deploy 100% trên **Vercel Production** (`daotao.banhmimahai.vn/prompt/`). Biến môi trường server-side bắt buộc trên Vercel:

```text
SUPABASE_URL=https://gbvetyusaaxrvyzzbygj.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<secret key — server-side only>
```

Bảng lưu góp ý trong Supabase: `public.edu_prompt_feedbacks` (bật & cưỡng chế RLS, chỉ `service_role` có quyền ghi/đọc). Không đưa `SUPABASE_SERVICE_ROLE_KEY` vào frontend, file JS, Git hoặc biến public.

## Nếu endpoint chưa cấu hình

Nếu môi trường chưa có biến Supabase, giao diện sẽ lưu góp ý thành bản nháp trong `localStorage` và báo rõ là chưa gửi được.

## Sao lưu cục bộ

Chạy lệnh sau tại gốc repo (khi đã đặt `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` trong `.env.local`):

```bash
npm run backup:supabase
```

Bản sao lưu JSON + CSV (UTF-8 BOM) + SHA-256 manifest được lưu tại `D:\TRILONG-backup\edu-banhmimahai-web\supabase_snapshots\`.

## QA trước deploy

- Kiểm desktop 1440px và mobile 390px.
- Kiểm tìm kiếm và 4 bộ lọc.
- Kiểm copy prompt.
- Kiểm mở rộng/thu gọn prompt.
- Kiểm gửi góp ý vào Supabase (`edu_prompt_feedbacks`).
- Kiểm không có token, đường dẫn local hoặc dữ liệu nhạy cảm trong bundle.
