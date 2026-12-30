# Báo cáo bài tập Session 13 - Ex09: Tách phần lịch ra file riêng

- **Sinh viên:** Đỗ Đức Mạnh
- **Lớp:** HN_KS24_CNTT2
- **Dự án:** `CNTT2_AIDD_Session13_Ex09` (sao chép độc lập từ `starter-booking-app`, giữ nguyên bản gốc)

## Bảng 1: Danh sách các đường API và trường hợp chưa có test

Đối chiếu toàn bộ các route và nhánh xử lý trong `server/index.js` ban đầu với bộ test có sẵn (`tests/booking.api.test.js`, `tests/safety.api.test.js`, `tests/date.test.js` — tổng cộng 27 test):

| STT | Đường API / Nhánh xử lý | Trường hợp chưa có test trước đó | Đã bổ sung test? | Ghi chú |
|---|---|---|---|---|
| 1 | `GET /api/bookings` (không có `?owner`) và `?owner=<không tồn tại>`; `GET /api/rooms` (không có `?date`) | Chưa kiểm tra danh sách toàn bộ lịch mẫu (nhiều owner, thứ tự `date ASC, start_time ASC, id ASC`, đủ 10 trường JSON), trả về `[]` khi không có owner khớp, và `/api/rooms` không kèm `bookedSlots` khi thiếu `date` | ✅ Đã chọn (Test 1) | Bổ sung trong `tests/bookings.characterization.test.js` |
| 2 | `POST /api/bookings` (biên `weeks`, `owner` toàn khoảng trắng, trùng toàn bộ chuỗi) | Chưa kiểm tra `weeks: 13`, `weeks: 2.5`, thiếu `weeks`, `owner: '   '`, và nhánh `availableDates.length === 0` (409 cho cả `skipConflicts: false` và `true`) | ✅ Đã chọn (Test 2) | Bổ sung trong `tests/bookings.characterization.test.js` |
| 3 | `POST /api/bookings/:id/cancel` (body rỗng) & hủy lại lịch đã hủy ở tương lai | Chưa kiểm tra phương thức `POST` trên endpoint `/cancel` với body rỗng (`scope` mặc định `'single'`), và hành vi hủy lại lịch tương lai đã `'cancelled'` (`200`, `cancelledIds: []`) | ✅ Đã chọn (Test 3) | Bổ sung trong `tests/bookings.characterization.test.js` |
| 4 | `PATCH /api/bookings/:id/cancel` (`scope: 'following'` trên chuỗi quá khứ, lịch đơn, và `scope` lạ) | Chưa kiểm tra nhánh `candidates.length > 0 && cancelledIds.length === 0` (`409`), gọi `scope: 'following'` cho lịch đơn (`seriesId: null`), và giá trị `scope` không hợp lệ (`'all'`) rơi về `'single'` | ✅ Đã chọn (Test 4) | Bổ sung trong `tests/bookings.characterization.test.js` |
| 5 | `PATCH /api/bookings/:id/reschedule` (JSON hỏng, cấu trúc trả về, cập nhật DB, dời vào khung giờ đã hủy) | Chưa kiểm tra JSON lỗi `'{bad'` (`400`), đủ 4 trường response `{ok, id, startTime, endTime}`, dữ liệu lưu lại qua `GET /api/bookings` & `GET /api/rooms?date=...`, và dời giờ trùng vào lịch đã `'cancelled'` | ✅ Đã chọn (Test 5) | Bổ sung trong `tests/bookings.characterization.test.js` |
| 6 | Route / method không hỗ trợ & ID không phải số | Chưa kiểm tra `DELETE /api/bookings/1`, `PATCH /api/bookings/abc/cancel`, `POST /api/bookings/1/reschedule` (đều rơi về `404` chung `{error: 'Không tìm thấy'}`) | ✅ Đã chọn (Test 6) | Bổ sung trong `tests/bookings.characterization.test.js` |
| 7 | `POST /api/bookings` (không trim `owner`/`title`) | Chưa kiểm tra dữ liệu lưu thực tế có giữ nguyên khoảng trắng đầu/cuối của `owner` và `title` hay không | ✅ Đã chọn (Test 7) | Bổ sung trong `tests/bookings.characterization.test.js` |
| 8 | `GET /api/health` | Endpoint chỉ trả `{ok: true}`, mới chỉ được dùng để chờ server lên trong test helper chứ chưa có assert độc lập | Chưa chọn | Độ rủi ro thấp, không thuộc phần xử lý lịch |
| 9 | `POST /api/bookings` (đặt lịch trong quá khứ) | Cho phép tạo lịch ngày quá khứ (đang được test cũ tận dụng để tạo dữ liệu test hủy/đổi giờ lịch quá khứ) | Chưa chọn | Đã ghi nhận vào Bảng 2 |
| 10 | `PATCH /api/bookings/:id/reschedule` (trên 1 buổi thuộc chuỗi lặp) | Chưa kiểm tra đổi giờ 1 buổi trong chuỗi vẫn giữ nguyên `series_id` | Chưa chọn | Đã ghi nhận vào Bảng 2 |
| 11 | Static serving (`GET`/`HEAD` file trong `dist/`, chặn path traversal `403`, SPA fallback) | Không thuộc phạm vi route đặt lịch API | Chưa chọn | Không bị tách trong lần refactor này |

## Bảng 2: Các hành vi lạ / bất thường phát hiện ở code cũ

Tất cả các hành vi dưới đây đều được **giữ nguyên 100%, KHÔNG sửa** trong commit refactor (`771e45b`), tuân thủ đúng quy tắc bảo toàn hành vi của đề bài:

| STT | Vị trí / Endpoint | Hành vi lạ / bất thường hiện tại | Ảnh hưởng / Rủi ro tiềm ẩn | Đã khóa test? | Xử lý trong refactor |
|---|---|---|---|---|---|
| 1 | `POST /api/bookings` | Chỉ kiểm tra `trim() !== ''` nhưng khi `INSERT` vào SQLite không gọi `.trim()` cho `owner` và `title` (frontend có `title.trim()` nhưng API thì không). | Nếu client khác gọi API kèm khoảng trắng thừa, dữ liệu sẽ bị lưu lệch và lọc `?owner=Nam` có thể không khớp `'  Nam  '`. | Có (Test 7) | Giữ nguyên |
| 2 | `POST /api/bookings` | Không kiểm tra `isBookingNotStarted` khi tạo mới — cho phép đặt phòng ở ngày/giờ trong quá khứ. | Người dùng có thể tạo lịch đã qua qua API (dù không hủy hay đổi giờ được sau đó). | Gián tiếp (test cũ tạo lịch quá khứ) | Giữ nguyên |
| 3 | `POST /api/bookings` (lịch đơn) | Chỉ trả về `{ok: true}` (không kèm `id` vừa tạo), khác với lịch lặp trả `{ok, createdCount, seriesId, dates}`. | Client phải gọi thêm `GET /api/bookings` để tìm lại `id` vừa đặt. | Có (Test 7 & test cũ) | Giữ nguyên |
| 4 | `/api/bookings/:id/cancel` vs `/reschedule` | `/cancel` chấp nhận cả `PATCH` và `POST`, còn `/reschedule` chỉ chấp nhận `PATCH`. | Thiết kế HTTP method không đồng nhất giữa các thao tác trên booking. | Có (Test 3, Test 6) | Giữ nguyên |
| 5 | `/api/bookings/:id/cancel` | Giá trị `scope` không hợp lệ (ví dụ `{scope: 'all'}`) không bị báo lỗi `400` mà âm thầm fallback thành `'single'`. | Client gõ sai tên `scope` có thể tưởng đã hủy cả chuỗi nhưng thực tế chỉ hủy 1 buổi. | Có (Test 4) | Giữ nguyên |
| 6 | `/api/bookings/:id/cancel` (hủy lại lịch đã `'cancelled'`) | Không nhất quán theo thời gian: lịch tương lai đã hủy gọi lại trả `200` (`cancelledIds: []`); `scope: 'following'` khi không còn bản ghi `'booked'` trả `200` (`cancelledIds: []`); nhưng hủy đơn một lịch quá khứ đã hủy lại trả `409`. | Khó dự đoán mã trạng thái khi client gửi lại (retry) thao tác hủy. | Có (Test 3) | Giữ nguyên |
| 7 | `/api/bookings/abc/cancel` | ID không phải chữ số không khớp regex `(\d+)` nên rơi xuống handler `404` chung `{error: 'Không tìm thấy'}` thay vì `{error: 'Không tìm thấy lịch đặt'}`. | Thông báo lỗi khác nhau tùy loại ID sai. | Có (Test 6) | Giữ nguyên |
| 8 | `PATCH /api/bookings/:id/reschedule` | Đổi giờ 1 buổi thuộc chuỗi lặp vẫn giữ nguyên `series_id`, và hiện giao diện web chưa có nút gọi chức năng đổi giờ. | Dữ liệu một buổi trong chuỗi có thể khác giờ các buổi còn lại mà vẫn mang nhãn `Lặp hằng tuần`. | Chưa (ghi nhận) | Giữ nguyên |

## Bảng 3: So sánh kết quả kiểm thử trước và sau refactor & Danh sách tệp thay đổi

### 3.1. So sánh số lượng test

| Chỉ số | Trước refactor (`evidence/01-test-before-refactor.txt`) | Sau refactor (`evidence/02-test-after-refactor.txt`) | Kết quả đối chiếu |
|---|---:|---:|---|
| Số bộ test (`suites`) | 4 | 4 | Khớp tuyệt đối |
| Tổng số test (`tests`) | 34 | 34 | Khớp tuyệt đối |
| Đạt (`pass`) | 34 | 34 | Khớp tuyệt đối |
| Lỗi (`fail`) | 0 | 0 | 0 lỗi |
| Bị hủy (`cancelled`) | 0 | 0 | 0 |
| Bị bỏ qua (`skipped`) | 0 | 0 | 0 bỏ qua |
| Thời gian chạy (`duration_ms`) | 828.0191 ms | 1240.6915 ms | Toàn bộ xanh (PASS) |

### 3.2. Danh sách tệp thay đổi trong commit refactor

Trích nguyên văn từ `evidence/03-git-diff-stat.txt`:

```text
 server/bookings.js | 238 +++++++++++++++++++++++++++++++++++++++++++++++++++++
 server/index.js    | 212 +----------------------------------------------
 2 files changed, 242 insertions(+), 208 deletions(-)
```

- **Kiểm tra `git diff tests/`:** Trống hoàn toàn (không chỉnh sửa bất kỳ tệp test nào trong quá trình refactor).
- **Cấu trúc sau refactor:**
  - `server/bookings.js`: Chứa toàn bộ logic đặt phòng và 4 handler (`handleListBookings`, `handleCreateBooking`, `handleCancelBooking`, `handleRescheduleBooking`), bộ định tuyến `handleBookingRoutes`, hàm đọc body `readRawBody` và hàm bổ sung khung giờ đã đặt `attachBookedSlots`.
  - `server/index.js`: Chỉ giữ khởi tạo HTTP server, `GET /api/health`, `GET /api/rooms` (gọi `attachBookedSlots`), ủy quyền route lịch cho `handleBookingRoutes`, phản hồi `404` cho `/api/*` và phục vụ frontend tĩnh từ `dist/`.

## Bảng 4: Kết quả kiểm thử thực tế trên giao diện web

Kiểm thử thực tế trên bản build giao diện React được phục vụ bởi `server/index.js` đã refactor (sử dụng trình duyệt Chromium headless qua Chrome DevTools Protocol với CSDL tạm riêng biệt để không làm bẩn repo):

| STT | Thao tác bắt buộc | Dữ liệu thử | Kết quả thực tế trên web | Tệp bằng chứng |
|---|---|---|---|---|
| 1 | Đặt một lịch mới | `Phòng Sen`, nội dung `Họp kế hoạch Ex09`, ngày `18/03/2027`, giờ `10:00`–`11:00` | Hiển thị thông báo xanh **`Đã đặt phòng`** ngay dưới nút `Đặt phòng`. | `evidence/04-ui-dat-lich.png` |
| 2 | Hủy một lịch đơn | Chọn thẻ `Họp kế hoạch Ex09` ở màn `Lịch của tôi` → bấm `Hủy lịch` → bấm `Xác nhận hủy` trong hộp thoại xác nhận | Thẻ chuyển sang nhãn **`Đã hủy`**, bản ghi vẫn được giữ lại và nút `Hủy lịch` biến mất. | `evidence/05-ui-huy-mot-lich.png` |
| 3 | Hủy một chuỗi lịch lặp | Đặt chuỗi 3 tuần **`Đồng bộ nhóm hằng tuần`** (`Phòng Trúc`, `22/03/2027`, `29/03/2027`, `05/04/2027`, `15:00`–`16:00`) → tại thẻ `29/03/2027` bấm `Hủy lịch` → chọn **`Hủy các buổi còn lại`** | Buổi `22/03/2027` giữ nguyên **`Đã đặt`** (còn nút `Hủy lịch`); hai buổi `29/03/2027` và `05/04/2027` chuyển sang **`Đã hủy`** (không còn nút `Hủy lịch`). | `evidence/06-ui-huy-chuoi-lap.png` |
