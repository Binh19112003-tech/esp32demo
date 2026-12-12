# Tài Liệu Đặc Tả Hệ Thống (System Specification)
**Tên đề tài:** Hệ thống Giám sát Nhiệt độ & Độ ẩm Tập trung (3 Node ESP32 + Enterprise Server / HIS)  
**Phiên bản:** 1.0 (Baseline theo kiến trúc thực tế hiện tại)  
**Ngày lập:** 09/12/2026  

---

## 1. Mục tiêu & Phạm vi hệ thống
Hệ thống được thiết kế để giám sát liên tục nhiệt độ và độ ẩm tại các khu vực bảo quản (tủ lạnh vắc-xin, tủ thuốc, phòng hóa chất/kho dược) theo tiêu chuẩn GSP, đảm bảo:
1. **Giám sát & Cảnh báo Real-time** khi có kết nối Wi-Fi/LAN tới máy chủ doanh nghiệp (HIS).
2. **Không mất dữ liệu khi mất mạng (Store-and-Forward):** Tự động lưu trữ cục bộ trên bộ nhớ không bay hơi (LittleFS / thẻ nhớ SD) và **đẩy dồn (Backfill)** toàn bộ dữ liệu tồn đọng ngay khi có mạng trở lại.
3. **Tối ưu chi phí hạ tầng:** Tận dụng tài nguyên Server sẵn có của doanh nghiệp (VM/Docker/Service nội bộ), không phụ thuộc Cloud bên thứ ba và không phát sinh phí thuê bao.

---

## 2. Kiến trúc tổng thể (Star Topology)

Hệ thống vận hành theo mô hình **Hình sao (Star Topology)**: các Node ESP32 kết nối độc lập trực tiếp qua Wi-Fi nội bộ tới API Server của doanh nghiệp (chưa sử dụng cơ chế Mesh/ESP-NOW truyền tiếp giữa các Node).

```mermaid
flowchart LR
    N1["ESP01 (Node 1)<br/>ESP32-CYD + SHT4x<br/>LittleFS / SD"] -->|Wi-Fi HTTP POST| API
    N2["ESP02 (Node 2)<br/>ESP32-CYD + SHT31-D<br/>LittleFS / SD"] -->|Wi-Fi HTTP POST| API
    N3["ESP03 (Node 3)<br/>ESP32-CYD + SHT4x<br/>LittleFS / SD"] -->|Wi-Fi HTTP POST| API

    subgraph ENT["Server Doanh Nghiệp (On-Premise)"]
        API["REST API Service<br/>(Node.js)"] --> DB[("SQL Server / DB")]
        DB --> HIS["HIS Monitor Dashboard<br/>& Báo cáo GSP"]
    end
```

### 2.1. Thành phần phần cứng (Edge Nodes)
- **Số lượng:** 03 Node hoạt động song song (`ESP01`, `ESP02`, `ESP03`).
- **Vi điều khiển & Hiển thị:** ESP32-2432S028R (CYD — tích hợp màn hình màu TFT 2.8").
- **Cảm biến:** SHT31-D / SHT4x (giao tiếp I2C).
- **Nguồn nuôi:** Nguồn DC kết hợp pin/sạc dự phòng (UPS mini) giúp duy trì hoạt động và bộ đếm thời gian (RTC nội) khi mất điện lưới.
- **Lưu trữ cục bộ:** Bộ nhớ Flash nội **LittleFS** (~1.4 MB khả dụng, cấu trúc struct nhị phân 12 byte/bản ghi $\approx$ 119,466 bản ghi, tương đương 13.8 ngày ở chu kỳ 10s hoặc 83 ngày ở chu kỳ 60s) hoặc **thẻ nhớ SD** (tùy chọn).

### 2.2. Thành phần máy chủ (Backend & HIS)
- **Hạ tầng:** Chạy trên 1 phân vùng/VM hoặc Docker container tại Server nội bộ doanh nghiệp.
- **API & Lưu trữ:** RESTful API (Node.js) nhận dữ liệu JSON từ các Node và ghi vào SQL Server (chống trùng lặp theo cặp `(maNode, thoiGian)`).
- **Giao diện giám sát:** Hiển thị trạng thái 3 Node, biểu đồ lịch sử nhiệt/ẩm, log API và xuất dữ liệu CSV / báo cáo GSP.

---

## 3. Đặc tả Luồng Vận Hành & Chế Độ Hoạt Động

```mermaid
sequenceDiagram
    participant U as Điện thoại (Admin)
    participant E as Node ESP32
    participant F as Bộ nhớ LittleFS / SD
    participant S as Server Doanh Nghiệp (API)

    Note over U,E: 1. Cấu hình ban đầu (AP Mode)
    U->>E: Kết nối Wi-Fi AP của Node
    U->>E: Cấp thông tin Wi-Fi (Optional) + Mốc thời gian hiện tại

    Note over E,S: 2. Trạng thái Có Mạng (Online - Real-time)
    loop Mỗi chu kỳ (10s / 60s)
        E->>E: Đọc SHT31/SHT4x & cập nhật màn hình TFT
        E->>S: HTTP POST {maNode, nhietDo, doAm, thoiGian}
        S-->>E: HTTP 201 Created (ACK)
    end

    Note over E,F: 3. Trạng thái Mất Mạng (Offline - Store-and-Forward)
    E->>S: HTTP POST (Timeout / Mất Wi-Fi)
    E->>F: Lưu bản ghi vào hàng đợi (Ton tăng dần)
    Note over E: Tạm ngừng cảnh báo real-time từ xa;<br/>Chỉ cảnh báo tại chỗ (TFT / Còi)

    Note over E,S: 4. Có Mạng Trở Lại (Backfill)
    loop Khi Ton > 0 và Wi-Fi Online
        E->>F: Đọc bản ghi cũ nhất
        E->>S: HTTP POST dữ liệu tồn đọng
        S-->>E: HTTP 201 ACK
        E->>F: Xóa bản ghi đã gửi (Ton giảm về 0)
    end
```

### 3.1. Giai đoạn 1: Cấu hình ban đầu (Provisioning)
- Khi khởi động lần đầu hoặc nhấn nút cấu hình, Node phát Wi-Fi ở chế độ **Access Point (AP)**.
- Người dùng dùng điện thoại kết nối vào Wi-Fi của Node để nhập:
  - **Thông tin Wi-Fi doanh nghiệp (SSID / Password):** Bắt buộc nếu dùng chế độ giám sát tập trung Real-time; *tùy chọn (optional)* nếu chỉ triển khai Node chạy độc lập ghi thẻ SD/LittleFS.
  - **Mốc thời gian hiện tại:** Đồng bộ từ trình duyệt/điện thoại xuống bộ đếm thời gian của ESP32.

### 3.2. Giai đoạn 2: Chế độ Online (Có Wi-Fi & Server)
- **Thu thập & Hiển thị:** Đọc nhiệt độ, độ ẩm từ cảm biến SHT31/SHT4x, hiển thị liên tục lên màn hình TFT 2.8" (`Nhiệt độ`, `Độ ẩm`, `IP`, `Ton`).
- **Gửi dữ liệu Real-time:** Gửi HTTP POST định kỳ (10s hoặc 60s) tới Endpoint API của Server Doanh Nghiệp.
- **Đồng bộ thời gian:** Tự động cập nhật/hiệu chỉnh lại giờ chuẩn qua NTP hoặc thời gian từ Server để tránh sai lệch đồng hồ (clock drift).
- **Cảnh báo Real-time:** Khi vượt ngưỡng cho phép, hệ thống phát cảnh báo đồng thời trên **HIS Dashboard** và **tại chỗ** (màn hình TFT / còi).

### 3.3. Giai đoạn 3: Chế độ Offline (Mất Wi-Fi / Mất Server)
- Node tự động chuyển sang hoạt động độc lập (**Store-and-Forward**):
  - **Không còn khả năng gửi cảnh báo real-time từ xa** lên Server/HIS.
  - Tiếp tục đo cảm biến theo chu kỳ, giữ cảnh báo tại chỗ trên màn hình TFT / còi.
  - Ghi toàn bộ bản ghi kèm `thoiGian` (tính từ RTC nội đã cấp lúc cấu hình/sync) vào **LittleFS hoặc thẻ nhớ SD**. Chỉ số tồn đọng **`Ton`** tăng lên theo từng chu kỳ và hiển thị trực tiếp trên màn hình.

### 3.4. Giai đoạn 4: Khôi phục mạng & Đẩy dồn (Backfill)
- Ngay khi kết nối Wi-Fi và API Server hoạt động trở lại:
  - Node ưu tiên đẩy dồn toàn bộ các bản ghi trong hàng đợi (`Ton > 0`) lên Server theo thứ tự FIFO.
  - Mỗi bản ghi chỉ được xóa khỏi hàng đợi Flash/SD sau khi nhận được phản hồi **`HTTP 201`** xác nhận từ Server.
  - Server thực hiện kiểm tra trùng lặp theo `(maNode, thoiGian)` để đảm bảo **0% bản ghi trùng lặp** và **100% tính liên tục** cho chuỗi dữ liệu báo cáo.

---

## 4. Đặc tả Giao tiếp Dữ liệu (API Contract)

- **Phương thức:** `POST`
- **Content-Type:** `application/json`
- **Payload gửi lên từ Node:**
```json
{
  "maNode": "ESP01",
  "nhietDo": 5.4,
  "doAm": 52.1,
  "thoiGian": "2026-12-09 18:30:00"
}
```
- **Phản hồi thành công (`201 Created`):**
```json
{
  "success": true,
  "statusCode": 201,
  "message": "Đã nhận dữ liệu",
  "data": {
    "id": 1024,
    "thoiGian": "2026-12-09 18:30:00"
  }
}
```

---

## 5. Giới hạn kỹ thuật & Hướng mở rộng (Giai đoạn sau)

| Hạng mục | Hiện trạng (v1.0) | Rủi ro / Lưu ý | Hướng nâng cấp đề xuất |
| :--- | :--- | :--- | :--- |
| **Đồng bộ giờ (RTC)** | Dùng RTC nội ESP32 (sync từ điện thoại / Wi-Fi) + Pin dự phòng | Nếu node sập nguồn hoàn toàn khi không có Wi-Fi, đồng hồ nội bị reset dẫn đến sai giờ bản ghi mới | Bổ sung module **RTC DS3231** (pin cúc áo CR2032, dùng chung bus I2C với SHT31/SHT4x) |
| **Chống báo giả mở cửa** | Cảnh báo ngay khi vượt ngưỡng (hoặc cấu hình ngưỡng cố định) | Mở cửa tủ thuốc 1–2 phút dễ gây báo giả | Bổ sung bộ đếm **độ trễ cảnh báo (Alert Delay 5–15 phút)** trên firmware / server |
| **Kết nối mạng** | Star Topology (Wi-Fi trực tiếp về Server) | Phụ thuộc vùng phủ Wi-Fi tại từng tủ/phòng | Giữ nguyên Star + LittleFS (đủ dùng cho thực tế), hoặc bổ sung ESP-NOW nếu cần vùng không có Wi-Fi |
