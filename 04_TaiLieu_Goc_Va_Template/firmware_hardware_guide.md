# Hướng Dẫn Triển Khai Firmware & Phần Cứng (Hardware & Firmware Guide)
**Đối tượng:** Dev Phần cứng / Firmware (ESP32-2432S028R CYD + SHT31-D / SHT4x)  
**Tham chiếu kiến trúc:** [system_specification.md](file:///c:/Users/admin/Downloads/AIOT/system_specification.md) (v1.0 + Nâng cấp AIoT / Resilience)  
**Ngày lập:** 09/12/2026  

---

## 1. Mục tiêu bàn giao cho Dev Phần cứng
Tài liệu này quy định các module bắt buộc phải code trên firmware ESP32 để hệ thống đạt chuẩn **AIoT & Chịu lỗi (Resilience)**, gồm 5 nhóm nhiệm vụ chính:
1. **Auto-Fallback SoftAP + Rescue Web Dashboard** (tự phát Wi-Fi dự phòng khi rớt mạng).
2. **Nhận diện mở cửa vs. hỏng tủ lạnh tại Edge** ($\frac{dT}{dt}, \frac{dRH}{dt}$).
3. **Heartbeat định kỳ 30s** + nhận lệnh điều khiển từ xa.
4. **Tự chẩn đoán cảm biến 2 tầng** (Ràng buộc vật lý Magnus + Heater Self-Test chủ động + phối hợp kiểm tra chéo Tầng 2).
5. **Chạy đủ 4 kịch bản Test nghiệm thu phần cứng**.

---

## 2. Yêu cầu kỹ thuật chi tiết từng Module

### 2.1. Auto-Fallback SoftAP & Rescue Web Dashboard
Khi mạng Wi-Fi bệnh viện/kho sập hoặc mất kết nối tới Server quá **$N = 30$ giây**, Node không được treo vòng lặp reconnect mà phải tự bật chế độ cứu hộ tại chỗ:

- **Chế độ Wi-Fi:** Dùng `WiFi.mode(WIFI_AP_STA)` để **vừa phát SoftAP cứu hộ, vừa tiếp tục thử reconnect Wi-Fi chính ngầm** theo chu kỳ (tránh mất khả năng tự động Backfill khi có mạng lại).
- **Tên Wi-Fi dự phòng (SSID):** `ESP01_RESCUE_AP` (tương ứng `ESP02_RESCUE_AP`, `ESP03_RESCUE_AP`).
- **Tài nguyên Web nhúng:**
  - Phục vụ 1 trang Web Dashboard siêu nhẹ (HTML/JS + WebSocket hoặc polling `/api/status` mỗi 2–5s) lưu trực tiếp trong Flash/LittleFS.
  - Khi nhân viên kho quét QR hoặc kết nối Wi-Fi của Node, mở trình duyệt (hoặc Captive Portal) phải xem được ngay:
    - Nhiệt độ ($T$), độ ẩm ($RH$) real-time.
    - **Biểu đồ 30 phút gần nhất** (lấy từ Ring Buffer trên RAM hoặc các bản ghi gần nhất trong LittleFS: 180 điểm @10s hoặc 30 điểm @60s).
    - Trạng thái cảnh báo tại chỗ, số lượng tồn đọng `Ton`, trạng thái cảm biến.
- **Tắt SoftAP tự động:** Khi Wi-Fi chính kết nối lại ổn định và đẩy xong hàng đợi (hoặc sau thời gian trễ an toàn 60s), tự động tắt SoftAP để tiết kiệm điện và tránh nhiễu sóng (trừ khi đang có người kết nối xem).
- *(Tùy chọn nâng cao v2.x — ESP-NOW Mesh Relay):* Nếu chỉ 1 Node mất Wi-Fi nhưng các Node hàng xóm còn sóng, bật **ESP-NOW** để relay gói tin qua Node hàng xóm về Server/Raspberry Pi Gateway.

---

### 2.2. Phân biệt Mở cửa tủ vs. Hỏng thiết bị làm lạnh (`door_state`)
Để giải quyết bài toán báo giả khi nhân viên mở cửa lấy thuốc 30s–2 phút (thay cho việc chỉ delay mù):

- **Duy trì cửa sổ trượt (Sliding Window):** Lưu mẫu $(T, RH, t)$ trong 60–120 giây gần nhất trên RAM để tính đạo hàm/độ dốc $\frac{dT}{dt}$ và $\frac{dRH}{dt}$.
- **Logic phân loại trạng thái `door_state`:**
  - **`DOOR_OPEN` (Mở cửa):** $\frac{dT}{dt}$ và $\frac{dRH}{dt}$ tăng/biến thiên dốc đột ngột trong **15–60 giây**, sau đó **đảo chiều** (nhiệt độ/độ ẩm hồi phục nhanh khi cửa đóng lại). $\rightarrow$ Tạm nén cảnh báo hỏng tủ, hiển thị icon/chữ `DOOR OPEN` trên TFT.
  - **`COOLING_FAULT` (Hỏng làm lạnh / Mất điện tủ):** $\frac{dT}{dt} > 0$ tăng đều, chậm nhưng **kéo dài liên tục không đảo chiều** vượt quá thời gian giữ nhiệt an toàn. $\rightarrow$ Kích hoạt cảnh báo khẩn cấp tại chỗ (TFT + còi) và gửi cờ lỗi ngay khi có mạng.
  - **`NORMAL`:** Dao động trong chu kỳ đóng/ngắt máy nén bình thường.

---

### 2.3. Giao thức Heartbeat (Mỗi 30 giây)
Mỗi **30 giây** (hoặc đính kèm trong bản ghi chu kỳ 1 phút nếu ở chế độ tiết kiệm), Node gửi gói tin trạng thái sức khỏe thiết bị lên Server (gợi ý endpoint `POST /api/heartbeat`):

```json
{
  "node_id": "ESP01",
  "uptime": 86420,
  "rssi": -62,
  "free_heap": 184320,
  "queue_len": 0,
  "door_state": "NORMAL",
  "heater_status": "IDLE",
  "sensor_status": "OK"
}
```

**Giải thích các trường bắt buộc:**
- `node_id`: Mã định danh node (`ESP01`, `ESP02`, `ESP03` — khớp với `maNode` trong `POST /api/data`).
- `uptime`: Thời gian chạy liên tục (giây) từ lần boot gần nhất.
- `rssi`: Cường độ tín hiệu Wi-Fi (dBm).
- `free_heap`: Bộ nhớ RAM trống (`ESP.getFreeHeap()`), giúp phát hiện memory leak sớm.
- `queue_len`: Chính là biến đếm **`Ton`** (số bản ghi đang tồn đọng trong LittleFS/SD chưa gửi được).
- `door_state`: `"NORMAL"` | `"DOOR_OPEN"` | `"COOLING_FAULT"`.
- `heater_status`: `"IDLE"` | `"HEATING"` | `"COOLDOWN"`.
- `sensor_status`: `"OK"` | `"SENSOR_ANOMALY"` | `"STUCK_FAULT"`.

> **Lưu ý:** Server có thể trả kèm lệnh điều khiển trong response của Heartbeat (VD: `{"command": "RUN_HEATER_TEST"}`) để kích hoạt Tầng 1b từ xa mà không cần mở port ngược vào ESP32.

---

### 2.4. Tự chẩn đoán cảm biến 2 tầng (Self-Diagnostics)

#### Tầng 1a — Ràng buộc vật lý (Chạy liên tục trên Firmware)
Mỗi chu kỳ đọc cảm biến $(T \text{ [°C]}, RH \text{ [\%]})$, firmware tính:

1. **Điểm sương $T_d$ (Công thức Magnus):**
   Với $a = 17.625$, $b = 243.04\text{ °C}$:
   $$\gamma(T, RH) = \ln\left(\frac{RH}{100}\right) + \frac{a \cdot T}{b + T}$$
   $$T_d = \frac{b \cdot \gamma}{a - \gamma}$$

2. **Độ ẩm tuyệt đối $AH$ ($\text{g/m}^3$):**
   $$AH = \frac{6.112 \cdot e^{\frac{17.67 \cdot T}{T + 243.5}} \cdot RH \cdot 2.1674}{273.15 + T}$$

3. **Điều kiện gắn cờ `SENSOR_ANOMALY`:**
   - $T_d > T$ (vô lý về mặt nhiệt động lực học khi không có ngưng tụ bão hòa đặc biệt), **HOẶC**
   - $|\Delta AH|$ giữa 2 lần đọc cách nhau **10 giây** nhảy vọt bất thường vượt ngưỡng vật lý của tủ kín (ví dụ $|\Delta AH| > 5.0\text{ g/m}^3$ trong 10s), **HOẶC** đọc I2C trả về `NaN` / CRC fail.

#### Tầng 1b — Heater Self-Test chủ động (Mỗi 24h hoặc theo lệnh Server)
Cả SHT31-D và SHT4x đều có **bộ gia nhiệt tích hợp (On-chip Heater)** điều khiển qua I2C:
- **Chu kỳ kích hoạt:** Tự động chạy mỗi **24 giờ** (chọn khung giờ ít thao tác, VD 02:00 sáng) **HOẶC** ngay lập tức khi nhận lệnh `RUN_HEATER_TEST` từ Server.
- **Quy trình thực thi trên Firmware:**
  1. Lưu giá trị nền $(T_{\text{base}}, RH_{\text{base}})$ trước khi bật heater.
  2. Chuyển `heater_status = "HEATING"`. Bật heater tích hợp trên SHT trong **3–5 giây**.
  3. Đọc $(T_{\text{peak}}, RH_{\text{min}})$ ngay cuối chu kỳ gia nhiệt, tính:
     $$\Delta T_{\text{tăng}} = T_{\text{peak}} - T_{\text{base}}, \qquad \Delta RH_{\text{giảm}} = RH_{\text{base}} - RH_{\text{min}}$$
  4. **Đánh giá:**
     - Nếu $\Delta T_{\text{tăng}}$ và $\Delta RH_{\text{giảm}}$ thay đổi rõ rệt (VD: $\Delta T_{\text{tăng}} \ge 1.5\text{°C}$ và $\Delta RH_{\text{giảm}} \ge 3\%$) $\rightarrow$ Cảm biến khỏe (`OK`).
     - Nếu giá trị đứng yên / gần như không đổi $\rightarrow$ Kết luận cảm biến bị kẹt phần tử đo (**`STUCK_FAULT`**), hiển thị cảnh báo lên TFT và gửi cờ lỗi về Server.
  5. Chuyển `heater_status = "COOLDOWN"` trong **30–60 giây** để chip nguội về nhiệt độ môi trường rồi mới về `"IDLE"`.

> **Cực kỳ quan trọng:** Trong suốt thời gian `HEATING` và `COOLDOWN`, firmware **không đẩy dữ liệu đo lên chuỗi báo cáo GSP chính thức** (hoặc đánh dấu bỏ qua) và **tạm khóa cảnh báo quá nhiệt** để tránh tạo đỉnh nhiệt giả trên biểu đồ bệnh viện.

#### Tầng 2 — Giám sát Heartbeat & Kiểm tra chéo 2 Node (Phối hợp Server + Firmware)
- **Mất kết nối (`NODE_OFFLINE`):** Server theo dõi Heartbeat; nếu quá **90 giây** không nhận được Heartbeat từ node nào $\rightarrow$ phát cảnh báo `NODE_OFFLINE`.
- **Kiểm tra chéo cùng khu vực:** Với 2 node đặt cùng 1 kho hoặc 1 tủ thuốc, Server so sánh liên tục:
  $$|T_1 - T_2| > 2 \times \text{sai số cảm biến} \quad \text{HOẶC} \quad |RH_1 - RH_2| > 2 \times \text{sai số cảm biến}$$
  *(Tham chiếu datasheet: SHT31-D $\pm 0.2\text{°C} / \pm 2\%\text{RH}$; SHT4x $\pm 0.1\text{--}0.2\text{°C} / \pm 1.5\text{--}1.8\%\text{RH}$).*
  Khi vượt ngưỡng lệch, Server gửi lệnh `RUN_HEATER_TEST` xuống **cả 2 node** để xác định chính xác node nào đang bị kẹt/trôi cảm biến.

---

## 3. Lưu ý phần cứng & TFT (ESP32-2432S028R CYD)
- **Bus I2C:** Kiểm tra chân SDA/SCL khả dụng trên board CYD (tránh xung đột với chân SPI của màn hình TFT `ILI9341` và thẻ nhớ SD).
- **Màn hình TFT 2.8":** Ngoài `T°`, `RH%`, `IP`, `Ton`, cần hiển thị rõ trạng thái khi chuyển sang:
  - `RESCUE AP: ESP01_RESCUE_AP` (kèm IP `192.168.4.1` hoặc mã QR nhỏ nếu có) khi mất mạng.
  - `HEATER TEST...` khi đang tự kiểm tra.
  - `DOOR OPEN` / `SENSOR FAULT` khi có sự kiện bất thường.

---

## 4. Kịch bản Test Nghiệm Thu Bắt Buộc (QA Checklist)
Dev phần cứng cần quay log/xuất số liệu cho đủ 4 bài test dưới đây trước khi bàn giao:

| STT | Tên bài test | Cách thực hiện | Chỉ tiêu đạt (Acceptance Criteria) |
| :--- | :--- | :--- | :--- |
| **1** | **Độ chính xác & Đáp ứng Heater** | So sánh SHT4x/SHT31-D với nhiệt ẩm kế chuẩn; vẽ đồ thị **5 phút** quanh lúc bật heater (so sánh cảm biến khỏe vs. giả lập kẹt giá trị). | Sai số nằm trong dải chuẩn; cảm biến khỏe thể hiện rõ đỉnh $\Delta T_{\text{tăng}}$ và đáy $\Delta RH_{\text{giảm}}$; cảm biến kẹt bắt đúng `STUCK_FAULT`; dữ liệu GSP không bị nhiễm đỉnh nhiệt giả sau cooldown. |
| **2** | **Mất mạng (Store-and-Forward + Auto SoftAP)** | Ngắt Wi-Fi chính trong **30 phút**. | 1) Đo thời gian ESP tự phát SoftAP ($\approx 30\text{s}$).<br>2) Dùng điện thoại kết nối `ESP01_RESCUE_AP`, mở được web xem real-time + biểu đồ 30 phút.<br>3) Bật lại Wi-Fi: đồng bộ bù **100%** bản ghi `Ton`, **0%** trùng lặp trên SQL Server. |
| **3** | **Chống báo giả mở cửa** | Mở cửa tủ thuốc **20 lần** (mỗi lần 30s–2 phút) vs. giả lập **rút nguồn tủ lạnh**. | Ghi nhận tỷ lệ giảm báo giả (**False Alarm Reduction %**) ở 20 lần mở cửa; phát hiện **100%** trường hợp rút nguồn hỏng tủ thật. |
| **4** | **Heartbeat & Kiểm tra chéo Tầng 2** | Rút nguồn 1 node; giả lập trôi sai số trên 1 trong 2 node đặt cùng kho. | Đo thời gian phát hiện `NODE_OFFLINE` ($\le 90\text{s}$); Server phát hiện lệch Tầng 2 và kích hoạt thành công Heater Self-Test trên cả 2 node để chỉ đúng node lỗi. |
