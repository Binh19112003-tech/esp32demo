# Tóm tắt nội dung từng trang — `Group2_AICT2026_Paper_IEEE_v3.pdf`

- **Tài liệu gốc:** `01_Nop_AICT2026/Group2_AICT2026_Paper_IEEE_v3.pdf`
- **Định dạng:** IEEE 2 cột (A4), tổng cộng **5 trang** (hợp lệ trong giới hạn `≤ 6 trang` của AICT-2026).

---

## Trang 1 — Tiêu đề, Tóm tắt, Đặt vấn đề & Tổng quan

- **Header:**
  - **Tiêu đề:** *Resilient On-Premise Temperature and Humidity Monitoring with Dual-Mode Storage, Store-and-Forward Buffering, and 3D Digital Twin Validation*
  - **Nhóm tác giả:** Phung Danh Tai Tat Thang1\*, Phung Thanh Binh1, Phung Quy Quoc1, Ngo Minh Khoi1
  - **Đơn vị:** FPT School of Business & Technology (FSB), FPT University, Hanoi, Vietnam
  - **Email:** `thang26ms13363@fsb.edu.vn`
- **Abstract & Keywords:** Tóm tắt bài toán giám sát nhiệt ẩm y tế nội bộ không phụ thuộc Internet, bộ đệm nhị phân LittleFS, 2 chế độ lưu trữ (Centralized API & Standalone SD + Web UI), và các kết quả thử nghiệm chính.
- **I. INTRODUCTION:** Nêu 3 thách thức thực tế (USB logger lạc hậu, Cloud SaaS phụ thuộc Internet, khác biệt quy mô giữa bệnh viện lớn và điểm lẻ, cộng thêm lỗi cảm biến âm thầm / mở cửa tủ) và 4 đóng góp chính của nhóm.
- **II. RELATED WORK:** Đối chiếu các nghiên cứu liên quan (Nair `[1]`, Mendonça et al. / BlockColdChain `[2]`, Hasan et al. / LSTM-AE `[3]`, Khan et al. / FedLSTM `[4]`) để làm rõ khoảng trống kỹ thuật.
- **III. SYSTEM ARCHITECTURE AND PROPOSED MECHANISMS:** Mở đầu mục **A. Three-Tier Dual-Mode Architecture and Hardware** giới thiệu bo mạch ESP32-2432S028R.

---

## Trang 2 — Kiến trúc phần cứng, Mô hình LittleFS & Dual-QR

- **Tiếp mục III.A:**
  - **Fig. 1:** Sơ đồ kiến trúc tổng thể Dual-Mode 3 tầng.
  - Mô tả cảm biến DHT11/SHT31, pin dự phòng 5 V (UPS) và còi báo động tại chỗ (onboard buzzer).
  - **Fig. 2:** Ảnh triển khai thực tế node `ESP01` trong tủ lạnh kit xét nghiệm (hiển thị `6.1 °C`, `32 % RH`).
  - **TABLE I:** Bảng thông số phần cứng và phần mềm (*HARDWARE AND SOFTWARE SPECIFICATIONS*).
- **III.B. 12-Byte LittleFS Store-and-Forward & Endurance Model:**
  - Phân vùng Flash `4,096 KB` (`nvs` 20 KB, `otadata` 8 KB, `app0/app1` mỗi vùng 1,280 KB, `spiffs/LittleFS` 1,408 KB với `1,400 KB` trống, `coredump` 64 KB; firmware chiếm `327 KB`).
  - **Eq. (1):** Công thức tính thời gian lưu đệm ngoại tuyến $D$ và số chu kỳ xóa Flash mỗi năm $C_{\mathrm{yr}}$ (có hệ số khuếch đại ghi $w_a$).
  - Cơ chế gửi `HTTP POST` nhận `201 ACK`, phối hợp ESP-NOW, còi báo tại chỗ và đẩy bù (backfill) từ LittleFS.
- **III.C. Dual-QR Captive Portal and Standalone SD + Web UI:**
  - Cấu hình Wi-Fi qua Captive Portal (`192.168.4.1`), kèm **Fig. 3** (ảnh màn hình Dual-QR thực tế).
  - Phân tách 2 chế độ: Centralized (SQLite/PostgreSQL hoặc SQL Server sẵn có `IOT_DoMoiTruong`) và Standalone thẻ SD 32 GB (`2026-12-09.csv`) + Embedded Web UI (`192.168.8.106`).

---

## Trang 3 — Standalone Web UI, Khung phân tích (Eq. 2–5), 3D Digital Twin & Algorithm 1

- **Hình minh họa chế độ Standalone:**
  - **Fig. 4a:** Ảnh thiết bị chạy chế độ Standalone SD tại `CT Room`.
  - **Fig. 4b:** Ảnh chụp màn hình điện thoại truy cập Embedded Web UI tại `192.168.8.106`.
- **III.D. Proposed Analytical Framework & 3D Digital Twin:**
  - **Eq. (2) & Eq. (3):** Công thức Magnus-Tetens tính điểm sương $T_d$ và độ ẩm tuyệt đối $AH$.
  - **Eq. (4):** Bộ lọc EWMA một bước.
  - **Eq. (5):** Cổng lọc cảnh báo mở cửa hai chiều (chống báo động giả).
  - Mô hình kiểm tra chéo và tự sấy (heater self-test) định hướng nâng cấp SHT45.
  - **Fig. 5:** Ảnh giao diện mô phỏng 3D Digital Twin tương tác.
  - **ALGORITHM 1:** Lưu đồ vòng lặp điều khiển Edge & Backend 5 bước (*DUAL-MODE EDGE & BACKEND CONTROL LOOP*).
- **IV. EXPERIMENTAL RESULTS AND DISCUSSION → IV.A. LittleFS Storage Capacity, Throughput & Flash Endurance:**
  - Benchmark ghi đầy: `119,466` bản ghi trong `11.7 s` (`~10,211 records/s`), lưu được `13.8 ngày` (chu kỳ 10 s) hoặc `83.0 ngày` (chu kỳ 60 s), hiệu quả gấp `6.58×` so với JSON 79 byte, độ mòn `< 27` chu kỳ xóa/năm.
  - **TABLE II:** Bảng so sánh dung lượng lưu trữ trên `1,400 KB` LittleFS trống.

---

## Trang 4 — Kết quả thực nghiệm thực tế (ESP01, CT Room, TC-02, TC-03), So sánh & Kết luận

- **Fig. 6:** Biểu đồ cột so sánh sức chứa và thời gian lưu ngoại tuyến của LittleFS.
- **IV.B. Five-Hour Live Clinical Reagent Refrigerator Trial:**
  - **Thử nghiệm 5 giờ (`ESP01`, `07:00:00–12:00:00`, 09/12/2026):** `1,801 / 1,801` mẫu (`100.0%` đầy đủ, `0` bản ghi trùng), kèm **Fig. 7** (biểu đồ chuỗi thời gian: `6.00–6.20 °C`, trung bình `6.10 ± 0.08 °C`; `32.00–33.00% RH`, trung bình `32.51 ± 0.50%`).
  - **Chế độ Standalone SD (`CT Room`, `21.5 phút`, `18:00:47–18:22:18`):** `129` mẫu ghi vào `CT Room_2026-12-09.csv` (`27.70–31.30 °C`, trung bình `29.53 ± 1.12 °C`; `41.00–49.00% RH`, trung bình `43.88 ± 1.98%`).
  - **TC-02 (`Medicine Room`, `192.168.8.107`, `26.6–26.7 °C`, `53% RH`):** Gián đoạn `HTTP 503` 15 phút, đệm `90` bản ghi (`Ton: 88 -> 89 -> 90`), xả bù trong `~20 s` (`~4.5 records/s`), đạt `129/129` timestamp duy nhất (`0` trùng lặp).
  - **TC-03 (`Medi2 Room`, `26.7–26.9 °C`, `54% RH`):** Cắt nguồn đột ngột vẫn giữ `Ton = 18` qua reboot, tích lũy lên `Ton = 20`, xả bù trong `~6 s`, ghi `25/25` dòng DB duy nhất (`0` trùng lặp).
- **IV.C. Architectural Comparison & Threats to Validity:**
  - Nêu thẳng 4 giới hạn/hướng phát triển (DHT11 chưa hiệu chuẩn đối chiếu, đa node/ESP-NOW/Eq. 2–5 cần đo thêm, còi tại chỗ chưa thay thế cảnh báo từ xa, lộ trình SHT45/DS3231/4G/SMB).
  - **TABLE III:** Bảng so sánh kiến trúc và chi phí (*ARCHITECTURAL AND COST COMPARISON*).
- **V. CONCLUSION AND FUTURE WORK**, **ACKNOWLEDGMENT** và phần đầu **REFERENCES** (`[1]–[3]`).

---

## Trang 5 — Phần cuối Tài liệu tham khảo

- Chỉ chứa phần tràn của **REFERENCES**: dòng cuối của tài liệu `[3]` và các tài liệu `[4]`, `[5]`, `[6]` (khoảng 5 dòng ở đầu trang).

> **Lưu ý bố cục:** Nếu cần bản in gọn đúng 4 trang đầy (không bị lẻ vài dòng ở trang 5), có thể co nhẹ khoảng cách hình/bảng hoặc rút 1–2 dòng chữ ở trang 4 để kéo nốt `[4]–[6]` lên.
