# KỊCH BẢN & PHIẾU GHI CHÉP KIỂM THỬ THỰC TẾ (NHÓM 2)

- **Đề tài:** Hệ thống theo dõi nhiệt ẩm tập trung (AICT-2026)
- **Phần cứng:** ESP32-2432S028R (màn hình 2.8") + Cảm biến DHT11 + Thẻ microSD 32 GB + Sạc dự phòng
- **Backend (Chế độ API):** Node.js + SQL Server 2019 (Windows Server 2019), bảng `IOT_DoMoiTruong`
- **Chu kỳ lấy mẫu mặc định:** `10 giây / lần` (`6 bản ghi / phút`)

---

## 1. THÔNG TIN CHUNG ĐỢT KIỂM THỬ (NGƯỜI TEST ĐIỀN)

- **Ngày thực hiện:** `____ / ____ / 2026`
- **Người thực hiện:** `____________________________`
- **Vị trí đặt thiết bị:** `____________________________` *(Ví dụ: Tủ kit xét nghiệm / Phòng CT)*
- **Dung lượng sạc dự phòng (nếu dùng):** `________ mAh`
- **Tên thiết bị đối chiếu chuẩn (nếu có):** `____________________________` *(Sai số: ±____ °C)*

---

## 2. DANH SÁCH TEST CASE & KỲ VỌNG

### TC-01: Đo liên tục dài hạn & Kiểm tra độ toàn vẹn dữ liệu
- **Mục tiêu:** Chứng minh thiết bị chạy ổn định nhiều giờ liên tục trong môi trường thực tế (tủ lạnh/phòng) mà không rớt gói hay treo mạch.
- **Các bước thực hiện:**
  1. Đặt `ESP01` vào vị trí đo, bật nguồn và kết nối Wi-Fi bình thường (`Ton = 0`).
  2. Chạy liên tục tối thiểu `2–5 giờ` (ghi nhận giờ bắt đầu `T_start` và giờ kết thúc `T_end`).
  3. Xuất file `.csv` từ SQL Server 2019 (hoặc từ thẻ SD).
- **Kỳ vọng (Expected Result):**
  - Tổng số bản ghi thu được đạt **`100%`** so với số bản ghi kỳ vọng ($N_{\text{expected}} = \frac{\text{Tổng giây}}{10} + 1$).
  - **`0`** khoảng trống mất dữ liệu (`> 15s`), **`0%`** bản ghi trùng lặp thời gian.
  - Nhiệt độ và độ ẩm nằm trong dải ổn định của phòng/tủ, không xuất hiện giá trị lỗi (`NaN`, `-999`).
- **Kết quả thực tế (Điền):**
  - Thời gian đo: `____:____:____` → `____:____:____`
  - Số bản ghi thu được / Kỳ vọng: `______ / ______` (`____ %`)
  - Nhiệt độ (Min / Max / TB): `____ / ____ / ____ °C` | Độ ẩm: `____ / ____ / ____ %`
  - Đánh giá: `[ ] PASS   [ ] FAIL`

---

### TC-02: Mất mạng tạm thời 15 phút → Lưu Flash → Tự đẩy bù (Store-and-Forward)
- **Mục tiêu:** Chứng minh khi rớt Wi-Fi hoặc tắt Server, ESP32 tự lưu vào LittleFS và tự đẩy bù sạch sẽ khi có mạng lại.
- **Các bước thực hiện:**
  1. Đảm bảo `ESP01` đang chạy online (`Ton = 0`).
  2. **Tắt Wi-Fi** (hoặc dừng Node.js Server) trong đúng **15 phút**.
  3. Cuối phút thứ 15, **chụp ảnh màn hình `ESP01`** để ghi nhận số `Ton`.
  4. **Bật lại Wi-Fi/Server**, bấm đồng hồ đo thời gian từ lúc có mạng tới lúc `Ton` về `0`.
  5. Xuất file `.csv` từ SQL Server 2019 để kiểm tra đoạn dữ liệu trong 15 phút mất mạng.
- **Kỳ vọng (Expected Result):**
  - Trong 15 phút mất mạng (10s/mẫu), màn hình `ESP01` tăng lên khoảng **`Ton = 88–90`** bản ghi.
  - Sau khi có mạng lại, ESP tự kết nối lại và đẩy hết queue về `Ton = 0` trong **`< 60 giây`**.
  - Kiểm tra SQL Server: Có đủ **`100%`** các bản ghi trong khoảng 15 phút đó, đúng thứ tự `thoiGian`, **`0%`** trùng lặp.
- **Kết quả thực tế (Điền):**
  - Giờ tắt mạng: `____:____:____` | Giờ bật lại: `____:____:____`
  - Số `Ton` cao nhất ghi nhận trên màn hình: `______` bản ghi
  - Thời gian đẩy bù `Ton → 0`: `______ giây`
  - Số bản ghi kiểm tra lại trong SQL: `______ / ______` (`____ %`), Trùng lặp: `____`
  - Đánh giá: `[ ] PASS   [ ] FAIL`

---

### TC-03: Rút nguồn đột ngột khi đang còn Queue trong Flash (`Ton > 0`)
- **Mục tiêu:** Chứng minh bộ nhớ LittleFS là bộ nhớ không bay hơi (non-volatile) — mất điện giữa chừng vẫn giữ nguyên dữ liệu chờ.
- **Các bước thực hiện:**
  1. Tắt Wi-Fi khoảng 3–5 phút để `ESP01` tích lũy `Ton ≈ 20–30` bản ghi.
  2. **Rút hẳn dây nguồn** của `ESP01` trong `30 giây`.
  3. Bật lại Wi-Fi, sau đó **cắm lại nguồn** cho `ESP01`.
- **Kỳ vọng (Expected Result):**
  - Ngay khi khởi động lại, màn hình `ESP01` vẫn hiển thị đúng số `Ton` trước khi rút nguồn (**bảo toàn `100%`**).
  - Khi bắt lại được Wi-Fi, hệ thống tự đẩy hết số `Ton` này lên SQL Server (`Ton → 0`).
- **Kết quả thực tế (Điền):**
  - `Ton` trước khi rút nguồn: `______` | `Ton` sau khi cắm lại: `______`
  - Đã đẩy hết về `0` chưa: `[ ] Có   [ ] Không`
  - Đánh giá: `[ ] PASS   [ ] FAIL`

---

### TC-04: Chạy dự phòng bằng Sạc dự phòng (Power-Bank UPS)
- **Mục tiêu:** Kiểm chứng thiết bị hoạt động ổn định khi không cắm điện lưới.
- **Các bước thực hiện:**
  1. Sạc đầy cục sạc dự phòng, cắm nuôi `ESP01` chạy liên tục.
  2. Ghi nhận % pin trước và sau khoảng thời gian chạy (ví dụ sau 5 giờ).
- **Kỳ vọng (Expected Result):**
  - Không bị tự ngắt nguồn giữa chừng (một số sạc dự phòng tự ngắt nếu dòng quá thấp — cần xác nhận sạc này giữ nguồn ổn định).
  - Thời gian duy trì ước tính đạt **`≥ 8–12 giờ`** (tùy dung lượng `mAh`).
- **Kết quả thực tế (Điền):**
  - Dung lượng sạc: `______ mAh` | Pin đầu: `____%` → Pin sau `____ giờ`: `____%`
  - Đánh giá: `[ ] PASS   [ ] FAIL`

---

### TC-05: Chế độ Độc lập — Thẻ nhớ SD 32 GB & Web UI nội bộ (`192.168.8.106`)
- **Mục tiêu:** Chứng minh sản phẩm chạy độc lập cho khách hàng mua lẻ 1 máy không cần cài phần mềm hay Server.
- **Các bước thực hiện:**
  1. Mở chế độ cấu hình (`192.168.4.1` qua 2 mã QR), chọn **`Lưu vào thẻ SD`** và lưu lại.
  2. Chờ `5–10 phút` cho thiết bị ghi dữ liệu.
  3. Dùng điện thoại quét QR / mở trình duyệt vào IP hiển thị trên màn hình (ví dụ `192.168.8.106`).
  4. Tháo thẻ SD cắm vào máy tính mở thử file `YYYY-MM-DD.csv` bằng Excel.
- **Kỳ vọng (Expected Result):**
  - Màn hình hiển thị **`SD: OK`** và thông báo **`Da ghi the SD: YYYY-MM-DD.csv`**.
  - Giao diện Web trên điện thoại tải được ngay, hiển thị đúng nhiệt độ/độ ẩm live và biểu đồ **`Hôm nay / 7 ngày / 30 ngày`**.
  - File CSV trên thẻ SD mở bằng Excel đọc rõ cột thời gian, nhiệt độ, độ ẩm, không lỗi font.
- **Kết quả thực tế (Điền):**
  - Trạng thái SD trên màn hình: `__________` | Tên file CSV: `________________`
  - Web UI mở trên điện thoại: `[ ] OK   [ ] Lỗi` | Excel mở CSV: `[ ] OK   [ ] Lỗi`
  - Đánh giá: `[ ] PASS   [ ] FAIL`

---

### TC-06: Chạy tập trung đồng thời 3 Node (`ESP01`, `ESP02`, `ESP03`)
- **Mục tiêu:** Chứng minh hệ thống xử lý đa điểm tập trung về cùng một Database SQL Server 2019.
- **Các bước thực hiện:**
  1. Cấu hình 3 bo mạch với `maNode` là `ESP01`, `ESP02`, `ESP03` trỏ về cùng endpoint Node.js.
  2. Cho cả 3 node chạy song song tối thiểu `30–60 phút`.
  3. Xuất file CSV tổng hợp từ bảng `IOT_DoMoiTruong`.
- **Kỳ vọng (Expected Result):**
  - SQL Server ghi nhận đầy đủ dữ liệu của **cả 3 `maNode`** (`ESP01`, `ESP02`, `ESP03`).
  - Tỷ lệ nhận thành công của mỗi node đạt **`≥ 99.5%`**, Node.js không báo lỗi `500` hoặc nghẽn kết nối.
- **Kết quả thực tế (Điền):**
  - Số bản ghi thu được: `ESP01: ____` | `ESP02: ____` | `ESP03: ____`
  - Lỗi server (nếu có): `____________________________________`
  - Đánh giá: `[ ] PASS   [ ] FAIL`

---

## 3. NHẬT KÝ MỐC THỜI GIAN & BẤT THƯỜNG (ĐIỀN TRONG LÚC TEST)

| Thời gian (`HH:MM:SS`) | Mã TC | Thao tác đã làm | Quan sát thực tế (LCD / Web / SQL) |
| :--- | :--- | :--- | :--- |
| `__:__:__` | | | |
| `__:__:__` | | | |
| `__:__:__` | | | |
| `__:__:__` | | | |
| `__:__:__` | | | |

---

## 4. DANH SÁCH BẰNG CHỨNG ĐÍNH KÈM
- [ ] File CSV dữ liệu thô xuất từ SQL Server (`IOT_DoMoiTruong_*.csv`)
- [ ] File CSV mẫu lấy từ thẻ SD (`YYYY-MM-DD.csv`)
- [ ] Ảnh chụp màn hình `ESP01` lúc `Ton > 0` (đang mất mạng) và lúc `Ton = 0` (sau đẩy bù)
- [ ] Ảnh chụp màn hình bảng SQL Server / Web UI sau khi test xong
