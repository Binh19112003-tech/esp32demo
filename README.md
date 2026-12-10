# Hệ thống giám sát nhiệt ẩm GSP — ESP32 · Gateway Python · HIS / Digital Twin

Hệ thống giám sát nhiệt độ – độ ẩm liên tục cho tủ thuốc, tủ hoá chất, kho dược phẩm theo **WHO TRS 961, Annex 9 (GSP)**, chạy **hoàn toàn trong mạng nội bộ bệnh viện (không cần Internet)**. Đây là phần cài đặt cho bài báo AICT 2026 *"Resilient On-Premise Medical Temperature and Humidity Monitoring with Dual-Path Store-and-Forward, Multi-Tier Sensor Self-Diagnosis, and Edge AI/LLM Analytics"*.

Gồm 3 phần:

| Phần | Thư mục | Vai trò |
|---|---|---|
| **Firmware ESP32** | [`sketch_nov29a/`](sketch_nov29a/) | Đo 10 s/lần, lưu flash trước rồi gửi (Store-and-Forward), tự chẩn đoán cảm biến, báo động tại chỗ (Eq. 5), WiFi cứu hộ khi mất mạng |
| **Gateway** (backend) | [`server/`](server/) | Python, Clean Architecture, SQLite. Nhận dữ liệu, chống trùng, tính toán (Td, AH, MKT, gộp dữ liệu), nhật ký sự kiện, giám sát node mất kết nối |
| **Web** (frontend) | [`src/`](src/) | React + Three.js. Chế độ **Live** hiển thị dữ liệu thật từ gateway; chế độ **Mô phỏng** là Digital Twin 3D để trình diễn kịch bản |

---

## Mục lục

1. [Trạng thái so với bài báo](#1-trạng-thái-so-với-bài-báo)
2. [Kiến trúc](#2-kiến-trúc)
3. [Luồng chạy](#3-luồng-chạy)
4. [Cài đặt](#4-cài-đặt)
5. [API của gateway](#5-api-của-gateway)
6. [Xử lý edge case](#6-xử-lý-edge-case)
7. [Kiểm thử](#7-kiểm-thử)
8. [Tham số hiệu chỉnh](#8-tham-số-hiệu-chỉnh)
9. [Giới hạn hiện tại](#9-giới-hạn-hiện-tại)

---

## 1. Trạng thái so với bài báo

| Nội dung bài báo | Trạng thái |
|---|---|
| Bản ghi nhị phân 12 byte, CRC-8 (III.B) | ✅ Firmware |
| Store-and-Forward: ghi flash trước, chỉ xoá khi có HTTP 201 (III.B) | ✅ Firmware |
| Bộ đệm vòng trên LittleFS, flash đầy thì bỏ dữ liệu cũ nhất (III.B) | ✅ Firmware |
| SoftAP cứu hộ khi mất WiFi > 30 s (III.B) | ✅ Firmware |
| Heartbeat, NODE_OFFLINE sau 90 s (III.C) | ✅ Firmware + gateway (heartbeat gắn kèm mỗi gói 10 s) |
| Tầng 1a: Td, AH, phát hiện số đo vô lý (Eq. 1–2) | ✅ Firmware + gateway |
| Chống báo động giả khi mở cửa (Eq. 5) | ✅ Firmware (nhận biết cửa qua dT/dt, chưa có công tắc cửa) |
| MKT (Eq. 6), gộp avg/min/max, độ đầy đủ dữ liệu | ✅ Gateway |
| Nhật ký sự kiện / audit trail GSP | ✅ Gateway + web |
| Tầng 1b test bộ sưởi (Eq. 3), Tầng 2 kiểm tra chéo 2 node (Eq. 4) | ⏳ Cần SHT31-D/SHT4x và node thứ 2 |
| Công tắc cửa, còi, đèn báo | ⏳ Chưa khai báo phần cứng trong code |
| Dự báo EWMA/Holt, LLM cục bộ (Ollama) soạn CAPA | ⏳ Chưa làm (web hiện ẩn AI ở chế độ Live) |

Khác biệt cần ghi rõ khi viết bài: gateway là **Python + SQLite** (bài báo ghi Node.js + SQL Server 2019); heartbeat gắn kèm gói dữ liệu 10 s (bài báo cho phép "piggybacked"); gộp 1 phút làm ở gateway, node gửi mẫu thô 10 s.

---

## 2. Kiến trúc

```
 ┌──────────────── ESP32-2432S028R (ESP01) ────────────────┐          ┌──────────── Gateway (server/, cổng 1100) ────────────┐
 │ DHT11 ─► đo 10 s ─► Td/AH, Tầng 1a ─► báo động Eq. 5      │  POST    │ HTTP API ─► use case ─► SQLite (records, node_state,   │
 │                        │                    │ (LCD)       │ ───────► │                          events)                        │
 │                        ▼                    ▼             │ JSON +   │ luồng giám sát 10 s ─► NODE_OFFLINE / NODE_ONLINE       │
 │        hàng đợi vòng LittleFS (12 B/bản ghi, CRC-8)      │ heartbeat│                                                         │
 │                        │ guiBu(): gửi từ đầu hàng đợi    │ ◄─────── │ 201 + header Date (ESP32 lấy giờ theo gateway)          │
 │                        └─ có ACK 201 mới tiến con trỏ   │          └───────────────────────────▲─────────────────────────────┘
 │ Web nhỏ trên thiết bị: http://<IP> · http://esp01.local │                                      │ GET /api/... mỗi 5 s
 │ Mất WiFi > 30 s ─► WiFi cứu hộ ESP01_RESCUE_AP          │                                      │
 └──────────────────────────────────────────────────────────┘          ┌───────────────────────────┴─────────────────────────────┐
              ▲ điện thoại nhân viên (lúc mất mạng)                    │ Web (src/) — chế độ Live: CHỈ HIỂN THỊ                  │
                                                                       │ HIS · biểu đồ · bảng ngày · sự kiện · báo cáo GSP · 3D │
                                                                       └─────────────────────────────────────────────────────────┘
```

Nguyên tắc chính:

- **Mọi kết nối do ESP32 mở ra.** Gateway không gọi ngược vào thiết bị, nên vẫn chạy khi router bật AP isolation hoặc thiết bị ở subnet khác.
- **Web không gọi thẳng ESP32**, chỉ gọi gateway (cùng origin, không vướng CORS, dữ liệu không ra ngoài).
- **Ở chế độ Live, mọi tính toán nằm ở gateway**; web chỉ hiển thị. Chế độ Mô phỏng là bản demo riêng, tự tính trong trình duyệt.
- **Báo động quyết định ở thiết bị** (chạy cả khi mất mạng); gateway chỉ ghi nhận và hiển thị.

### Cấu trúc thư mục

```
sketch_nov29a/               Firmware (Arduino, ghép các tab .ino theo thứ tự tên file)
  sketch_nov29a.ino          khai báo chung, setup/loop
  cam_bien.ino               đọc DHT11, Td/AH, Tầng 1a
  canh_bao.ino               báo động Eq. 5
  xu_ly.ino                  luồng mỗi 10 s: đo -> cờ -> ghi flash
  hang_doi.ino               hàng đợi vòng LittleFS + gửi bù
  gui_api.ino                POST JSON + heartbeat + API key, đọc header Date
  gio.ino                    giờ: Date header, NTP tuỳ chọn, giữ giờ qua reset mềm
  cuu_ho.ino                 WiFi cứu hộ (SoftAP)
  cau_hinh.ino               trang cấu hình (giữ BOOT 3 s) + NVS
  web.ino, trang_du_lieu.h   web nhỏ trên thiết bị + /api/hien-tai, /api/gan-day
  lcd.ino, the_sd.ino        màn hình, chế độ lưu thẻ SD (CSV theo ngày)
bench_littlefs/              Sketch đo dung lượng/tốc độ LittleFS cho Bảng II (FORMAT flash!)
server/
  main.py                    composition root: serve | import-csv
  check.py                   self-check backend
  nodes.example.json         mẫu cấu hình node (copy thành nodes.json)
  gateway/domain/            thực thể + công thức thuần (không I/O)
  gateway/application/       use case + port (Protocol)
  gateway/infrastructure/    SQLite, đọc JSON/CSV, giờ VN
  gateway/interfaces/        HTTP API
src/
  live/useLiveData.ts        polling gateway, đổi sang kiểu dữ liệu của giao diện
  components/ui/             HIS, GSP, thanh bên Live/Mô phỏng, bảng ngày
  components/scene/          cảnh 3D
  simulation/                engine mô phỏng (chế độ Mô phỏng)
tests/firmware/              test C++ chạy trên PC cho hàng đợi và báo động
data/                        CSV xuất từ SQL Server của đợt thử 5 giờ (npm run seed nạp vào SQLite)
```

### Gateway — Clean Architecture

| Lớp | Thư mục | Được phép phụ thuộc |
|---|---|---|
| Domain | `gateway/domain/` | Chỉ thư viện chuẩn |
| Application | `gateway/application/` | Domain |
| Infrastructure | `gateway/infrastructure/` | Domain, Application (hiện thực port) |
| Interfaces | `gateway/interfaces/` | Application, Domain |
| Lắp ráp | `server/main.py` | Tất cả |

Đổi SQLite sang SQL Server chỉ cần viết lại `infrastructure/sqlite_repository.py` theo `application/ports.py`.

---

## 3. Luồng chạy

### 3.1. Mỗi 10 giây trên ESP32 (`xu_ly.ino`)

1. Đọc DHT11. Lỗi đọc (NaN) → báo trên LCD, bỏ lượt này.
2. Tính Td, AH; kiểm tra Tầng 1a → cờ `LOI_CAM_BIEN` nếu vô lý.
3. Đánh giá báo động Eq. 5 → cờ `CUA_MO`, `BAO_DONG`; tô thanh tiêu đề LCD.
4. Chưa có giờ → giữ tạm trong RAM (tối đa 360 bản = 1 giờ), có giờ thì chuyển vào flash với giờ tính ngược.
5. Đóng gói bản ghi 12 byte (giờ, T×100, RH×100, số node, cờ, CRC-8) và **ghi vào cuối hàng đợi flash**.
6. `guiBu()` (gọi liên tục trong `loop`) lấy bản ghi **đầu** hàng đợi, POST lên gateway; nhận **201** mới tiến con trỏ.

### 3.2. Hàng đợi vòng (`hang_doi.ino`)

- Các đoạn `/q/<số>.bin`, mỗi đoạn 2048 bản ghi (24 KB). Chỉ **ghi nối thêm** (LittleFS ghi đè giữa file rất chậm).
- `[dau, cuoi)` là các bản chưa gửi. `dau` lưu NVS **tối đa 1 lần/phút**; `cuoi` tính lại từ kích thước file lúc khởi động.
- Gửi xong một đoạn → xoá đoạn cũ hơn; **giữ lại 1 đoạn đã gửi** để trang cứu hộ xem xu hướng.
- Mở đoạn mới mà flash không đủ chỗ → xoá đoạn đã gửi đang giữ, rồi đến **đoạn cũ nhất chưa gửi** (đếm vào `ghiDe`).
- Gửi bù: 0,2 s/bản; lỗi thì nghỉ 10 s rồi thử lại.

### 3.3. Giờ thiết bị (`gio.ino`)

- Mỗi phản hồi của gateway có header **`Date`** → thiết bị chưa có giờ hoặc lệch > 2 s thì chỉnh theo gateway. Không cần Internet.
- Chưa có giờ và đang ở chế độ API → 15 s gửi một GET lên gateway chỉ để lấy giờ.
- Lưu cấu hình → đặt giờ theo điện thoại/máy tính đang mở trang. Khởi động lại bằng phần mềm → giữ giờ trong RTC RAM.
- NTP chỉ dùng khi nhập máy chủ NTP ở trang cấu hình.

### 3.4. Gateway nhận một gói (`IngestMeasurement`)

1. Kiểm tra JSON, `maNode` có trong `nodes.json`, **API key** (header `X-Api-Key`), giờ đúng định dạng.
2. Tính Td/AH nếu thiết bị chưa gửi; lưu `records` với `UNIQUE(maNode, thoiGian)` → gửi lại **trùng vẫn trả 201** nhưng không thêm dòng.
3. Bản ghi mới (không trùng) → so với bản ghi liền trước theo giờ đo → ghi sự kiện khi trạng thái đổi (`MO_CUA`, `VUOT_NGUONG`, `TRO_LAI_NGUONG`, `BAO_DONG`, `HET_BAO_DONG`, `LOI_CAM_BIEN`).
4. Lưu heartbeat (uptime, RSSI, RAM, Ton, ghiDe, IP, cảm biến) vào `node_state`.
5. Trả `201 {"success":true,...}` kèm header `Date`.

### 3.5. Giám sát kết nối (luồng nền 10 s, `SuperviseNodes`)

- 90 s không nhận gói nào → ghi `NODE_OFFLINE` đúng lúc `lastSeen + 90 s` (chỉ 1 lần).
- Nhận gói trở lại → ghi `NODE_ONLINE` kèm thời gian đã mất kết nối.
- Chạy cả khi không ai mở web.

### 3.6. Web chế độ Live (`src/live/useLiveData.ts`)

- Mỗi 5 s: `GET /api/nodes`, `/api/records` (30 phút gần nhất), `/api/events?limit=30`.
- Màn hình HIS gọi thêm `/api/records` theo khoảng ngày + mức gộp (mỗi 5 s) và `/api/days` (mỗi 30 s).
- Mặc định mở ngày có dữ liệu gần nhất của node; mức gộp "Tự động" do gateway chọn (≤ 500 điểm).
- Ẩn tab Gemini AI để dữ liệu thật không gửi lên cloud.

### 3.7. Báo động Eq. 5 (`canh_bao.ino`)

```
Báo động = ngoài ngưỡng VÀ ( ngoài ngưỡng liên tục > τ_g  HOẶC  (cửa đã đóng VÀ dT/dt ≥ 0) )
```

- "Cửa mở" = nhiệt độ tăng ≥ 0,3 °C hoặc độ ẩm tăng ≥ 3 % trong 10 s; hết tăng vọt 30 s coi như cửa đã đóng.
- dT/dt tính trên 30 s; phải giảm hơn 0,05 °C mới tính là "đang lạnh lại" (DHT11 dao động ±0,1 °C).
- Đã báo động thì giữ tới khi số đo về lại trong ngưỡng. Mọi số đo vẫn được ghi đủ.
- LCD: thanh tiêu đề **xanh** bình thường, **vàng** đếm giây τ_g, **đỏ** `BAO DONG T=8.9>8.0`.

### 3.8. WiFi cứu hộ (`cuu_ho.ino`)

- Mất WiFi > 30 s → phát `<maNode>_RESCUE_AP` (mật khẩu đặt ở trang cấu hình), captive portal mở `http://192.168.4.1`.
- Trang hiện số đo, Td/AH, trạng thái báo động, số bản ghi chờ gửi, biểu đồ ~1 giờ đọc thẳng từ hàng đợi flash.
- 60 s thử nối lại WiFi bệnh viện một lần; có WiFi lại ổn định 60 s → tắt AP, gửi bù.

---

## 4. Cài đặt

### 4.1. Yêu cầu

| Thành phần | Phiên bản |
|---|---|
| Python | 3.12 (chỉ thư viện chuẩn) |
| Node.js | 18+ (để build web; đang dùng 24) |
| Arduino IDE | 2.x + ESP32 core 2.x |
| Phần cứng | ESP32-2432S028R ("Cheap Yellow Display"), DHT11 ở cổng CN1 (GPIO 27) |

### 4.2. Gateway

```bash
cp server/nodes.example.json server/nodes.json     # rồi đặt apiKey cho từng node
npm run seed                                         # (tuỳ chọn) nạp CSV đợt thử 5 giờ từ data/
npm run server                                       # = python server/main.py serve, cổng 1100
```

`server/nodes.json` (không commit, chứa key thật):

```json
{
  "ESP01": { "apiKey": "…", "khuVuc": "Tủ Kit Xét Nghiệm (A)", "camBien": "DHT11",
             "tMin": 2, "tMax": 8, "hMin": 25, "hMax": 60 }
}
```

- `apiKey` rỗng = chấp nhận không có key (để firmware cũ chạy tạm; gateway in cảnh báo). Tạo key: `python -c "import secrets; print(secrets.token_urlsafe(24))"`.
- Đổi `nodes.json` phải khởi động lại gateway.
- Biến môi trường: `PORT` (1100), `DB_PATH` (`server/data.db`), `NODES_FILE` (`server/nodes.json`).
- Nạp CSV khác: `python server/main.py import-csv <file.csv>` (định dạng `"id","maNode","nhietDo","doAm","thoiGian"` xuất từ SQL Server; chạy lại không nhân đôi).
- **Windows Firewall** phải mở cổng 1100 cho mạng Private:
  ```
  netsh advfirewall firewall add rule name="GSP gateway 1100" dir=in action=allow protocol=TCP localport=1100
  ```

### 4.3. Web

```bash
npm install
npm run dev          # http://localhost:5173, tự chuyển /api sang gateway :1100
npm run build        # dist/ — gateway tự phục vụ dist/ ở http://<máy>:1100/
```

Bấm **Live (API)** ở góc trái trên để xem dữ liệu thật; **Mô phỏng** để chạy Digital Twin.

### 4.4. Firmware

1. Arduino IDE → board **ESP32 Dev Module**, phân vùng **Default 4MB with spiffs**.
2. Thư viện: **Adafruit GFX**, **Adafruit ST7789** (bo 2 cổng USB; bo 1 cổng Micro USB dùng ILI9341 → đổi `LCD_ST7789` thành `0`), **DHT sensor library** + **Adafruit Unified Sensor**, **ArduinoJson 7.x**.
3. Mở `sketch_nov29a/sketch_nov29a.ino`, nạp.
4. Thiết bị mới tự vào chế độ cấu hình (sau này: **giữ BOOT 3 giây**). Quét QR trên LCD để vào WiFi `ESP01-CauHinh` → trang `192.168.4.1`:

| Ô | Giá trị |
|---|---|
| Phương thức lưu | **Gửi lên API** (hoặc Thẻ SD: ghi CSV theo ngày, không cần mạng) |
| WiFi / mật khẩu | WiFi **2.4 GHz** cùng mạng với gateway |
| Địa chỉ API | `http://<IP gateway>:1100/aiot/do-moi-truong` |
| Mã node | Trùng khoá trong `nodes.json` (vd `ESP01`) |
| API key | Trùng `apiKey` của node; để trống = giữ key cũ; gõ `-` để xoá |
| Ngưỡng nhiệt độ / độ ẩm, τ_g | Mặc định 2–8 °C, 25–60 %, 5 phút |
| Máy chủ NTP | Để trống (giờ lấy theo gateway) |
| Mật khẩu WiFi cấu hình / cứu hộ | ≥ 8 ký tự; nên đổi khỏi `12345678` |

5. LCD hiện `WiFi: 192.168.x.y`, dòng thông báo "Da nhan du lieu" → đã nối gateway.

### 4.5. Kiểm tra kết nối

- Điện thoại cùng WiFi mở `http://<IP gateway>:1100/api/nodes` → thấy JSON.
- Trang thiết bị: `http://<IP ESP32>/` hoặc `http://esp01.local`.
- Serial Monitor 115200: `Flash: hang doi [x, y) ton ...`, `Gui {...} -> HTTP 201`.

---

## 5. API của gateway

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| POST | `/aiot/do-moi-truong` | ESP32 gửi số đo (+ heartbeat). Header `X-Api-Key` |
| GET | `/api/nodes` | Trạng thái từng node: số mới nhất, Td/AH, online, giây im lặng, vượt ngưỡng, báo động, cửa, lỗi cảm biến, MKT 24 h, heartbeat, ngày đầu/cuối có dữ liệu |
| GET | `/api/records?maNode&tu&den&tuNgay&denNgay&buoc` | Lịch sử gộp TB/min/max. `buoc` = `auto` (mặc định) \| `1` (từng bản) \| số giây \| `ngay` \| `thang`. `tuNgay/denNgay` theo giờ VN. Trả `{buoc, catBot, rows}` |
| GET | `/api/days?maNode` | Mỗi ngày: số bản ghi, khung đo, % đầy đủ trong khung, % phủ ngày, min/max/TB, MKT, số lần vượt |
| GET | `/api/events?maNode&tu&den&limit` | Nhật ký sự kiện, mới nhất trước (tối đa 1000) |
| GET | `/*` | File tĩnh của web trong `dist/` |

Gói ESP32 gửi:

```json
{"maNode":"ESP01","nhietDo":6.10,"doAm":32.50,"thoiGian":"2026-12-09 07:00:10",
 "td":-9.19,"ah":2.41,"co":0,
 "uptime":3600,"rssi":-61,"heap":182000,"ton":0,"ghiDe":0,"ip":"192.168.1.50","camBien":"DHT11"}
```

`thoiGian` là giờ Việt Nam. `co` là các bit cờ: `0x01` cửa mở, `0x02` báo động, `0x04` đang sưởi, `0x08` lỗi cảm biến, `0x80` giờ bị đẩy +1 s.

Mã trả về và cách firmware xử lý:

| Mã | Khi nào | Firmware |
|---|---|---|
| **201** | Lưu được, hoặc **bản ghi đã có (trùng)** | Xoá khỏi hàng đợi |
| 400 / 422 | JSON hỏng, thiếu/sai `nhietDo`, `doAm`, `thoiGian` | **Bỏ** bản ghi (gửi lại cũng vô ích) |
| 401 | Sai / thiếu API key | **Giữ**, thử lại sau 10 s |
| 403 | `maNode` chưa có trong `nodes.json` | **Giữ**, thử lại sau 10 s |
| 413 | Gói > 4 KB | Giữ |
| 5xx / mất kết nối | Gateway lỗi / tắt | **Giữ**, thử lại sau 10 s |

---

## 6. Xử lý edge case

### Mạng

| Tình huống | Xử lý | Ở đâu |
|---|---|---|
| Mất WiFi, gateway tắt, server lỗi | Vẫn đo và ghi flash; LCD hiện Ton tăng dần; có mạng lại gửi bù theo đúng thứ tự cũ → mới | `xu_ly.ino`, `hang_doi.ino` |
| Mất WiFi > 30 s | Bật WiFi cứu hộ, nhân viên xem số đo bằng điện thoại | `cuu_ho.ino` |
| Gửi thành công nhưng mất phản hồi (timeout) | Thiết bị gửi lại; gateway thấy trùng `(maNode, thoiGian)` → trả 201, không thêm dòng | `sqlite_repository.py` |
| Gateway không nhận gói 90 s | Sự kiện `NODE_OFFLINE`; web hiện "Offline (>90s)", giữ số cuối cùng, không bịa số mới | `SuperviseNodes` |
| Router bật AP isolation / khác subnet | Thiết bị luôn là bên mở kết nối, gateway không cần gọi vào thiết bị | thiết kế |
| Sai API key / node chưa đăng ký | 401 / 403 → thiết bị **giữ** dữ liệu; sửa cấu hình là tự gửi bù | `http_api.py` |
| Trường heartbeat sai kiểu, IP lạ (`javascript:...`) | Chỉ bỏ trường đó, vẫn nhận số đo; IP phải là địa chỉ IP thật | `http_api.py` |

### Nguồn điện và flash

| Tình huống | Xử lý |
|---|---|
| Mất điện | Hàng đợi nằm trên LittleFS (không mất). Con trỏ `dau` lưu thưa (≤ 1 lần/phút) → khởi động lại có thể **gửi lại tối đa ~1 phút** bản đã gửi; gateway bỏ trùng |
| Mất điện đúng lúc đang ghi | LittleFS chỉ lưu thay đổi khi đóng file → không có bản ghi ghi dở; nếu kích thước lẻ thì nhảy sang đoạn mới |
| Mất điện sau khi gửi xong 1 đoạn nhưng chưa kịp xoá | Khởi động lại tự dọn các đoạn đã gửi cũ hơn đoạn được giữ |
| Flash đầy (mất mạng ~13 ngày) | Bộ đệm vòng: xoá đoạn cũ nhất, **luôn ghi được dữ liệu mới**; số bản mất đếm ở `ghiDe` (NVS), hiện trên web |
| Bản ghi hỏng (sai CRC-8) | Bỏ qua, không gửi dữ liệu sai |
| Nâng cấp từ firmware cũ (`/queue.bin` 8 byte) | Lần khởi động đầu chép phần chưa gửi sang hàng đợi mới, đổi x10 → x100, rồi mới xoá file cũ. Thiếu chỗ thì giữ file cũ |
| Flash hỏng hẳn | Cố gửi thẳng không qua flash; thất bại thì báo "mat ban ghi" trên LCD |

### Thời gian

| Tình huống | Xử lý |
|---|---|
| Mất điện → mất giờ (không có RTC) | Đo vẫn tiếp tục, giữ trong RAM (≤ 1 giờ); có giờ (gateway / trang cấu hình) thì tính ngược giờ đo rồi ghi flash |
| Đồng hồ ESP32 trôi | Chỉnh theo header `Date` mỗi lần gửi nếu lệch > 2 s |
| Đồng hồ bị chỉnh **lùi** | Giờ đo bắt buộc tăng dần: trùng/lùi thì +1 s và đặt cờ `0x80` — không thì gateway coi là bản trùng và **mất dữ liệu** |
| Mạng bệnh viện không có Internet | Không dùng NTP mặc định; giờ lấy theo gateway trong LAN |
| Gom ngày/tháng | Theo lịch giờ Việt Nam (UTC+7), không theo UTC |

### Cảm biến và báo động

| Tình huống | Xử lý |
|---|---|
| DHT11 đọc lỗi (NaN) | Bỏ lượt đo, báo trên LCD |
| RH > 100 % (Td > T) | Cờ `LOI_CAM_BIEN`, vẫn lưu và gửi, gateway ghi sự kiện |
| AH nhảy > 1,5 g/m³ trong 10 s mà T gần như đứng yên | Cờ `LOI_CAM_BIEN` (mở cửa làm cả T lẫn AH đổi nên không bị tính). Một lần đọc sai sinh 2 bản có cờ liền nhau |
| Mở cửa lấy thuốc rồi đóng | Chỉ cảnh báo vàng trong τ_g, không báo động; vẫn ghi đủ min/max |
| Máy nén hỏng (nhiệt tăng từ từ) | Không có dấu hiệu "mở cửa" + không lạnh lại → **báo động sau ~30–40 s**, không chờ τ_g |
| Cửa mở lâu, không lạnh lại | Hết dấu hiệu tăng vọt 30 s mà dT/dt ≥ 0 → báo động |
| Lạnh lại nhưng quá chậm | Báo động đúng lúc hết τ_g |
| Đang báo động mà nhiệt bắt đầu giảm | Giữ báo động tới khi về lại trong ngưỡng (không nhấp nháy) |

### Dữ liệu và hiển thị

| Tình huống | Xử lý |
|---|---|
| Node chưa từng có dữ liệu | Web hiện "--" / "Chưa có dữ liệu", không dùng số giả, không ghi "Đạt chuẩn GSP" |
| Khoảng ngày quá dài cho mức gộp đã chọn | Gateway trả tối đa 2000 nhóm và cờ `catBot`; web nhắc chọn "Tự động" |
| "100 % đầy đủ" nhưng thiết bị tắt cả buổi chiều | Bảng ngày có 2 cột: **đủ trong khung đo** và **phủ cả ngày** |
| Dữ liệu thật không được lên cloud | Chế độ Live ẩn Gemini AI |

---

## 7. Kiểm thử

```bash
npm run check:server        # backend: nhận, chống trùng, key, gộp, ngày, sự kiện, giám sát offline
npx tsc -b && npm run build # frontend

# Firmware, chạy trên PC (g++ C++17), include thẳng file .ino với LittleFS/NVS giả:
g++ -std=c++17 -O1 -o hang_doi_test tests/firmware/hang_doi_test.cpp && ./hang_doi_test
g++ -std=c++17 -o canh_bao_test tests/firmware/canh_bao_test.cpp && ./canh_bao_test
```

Thí nghiệm trên thiết bị thật cho bài báo:

1. **Benchmark LittleFS** (Bảng II): nạp `bench_littlefs/`, đọc bảng kết quả ở Serial. ⚠️ Sketch **format LittleFS** — chỉ chạy trên board thử hoặc khi Ton = 0, xong nạp lại firmware chính.
2. **Rút router** vài phút: đo thời gian bật WiFi cứu hộ, Ton cao nhất, thời gian gửi bù xong; bảng ngày phải còn **đủ 100 %**.
3. **Mở cửa tủ** 30–60 s nhiều lần: đếm số báo động (kỳ vọng 0, chỉ cảnh báo vàng).

---

## 8. Tham số hiệu chỉnh

Phần cứng thật không giống lý thuyết — các giá trị sau chọn cho tủ lạnh 2–8 °C với DHT11, cần chỉnh khi đổi cảm biến hoặc môi trường.

| Tham số | Giá trị | File |
|---|---|---|
| Chu kỳ đo | 10 s | `sketch_nov29a.ino` (`CHU_KY`) |
| Nhảy AH coi là lỗi cảm biến | 1,5 g/m³ / 10 s, khi ΔT < 0,5 °C | `cam_bien.ino` |
| Nhận biết mở cửa | +0,3 °C hoặc +3 %RH / 10 s; đóng sau 30 s | `canh_bao.ino` |
| Ngưỡng "đang lạnh lại" | dT < −0,05 °C / 30 s | `canh_bao.ino` |
| Ngưỡng, τ_g | 2–8 °C, 25–60 %, 5 phút | Trang cấu hình thiết bị |
| Bật / tắt WiFi cứu hộ | 30 s / 60 s ổn định; thử lại 60 s | `cuu_ho.ino` |
| Kích thước đoạn hàng đợi | 2048 bản (24 KB), chừa 32 KB | `sketch_nov29a.ino` |
| Offline sau / gửi bù nếu trễ hơn | 90 s / 30 s | `server/gateway/domain/calculations.py` |
| Điểm tối đa khi gộp tự động | 500 | `calculations.py` |
| Ngưỡng theo node (gateway) | `tMin/tMax/hMin/hMax` | `server/nodes.json` |

---

## 9. Giới hạn hiện tại

- Firmware chưa được biên dịch trong môi trường phát triển hiện tại (thiếu ESP32 core); logic hàng đợi, báo động, đọc giờ đã test trên PC.
- ESP32 gửi HTTP thường: API key chống gửi giả nhưng không chống nghe lén trong LAN.
- Ngưỡng báo động đặt riêng ở thiết bị (để chạy khi mất mạng) và ở gateway (`nodes.json`) — cần giữ khớp nhau.
- Heartbeat trên web là giá trị cuối cùng thiết bị gửi; khi đang mất mạng không cập nhật được.
- Chế độ Live vẫn còn vài nhãn của bản mô phỏng ("PI ONLINE", "Dò tìm mạng & Lưu Flash").
- Gộp theo ngày dùng cùng điều kiện vượt ngưỡng viết bằng SQL (trùng ý với domain) — đổi luật thì sửa cả hai.
