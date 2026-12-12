# Phân Tích Thị Trường & Lợi Thế Cạnh Tranh
**Sản phẩm:** Hệ thống Giám sát Nhiệt độ & Độ ẩm Tập trung (3x ESP32-CYD + Store-and-Forward + On-Premise Server / HIS)  
**Phiên bản kiến trúc đối chiếu:** v1.0 (Star Topology)  
**Ngày lập:** 09/12/2026  

---

## 1. Bối cảnh & Phân nhóm các sản phẩm hiện có trên thị trường

Khi khảo sát các giải pháp giám sát nhiệt độ – độ ẩm đang lưu hành tại các phòng khám, nhà thuốc và cơ sở y tế, thị trường hiện chia thành **3 nhóm chính**:

1. **Nhóm 1 — Cảm biến IoT dân dụng giá rẻ (Tuya, Xiaomi, Sonoff...):** Giá ~150.000 – 400.000đ/điểm đo. Kết nối Wi-Fi/Zigbee đẩy lên Cloud của hãng.
2. **Nhóm 2 — Data Logger USB Offline (Elitech RC-5, LogTag, TempU...):** Giá ~300.000 – 1.500.000đ/thiết bị. Lưu dữ liệu vào bộ nhớ trong, xuất báo cáo bằng cách rút USB cắm vào máy tính.
3. **Nhóm 3 — Hệ thống giám sát GSP chuyên dụng ngoại nhập (Testo Saveris, Vaisala, Rotronic...):** Giá ~5.000.000 – 15.000.000đ/điểm đo (chưa tính Base/Gateway và phí phần mềm định kỳ).

---

## 2. Bảng So Sánh Trực Diện

| Tiêu chí đánh giá | Nhóm 1: IoT Dân dụng *(Tuya / Xiaomi)* | Nhóm 2: Data Logger USB *(Elitech / LogTag)* | Nhóm 3: Hệ GSP Ngoại nhập *(Testo / Vaisala)* | **Hệ thống của nhóm (v1.0)** |
| :--- | :---: | :---: | :---: | :---: |
| **Giám sát Real-time từ xa** | ✅ *(Qua App hãng)* | ❌ *(Đọc tay qua USB)* | ✅ | **✅ *(Qua Web / HIS nội bộ)*** |
| **Chịu lỗi khi mất Wi-Fi** | ❌ **Mất dữ liệu** | ✅ *(Lưu offline)* | ✅ *(Lưu đệm + đẩy bù)* | **✅ *(LittleFS/SD + Backfill)*** |
| **Chống trùng lặp khi đẩy bù** | ❌ | Không áp dụng | ✅ | **✅ *(Deduplication trên SQL)*** |
| **Vận hành nội bộ (On-Premise)** | ❌ *(Phụ thuộc Cloud ngoài)* | ✅ *(Offline)* | Khó *(Gateway/Cloud đóng)* | **✅ *(100% LAN, Server DN)*** |
| **Tích hợp trực tiếp vào HIS** | ❌ *(Không mở API LAN)* | ❌ *(Xuất Excel thủ công)* | Đắt & Phức tạp | **✅ *(REST API → SQL Server)*** |
| **Phí thuê bao duy trì** | Miễn phí / Giới hạn | 0đ | Cao *(Phí SaaS/năm)* | **0đ** |
| **Hiển thị tại chỗ** | Kém / Không có | LCD đơn sắc nhỏ | Tùy model | **✅ *TFT 2.8" (`T°`, `RH%`, `IP`, `Ton`)*** |
| **Chi phí phần cứng / điểm đo** | Rất thấp | Thấp – Trung bình | Rất cao | **Thấp *(~1/10 hàng ngoại)*** |

---

## 3. Năm Điểm Hơn Cốt Lõi Của Hệ Thống (Value Proposition)

### 3.1. Xử lý các ca bất thường (Abnormal Cases) thay vì chỉ chạy lúc lý tưởng
- Phần lớn thiết bị giá rẻ chỉ hoạt động tốt ở **case bình thường** (có điện, có mạng, Server sống). Khi mất Wi-Fi hoặc đứt mạng nội bộ, dữ liệu bị đứt quãng hoàn toàn — không đạt yêu cầu truy xuất liên tục trong kiểm tra GSP.
- Hệ thống của nhóm giải quyết triệt để bài toán **Store-and-Forward + Backfill**:
  - Mất mạng $\rightarrow$ tự chuyển sang lưu cục bộ vào **LittleFS / thẻ SD** (12 byte/bản ghi, lưu tối đa ~13.8 ngày @10s hoặc ~83 ngày @60s) và hiển thị biến đếm tồn đọng `Ton`.
  - Có mạng lại $\rightarrow$ tự động đẩy dồn (FIFO) và xác nhận từng gói bằng **`HTTP 201 ACK`**, kết hợp kiểm tra trùng lặp `(maNode, thoiGian)` trên SQL Server.

### 3.2. Kết hợp được ưu điểm của cả Real-time và Offline Logger
- **Hơn nhóm Data Logger USB:** Không phải đi từng tủ rút thiết bị cắm máy tính mới biết thuốc đã quá nhiệt. Nhân viên và quản lý xem được nhiệt độ theo thời gian thực ngay trên HIS.
- **Hơn nhóm IoT dân dụng:** Không bị mất trắng dữ liệu khi rớt Wi-Fi hoặc mất Internet.

### 3.3. Chạy 100% On-Premise trên Server Doanh Nghiệp — 0đ phí Cloud
- Không cần mua thêm Gateway trung gian hay thuê máy chủ Cloud bên thứ ba.
- Tận dụng trực tiếp 1 góc tài nguyên (VM/Docker/Service) trên **Server sẵn có của doanh nghiệp/bệnh viện**, đảm bảo bảo mật dữ liệu y tế nội bộ và tích hợp thẳng vào hệ thống **HIS** đang vận hành.

### 3.4. Chi phí tối ưu, dễ nhân rộng
- Sử dụng phần cứng phổ thông kết hợp cảm biến công nghiệp **SHT31-D / SHT4x** có độ chính xác cao, tích hợp sẵn màn hình màu **TFT 2.8"** quan sát trực tiếp tại cửa tủ.
- Tổng chi phí triển khai chỉ bằng **1/10 – 1/20** so với các hệ thống nhập khẩu cùng khả năng lưu đệm và giám sát tập trung.

---

## 4. Hạn chế hiện tại & Tính trung thực khoa học (Dùng khi phản biện)

Để bài báo cáo/phản biện đạt tính thuyết phục cao trước hội đồng, nhóm chủ động nhìn nhận các giới hạn của phiên bản `v1.0` so với thiết bị ngoại nhập đắt tiền:

1. **Đồng hồ thời gian thực khi sập nguồn hoàn toàn:** Hiện dùng RTC nội của ESP32 (nhận giờ lúc cấu hình AP / đồng bộ NTP-Server) kết hợp pin dự phòng. Nếu thiết bị mất điện hoàn toàn dẫn đến hết pin khi không có Wi-Fi, đồng hồ nội sẽ bị reset $\rightarrow$ *Hướng khắc phục (v2.0): bổ sung module RTC DS3231 có pin cúc áo riêng trên cùng bus I2C.*
2. **Độ trễ cảnh báo mở cửa tủ:** Cần bổ sung thuật toán lọc thời gian vượt ngưỡng (Alert Delay 5–15 phút) để tránh báo động giả khi nhân viên mở cửa tủ lấy thuốc 1–2 phút.
3. **Hiệu chuẩn đo lường:** Trước khi đưa vào vận hành chính thức trong kho dược chuẩn GSP, các đầu dò SHT31/SHT4x cần được hiệu chuẩn định kỳ tại đơn vị đo lường được cấp phép.
