# Nhật ký giao việc

- **Sinh viên:** Đỗ Đức Mạnh
- **Lớp:** HN_KS24_CNTT2
- **Bài tập:** Session 13 - Ex09 (`[Nâng cao] Tách phần lịch ra file riêng`)
- **Repository:** `https://github.com/domanh09012006/CNTT2_AIDD_Session13_C1`

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | Bước 1: Sao chép `starter-booking-app` sang thư mục mới `CNTT2_AIDD_Session13_Ex09`, đọc `AGENTS.md`, `package.json`, `server/`, `tests/`, frontend và `templates/ai-log.md`; tạo `evidence/`, cập nhật `.gitignore` loại trừ `node_modules/`, `.env`; khởi tạo Git và commit `chore: baseline from starter-booking-app`. | Đã sao chép nguyên vẹn mã nguồn sang `CNTT2_AIDD_Session13_Ex09`, giữ nguyên bản gốc `starter-booking-app`, bổ sung `.env`/`.env.*` vào `.gitignore`, cài `npm install`, tạo `evidence/` và commit baseline `53172b3` (20 tệp). | Kiểm tra `git status`, `git show --stat`, xác nhận `starter-booking-app` không bị thay đổi và `.gitignore` không chứa BOM. |
| 2 | Bước 2: Rà soát các đường API và nhánh chưa có test trong `server/index.js`, viết ít nhất 3–4 characterization tests giữ hành vi hiện tại (không sửa code ứng dụng), chạy `npm test` lưu vào `evidence/01-test-before-refactor.txt` và commit riêng trước refactor. | Đã lập danh sách 11 nhánh chưa có test, bổ sung 7 test giữ hành vi trong `tests/bookings.characterization.test.js` (tổng 34 test, 4 suite, 34 pass, 0 fail, 0 skipped), lưu `evidence/01-test-before-refactor.txt` và commit `70bd6db`. | Chạy `node --test` trực tiếp xác nhận 34/34 xanh; kiểm tra `git show --stat 70bd6db` chỉ chứa file test mới và `evidence/01-test-before-refactor.txt`, không đụng vào `server/` hay `src/`. |
| 3 | Bước 3: Tách toàn bộ đường API và logic lịch từ `server/index.js` sang `server/bookings.js`, không sửa thư mục `tests/`, không sửa hành vi lạ đã ghi nhận; chạy `npm test` lưu vào `evidence/02-test-after-refactor.txt`, lưu `git diff --stat` vào `evidence/03-git-diff-stat.txt` và commit refactor. | Đã tạo `server/bookings.js` (chứa `attachBookedSlots`, `readRawBody`, 4 handler và `handleBookingRoutes`), rút gọn `server/index.js` (`2 files changed, 242 insertions(+), 208 deletions(-)`), lưu đủ 2 tệp bằng chứng và commit `771e45b`. | Đối chiếu `01-test-before-refactor.txt` và `02-test-after-refactor.txt` (cùng 34/34 pass, 0 fail, 0 skipped); chạy `git diff tests/` xác nhận trống hoàn toàn; xem `evidence/03-git-diff-stat.txt` chỉ có `server/bookings.js` và `server/index.js`. |
| 4 | Bước 4: Khởi chạy web và server của `CNTT2_AIDD_Session13_Ex09`, thực hiện 3 thao tác bắt buộc (đặt lịch mới, hủy 1 lịch đơn, hủy 1 chuỗi lịch lặp) và chụp bằng chứng vào `evidence/04-ui-dat-lich.png`, `evidence/05-ui-huy-mot-lich.png`, `evidence/06-ui-huy-chuoi-lap.png`; tắt server và giữ dữ liệu mẫu sạch. | Đã `npm run build` và chạy script Node.js tạm (ngoài repo) điều khiển Chrome headless qua CDP thao tác trực tiếp trên UI React nối server thật (dùng CSDL SQLite tạm để không làm bẩn `server/data.db`), chụp đủ 3 ảnh màn hình. | Mở xem trực tiếp cả 3 tệp PNG kiểm tra chữ tiếng Việt, trạng thái `Đã đặt` / `Đã hủy`, nút `Hủy lịch` biến mất sau khi hủy; kiểm tra `Test-Path server/data.db` là `False` và không có script tạm trong repo. |
| 5 | Bước 5: Hoàn thiện `answers.md` (4 bảng), `ai-log.md` (thông tin sinh viên, nhật ký, danh sách bằng chứng), kiểm tra không có `node_modules/`, `.env`, mật khẩu/khóa API rồi commit `Submit homework` và đẩy lên GitHub `https://github.com/domanh09012006/CNTT2_AIDD_Session13_C1`. | Đã biên soạn đầy đủ `answers.md` và `ai-log.md` mã hóa UTF-8, chạy kiểm tra cuối, commit `Submit homework`, đổi nhánh `main` và đẩy lên remote `github`. | Kiểm tra `git status`, `git ls-files`, `git log --oneline --stat` và xác nhận kết quả `git push -u github --all`. |

## 2. Một chỗ agent làm lệch hoặc làm thiếu

- **Lệch gì:**
  1. Ở Bước 1, khi tạo `.gitignore` bằng `Set-Content -Encoding UTF8` của PowerShell 5.1, tệp có nguy cơ dính UTF-8 BOM ở đầu dòng.
  2. Ở Bước 1, lệnh `npm install` tự động thêm 3 dòng `"engines": {"node": ">=22.13.0"}` vào `package-lock.json`, gây thay đổi ngoài phạm vi trước commit test.
  3. Ở Bước 4, lần chạy đầu tiên của script chụp UI headless gặp lỗi `SyntaxError: Identifier 'times' has already been declared` khi chạy Flow 3 vì biến `const times` ở Flow 1 và Flow 3 cùng nằm trong scope toàn cục của `Runtime.evaluate`.
- **Phát hiện bằng cách nào:**
  1. Kiểm tra lại cách mã hóa của PowerShell 5.1 trước khi chuyển bước.
  2. Quan sát đầu ra `git status --short` hiện `M package-lock.json` và xem `git diff package-lock.json`.
  3. Lỗi báo trực tiếp từ CDP `Runtime.evaluate` trong console khi chạy script tạm.
- **Đã xử lý và kiểm lại ra sao:**
  1. Ghi lại `.gitignore` chuẩn UTF-8 không BOM và `git commit --amend --no-edit` ngay trên commit baseline `53172b3`.
  2. Khôi phục `package-lock.json` bằng `git checkout -- package-lock.json` trước khi commit Bước 2, đảm bảo commit test `70bd6db` chỉ chứa file test mới và `evidence/01-test-before-refactor.txt`.
  3. Bọc các đoạn mã `Runtime.evaluate` trong IIFE `(() => { ... })()` ở script tạm ngoài repo rồi chạy lại; cả 3 luồng giao diện chạy thành công và đã mở xem xác nhận từng ảnh PNG.

## 3. Danh sách tệp bằng chứng trong `evidence/`

| Tệp | Nội dung |
|---|---|
| `evidence/01-test-before-refactor.txt` | Nguyên văn kết quả `node --test` trước refactor (4 suites, 34 tests, 34 pass, 0 fail, 0 skipped) |
| `evidence/02-test-after-refactor.txt` | Nguyên văn kết quả `node --test` sau refactor (4 suites, 34 tests, 34 pass, 0 fail, 0 skipped) |
| `evidence/03-git-diff-stat.txt` | Đầu ra `git diff --cached --stat` của commit refactor (chỉ `server/bookings.js` và `server/index.js`) |
| `evidence/04-ui-dat-lich.png` | Ảnh chụp giao diện đặt lịch mới thành công (`Họp kế hoạch Ex09`, `Đã đặt phòng`) |
| `evidence/05-ui-huy-mot-lich.png` | Ảnh chụp giao diện sau khi hủy lịch đơn (`Họp kế hoạch Ex09` → `Đã hủy`) |
| `evidence/06-ui-huy-chuoi-lap.png` | Ảnh chụp giao diện sau khi hủy chuỗi lặp từ buổi 2 (`22/03/2027` → `Đã đặt`, `29/03/2027` & `05/04/2027` → `Đã hủy`) |
