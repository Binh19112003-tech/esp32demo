# Tổng hợp phân tích thị trường & đánh giá mô phỏng: Hệ thống Giám sát Nhiệt Ẩm Kế Y Tế (GSP / WHO TRS 961)

**Ngày tổng hợp:** 09/12/2026  
**Nguồn tham chiếu:** [Untitled document.docx](file:///C:/Users/admin/Downloads/Tai_Lieu/Untitled%20document.docx) & bản mô phỏng 3D Twin (`http://localhost:5173/`)

---

## 1. Tóm tắt sản phẩm mục tiêu (từ tài liệu)
* **Tiêu chuẩn áp dụng:** WHO TRS 961 Annex 9 (`trs961-annex9-supp6.pdf`), GSP (Good Storage Practice).
* **Kiến trúc hệ thống:** `ESP node (PoE / điện lưới)` → `Raspberry Pi gateway` → `LAN nội bộ / máy chủ bệnh viện` (On-premise, mở DB cho hệ thống khác & AI).
* **Cảm biến & chu kỳ:** SHT31-D (±2% RH, ±0.3°C) và SHT4x (tích hợp heater). Đo mỗi 10s, ghi Flash & gửi lên Pi mỗi 60s (Avg / Min / Max), chỉ xóa Flash sau khi nhận ACK từ Pi.
* **3 USP cốt lõi:**
  1. **Không mất dữ liệu, không phụ thuộc Internet:** Store-and-forward ở mọi chặng + còi cảnh báo tại chỗ, sẵn sàng cho thanh tra GSP.
  2. **On-premise & tích hợp đa phần mềm:** Gom dữ liệu nhiều khu vực (server room, phòng CT, kho hóa chất, kho thuốc) về máy chủ bệnh viện.
  3. **Tự phát hiện cảm biến lỗi 3 tầng:**
     * *Tầng 1 (Tại node):* Kiểm tra ràng buộc vật lý (điểm sương không thể cao hơn nhiệt độ, độ ẩm tuyệt đối nhảy bất thường) + tự kiểm tra bằng bộ sưởi tích hợp trên SHT4x mỗi ngày.
     * *Tầng 2 (Kiểm tra chéo):* Đặt 2 node tại cùng khu vực trọng yếu; lệch > 2 lần sai số thì cảnh báo hỏng cảm biến.
     * *Tầng 3 (Hiệu chuẩn):* Hiệu chuẩn định kỳ (tài liệu ghi 1 tháng/lần).

---

## 2. Các sản phẩm tương tự trên thị trường

### A. Phân khúc Quốc tế cao cấp (Chuẩn GxP / WHO TRS 961)
* **Vaisala viewLinc (Phần Lan):** Hỗ trợ on-premise, store-and-forward, công nghệ vô tuyến riêng (VaiNet), đáp ứng 21 CFR Part 11 / EU GDP/GMP. Giá rất cao, hệ sinh thái khép kín.
* **Rotronic Monitoring System – RMS (Thụy Sĩ):** Cài RMS Server on-premise trong LAN bệnh viện, đầu dò LAN/PoE và không dây độ chính xác cao, audit trail đầy đủ. Chi phí đầu tư & license cao.
* **ELPRO (ECOLOG / LIBERO – Thụy Sĩ) & Dickson (OCEAView / Cobalt – Mỹ):** Chuyên kho dược/tủ vaccine, có còi/đèn tại chỗ và lưu đệm offline, nhưng thiên về mô hình Cloud SaaS trả phí định kỳ.

### B. Phân khúc Phổ thông & IoT
* **Testo Saveris 1 / Saveris 2 (Đức):** Saveris 2 phổ biến cho phòng khám/nhà thuốc qua Wi-Fi + Testo Cloud; Saveris 1 cho bệnh viện lớn nhưng đắt.
* **Elitech (RCW-360 / RCW-800W / GSP-6):** Giá rẻ, phổ biến tại nhà thuốc GPP/kho nhỏ ở VN, có bộ nhớ offline nhưng phụ thuộc Elitech Cloud, không có cơ chế tự chẩn đoán lỗi cảm biến.
* **Monnit (Mỹ):** Hệ sinh thái cảm biến RF/Cellular đa năng (nhiệt, ẩm, rò rỉ nước, đóng/mở cửa...), thiên về Cloud.

### C. Phân khúc Nội địa Việt Nam (Tuân thủ Thông tư 36/2018/TT-BYT - GSP)
* **ATPro Corp (AT-THMS3.1 / AT-THMT-S):** Mạnh tại bệnh viện VN; có bản Winform chạy LAN nội bộ (không cần Internet) lẫn Webform/Cloud, bảng LED tại chỗ, cảnh báo SMS/Call/Email, xuất Excel.
* **Setcom (Temperature SMS Alarm):** Dùng SIM 4G + pin dự phòng, gọi điện/SMS trực tiếp khi vượt ngưỡng hoặc mất điện, không phụ thuộc Wi-Fi.
* **Daviteq:** Cảm biến công nghiệp không dây tầm xa (LoRaWAN/Sub-GHz) dùng pin, có API mở kết nối hệ thống bệnh viện.

---

## 3. Kết quả thao tác & kiểm thử trên bản mô phỏng (`http://localhost:5173/`)
Bản mô phỏng **GSP Medical IoT — 3x ESP32 Mesh & Raspberry Pi 3D Twin** đã thể hiện trực quan và chạy được các kịch bản:
* **3 Node thực tế:** `ESP32-Node 1` (SHT4x, Kho Thuốc Lạnh A: 2–8°C), `ESP32-Node 2` (SHT31-D, Kho Thuốc Lạnh B - Chéo: 2–8°C), `ESP32-Node 3` (SHT4x, Phòng CT & Hóa Chất: 18–24°C).
* **Kịch bản Sập Mạng Toàn Bộ & Sập Wi-Fi (tốc độ 20x):** Pi Gateway chuyển `OFFLINE`, các node chuyển trạng thái `📡 Dò tìm mạng & Lưu Flash` (Store-and-forward), hỗ trợ định tuyến lại qua **ESP-NOW Mesh Relay** và chỉ xóa Flash khi nhận **ACK**. Có mô phỏng `Điện lưới`, `Pin UPS`, `Sập nguồn`.
* **Kiểm thử tự phát hiện lỗi 3 tầng:**
  * *Heater Self-Test (SHT4x):* Trả kết quả `✓ Heater Test PASS: Cảm biến khỏe`. Có nút mô phỏng *Lỗi Điểm Sương* và *Giả lập Kẹt Sensor*.
  * *Kiểm tra chéo (Tầng 2):* Bấm *Giả lập lệch Node 2 (+2.4°C)* → bật cảnh báo ngay trên panel và Dashboard: `ΔT = 2.40°C, ΔRH = 8.6% (Vượt > 2x sai số cho phép!)`.
  * *Hiệu chuẩn (Tầng 3):* Hiển thị đếm ngược `24 ngày` và nút hiệu chuẩn.
* **Dashboard `pi-gateway.local`:** Hiển thị trạng thái 3 node, tuyến truyền (`DIRECT LAN` / `MESH RELAY`), Flash Queue và bảng dữ liệu SQLite (bản ghi 1 phút gồm Temp Min–Max, RH, Tuyến truyền).

---

## 4. So sánh tổng hợp & Khuyến nghị hoàn thiện

| Tiêu chí | Dự án (ESP32 Mesh + Pi) | Vaisala / Rotronic | Elitech / Testo Saveris 2 | ATPro / Setcom / Daviteq |
| :--- | :--- | :--- | :--- | :--- |
| **Lưu đệm mất mạng** | Có (Flash + ACK) | Có | Có | Có |
| **Mesh khi sập Wi-Fi** | Có (ESP-NOW Mesh Relay) | VaiNet RF riêng | Không | LoRaWAN (Daviteq) / 4G (Setcom) |
| **Thuần On-premise** | Có (SQLite trên Pi) | Có (Giá rất cao) | Chủ yếu Cloud | ATPro có bản Winform LAN |
| **Tự phát hiện lỗi 3 tầng** | **Có (Điểm sương + Heater + Chéo)** | Không (dựa hiệu chuẩn) | Không | Không |
| **Chi phí phần cứng** | Rất thấp, không phí SaaS | Rất cao | Thấp–Trung bình | Trung bình |

### Điểm cần bổ sung để triển khai bệnh viện thực tế:
1. **Báo cáo thanh tra & Audit Trail:** Bổ sung xuất PDF/Excel không chỉnh sửa được, tính chỉ số **MKT (Mean Kinetic Temperature)** và nhật ký thao tác (Audit Trail) chuẩn GSP / 21 CFR Part 11.
2. **Cảnh báo ngoài LAN (SIM 4G / SMS / Call) & UPS:** Đảm bảo khi mất điện lưới hoặc sập LAN ban đêm vẫn gửi cảnh báo được đến thủ kho.
3. **Hiệu chuẩn pháp lý ISO/IEC 17025:** Phân biệt kiểm tra nội bộ hàng tháng với tem/giấy chứng nhận hiệu chuẩn định kỳ 12 tháng của đơn vị đo lường được công nhận.
4. **Sửa lỗi kỹ thuật trên mô phỏng:** Trong `DashboardModal.tsx` ở tốc độ `20x`, console báo lỗi trùng React key trong `<tbody>` (`esp-1-420`, `esp-2-420`, `esp-3-420`) — cần thêm ID duy nhất hoặc index vào `key` của từng dòng bảng.
