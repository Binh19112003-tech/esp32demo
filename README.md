# GSP Medical IoT Twin — 3x ESP32 Mesh & Raspberry Pi Gateway

Mô phỏng 3D tương tác (Digital Twin) cho **Hệ thống giám sát nhiệt ẩm kế trong ngành y tế** theo chuẩn **WHO TRS 961, Annex 9 (GSP)** với kiến trúc **3 Node ESP32 + 1 Raspberry Pi Gateway**.

## Tính năng chính

1. **Không gian 3D tương tác (Three.js / React Three Fiber):**
   - **3 Node ESP32 (Nhiệt ẩm kế):** Bo mạch ESP32 DevKit nối dây I2C tới cảm biến **SHT31-D / SHT4x** và **còi báo động Piezo Buzzer**.
   - **1 Raspberry Pi Gateway:** Máy chủ cục bộ thu thập dữ liệu, lưu SQLite DB và trả **ACK**.
   - **1 Màn hình Dashboard 3D (`pi-gateway.local`):** Hiển thị thông số trực tiếp và mở Dashboard quản trị toàn màn hình.

2. **Cơ chế truyền tin & Dự phòng khi mất mạng / mất điện:**
   - **Cấu hình Flash LittleFS thực tế (ESP32 4MB):** Phân vùng `spiffs/LittleFS` **1,408 KB** (trống **1,400 KB**). Lưu bằng **struct nhị phân 12 byte** chứa được **119,466 bản ghi**:
     - Ghi **10 giây/lần:** Lưu liên tục **13.8 ngày** khi mất kết nối trung tâm dữ liệu.
     - Ghi **1 phút/lần:** Lưu liên tục **83.0 ngày**.
   - **Gửi & ACK:** Chỉ xóa dữ liệu khỏi bộ nhớ Flash của ESP32 sau khi nhận được gói **ACK** từ Raspberry Pi.
   - **Tự động định tuyến Mesh (ESP-NOW):** Khi một Node mất kết nối Wi-Fi/LAN trực tiếp tới Pi, Node tự phát tiếp sức sang Node lân cận gần nhất còn sóng để chuyển tiếp dữ liệu về Pi.
   - **Store-and-Forward (Sập mạng toàn hệ thống):** Toàn bộ Node lưu đệm vào bộ nhớ Flash không bay hơi, phát sóng dò tìm cục bộ và tự động gửi bù (**Backfill**) khi Pi/mạng khôi phục; còi Buzzer vẫn kêu tại chỗ khi vượt ngưỡng GSP.
   - **Chế độ Nguồn:** Hỗ trợ mô phỏng `Điện lưới (AC/PoE)`, `Pin UPS`, và `Sập nguồn` (bảo toàn 100% dữ liệu Flash).

3. **Tự phát hiện cảm biến lỗi (3 Tầng):**
   - **Tầng 1 (Tại Node):** Kiểm tra ràng buộc vật lý (Điểm sương ≤ Nhiệt độ) & **SHT4x Internal Heater Self-Test**.
   - **Tầng 2 (Kiểm tra chéo):** So sánh 2 Node cùng khu vực Kho Thuốc Lạnh (cảnh báo khi lệch > 2x sai số).
   - **Tầng 3:** Chu kỳ hiệu chuẩn định kỳ hàng tháng.

4. **Báo cáo thanh tra GSP, MKT & Audit Trail:**
   - Tự động tính **MKT (Mean Kinetic Temperature)** theo chuẩn WHO TRS 961 / USP `<1079>`.
   - Ghi nhận **Audit Trail** (tài khoản, thời gian, lịch sử thao tác/thay đổi cấu hình).
   - Hỗ trợ xuất báo cáo **PDF (Read-Only)** và **Excel (CSV UTF-8)**.

## Cài đặt & Chạy local

```bash
npm install
npm run dev
```

Build production:

```bash
npm run build
```
