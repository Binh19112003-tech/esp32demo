# Tổng hợp Hội thoại: Dự án GSP Medical IoT Twin (3x ESP32 + Raspberry Pi)

- **Thời gian:** 08/12/2026 – 09/12/2026
- **Thư mục dự án:** `c:\Users\admin\Downloads\AIOT\esp32-medical-twin`
- **Repository GitLab:** `https://gitlab.com/binhpthe173173/esp32demo.git` (nhánh `main`, commit mới nhất `6c801c1`)
- **Tài liệu gốc:** [Untitled document.docx](file:///C:/Users/admin/Downloads/Tai_Lieu/Untitled%20document.docx)

---

## 1. Mục tiêu & Nguồn cảm hứng
- Xây dựng web mô phỏng 3D tương tác (Digital Twin) theo phong cách isometric trên nền lưới kem (`#FAF5EC`) tương tự `learn-esp32.vercel.app`.
- Phục vụ demo/kiểm thử hệ thống **nhiệt ẩm kế y tế chuẩn WHO TRS 961, Annex 9 (GSP)** gồm **3 Node ESP32 (`ESP01`, `ESP02`, `ESP03`)** và **1 Raspberry Pi Gateway**.

## 2. Kiến trúc & Tính năng đã triển khai
### A. Không gian 3D & Phần cứng thực tế
- **3 Node ESP32-2432S028R (Yellow Display / CYD):** Viền bo mạch vàng, màn hình TFT 2.8" hiển thị trực tiếp `NHIET AM KE - ESP01`, `NHIET DO`, `DO AM`, `WiFi IP`, và trạng thái `Da nhan du lieu` / `Luu Flash: X`.
- **Cảm biến & Cảnh báo:** Kết nối I2C tới **SHT31-D / SHT4x** (phát sáng khi chạy Heater Self-Test) và **Piezo Buzzer** (phát sóng đỏ khi vượt ngưỡng GSP).
- **1 Raspberry Pi Gateway + 1 Màn hình Dashboard 3D (`pi-gateway.local`):** Kèm hiệu ứng gói tin bay (`Direct LAN`, `Mesh Relay`, `ACK`) và radar dò tìm cục bộ khi mất mạng.

### B. Cấu hình Flash LittleFS (theo benchmark thực tế)
- **Flash chip:** `4096 KB` (4 MB) | **LittleFS:** `1408 KB` tổng, **`1400 KB` trống**.
- **Định dạng lưu trữ:** Struct nhị phân **12 byte/bản ghi** → chứa tối đa **119,466 bản ghi**.
  - Chu kỳ **10 giây/lần:** Lưu liên tục **13.8 ngày** khi mất kết nối trung tâm dữ liệu.
  - Chu kỳ **1 phút/lần:** Lưu liên tục **83.0 ngày**.

### C. Luồng API Doanh nghiệp (HIS) & Định tuyến Mesh
- **Chu kỳ 10s:** Đo nhiệt độ/độ ẩm và gọi `POST /his/aiot/nhiet-do-do-am` với payload:
  ```json
  { "maNode": "ESP01", "nhietDo": 25.4, "doAm": 60.2, "thoiGian": "2026-12-08 14:30:00" }
  ```
- **Response chuẩn:** `{ "success": true, "statusCode": 201, "message": "Đã nhận dữ liệu", "data": { "id": ..., "thoiGian": "..." } }`.
- **Xử lý sự cố:**
  - Mất Wi-Fi cục bộ ở 1 Node → tự phát **Mesh (ESP-NOW)** qua Node lân cận gần nhất để về Pi.
  - Gọi API thất bại (`503` / sập mạng toàn bộ) → lưu vào **LittleFS Flash Queue**; tự động đẩy bù (`BACKFILL`) khi kết nối lại.
  - Mô phỏng 3 chế độ nguồn: `Điện lưới (AC/PoE)`, `Pin UPS`, `Sập nguồn` (bảo toàn 100% dữ liệu Flash).

### D. Kiểm tra lỗi 3 tầng, HIS Dashboard & Báo cáo GSP
- **Tự phát hiện cảm biến lỗi 3 tầng:**
  1. *Tại Node:* Ràng buộc vật lý (Điểm sương ≤ Nhiệt độ) & **SHT4x Heater Self-Test**.
  2. *Kiểm tra chéo:* So sánh `ESP01` và `ESP02` (Kho Thuốc Lạnh) khi lệch > 2x sai số.
  3. *Hiệu chuẩn:* Đếm ngược chu kỳ hiệu chuẩn hàng tháng.
- **2 Giao diện Dashboard:**
  - **Giao diện HIS (`192.168.1.212:1004/his/aiot/nhiet-do-do-am`):** Sidebar HIS (`AIOT`), bảng `NODE`, 2 biểu đồ đường `Nhiệt độ (°C)` & `Độ ẩm (%)` (`Giây | Phút | Giờ`), bảng `LỊCH SỬ ĐO`.
  - **GSP, API & Audit Trail:** Tính sẵn **MKT (Mean Kinetic Temperature)** theo WHO TRS 961, xem JSON `REQ/RES`, `Serial & Mesh`, `Audit Trail`, và xuất báo cáo **PDF (Read-Only)** / **Excel (CSV UTF-8)**.

## 3. Các lỗi kỹ thuật đã khắc phục
1. **HTTP 404 khi chạy `npm run dev -- --port 5173`:** Khắc phục bằng `npx vite --port 5173`.
2. **Nhãn `<Html>` 3D đè lên DashboardModal:** Giới hạn `zIndexRange={[10, 0]}` cho tất cả `<Html>` 3D và đặt `z-[9999]` cho modal.
3. **Trùng React key ở tốc độ `20x` (`esp-1-420`):** Sinh ID bản ghi duy nhất (`nodeId-simSeconds-timestamp-random`) và dùng `key={`${r.id}-${idx}`}` trong `<tbody>`.
