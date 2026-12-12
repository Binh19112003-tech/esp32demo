# Tóm tắt hội thoại: Định hướng viết bài báo khoa học cho hệ thống nhiệt ẩm kế y tế

- **Tài liệu gốc đã đánh giá:** `C:\Users\admin\Downloads\Tai_Lieu\Untitled document.docx`
- **Chủ đề:** Hệ thống giám sát nhiệt độ – độ ẩm trong ngành y tế (kho thuốc, kho hóa chất, phòng CT, phòng máy chủ) tuân thủ **WHO TRS 961, Annex 9 (Supplement 6)**.

---

## 1. Nơi đăng bài miễn phí
* **Bài báo khoa học (Academic):**
  * **Preprint miễn phí:** `arXiv`, `TechRxiv`, `bioRxiv / medRxiv`, `SSRN`, `OSF Preprints`.
  * **Hội nghị / Tạp chí trong nước (miễn phí hoặc phí thấp):** REV-ECIT, FAIR, CITA, RIVF, hoặc Tạp chí KH&CN của các trường đại học kỹ thuật (ĐHBK, ĐHQG, PTIT...).
  * **Tạp chí quốc tế miễn phí (Diamond Open Access):** Tra cứu trên [DOAJ](https://doaj.org/) với bộ lọc *"Without article processing charges (APCs)"*.
* **Bài viết chia sẻ / công nghệ (Non-academic):** Spiderum, Viblo, Dev.to, Hashnode, Substack, Medium, LinkedIn, hoặc gửi CTV báo điện tử.

---

## 2. Đánh giá tài liệu dự án (`Untitled document.docx`)
* **Hiện trạng:** Mới ở mức đề cương thiết kế sản phẩm (concept note), **chưa đủ** để viết bài báo khoa học ngay vì thiếu công thức thuật toán chi tiết và số liệu thực nghiệm.
* **Tiềm năng:** **Hoàn toàn đủ chất liệu** để nâng cấp thành 1 bài báo khoa học hoàn chỉnh.
* **3 USP cốt lõi trong tài liệu:**
  1. **Store-and-Forward (0% mất dữ liệu):** Đo 10s, ghi Flash 1 phút (gồm `avg`, `min`, `max`), có ACK mới xóa khỏi bộ nhớ tạm.
  2. **Kiến trúc nội bộ (On-premise):** `ESP node → Raspberry Pi gateway → LAN bệnh viện` cho phép nhiều phần mềm đọc dữ liệu mà không phụ thuộc Internet.
  3. **Phát hiện lỗi cảm biến 3 tầng:**
     * *Tầng 1 (tại node):* Ràng buộc vật lý (điểm sương, độ ẩm tuyệt đối) + chủ động bật **heater tích hợp** mỗi ngày để phát hiện cảm biến bị kẹt (`stuck`) hoặc chết.
     * *Tầng 2 (kiểm tra chéo):* Đặt 2 node tại khu vực quan trọng, lệch > $2\times$ sai số thì cảnh báo hỏng.
     * *Tầng 3:* Hiệu chuẩn định kỳ mỗi tháng.
* **Lưu ý kỹ thuật cần thống nhất:** Tài liệu đang nhắc cả `SHT31-D` (phần chọn cảm biến) và `SHT4x` (phần heater) — cần chốt thống nhất 1 mã khi viết bài.

---

## 3. Danh sách 15 tài liệu tham khảo (Related Work)

### Nhóm 1: Chuẩn WHO TRS 961 Annex 9
1. **WHO TRS No. 961, Annex 9 (2011)** — *Model guidance for the storage and transport of time- and temperature-sensitive pharmaceutical products (TTSPPs)*.
2. **WHO TRS 961, Annex 9, Supplement 6** — *Temperature and humidity monitoring systems for fixed storage areas*.
3. **WHO TRS 961, Annex 9, Supplement 7, 8 & 10** — *Qualification of temperature-controlled storage areas*, *Temperature mapping*, *Checking accuracy of monitoring devices*.

### Nhóm 2: IoT Cold Chain Monitoring
4. **Ronan D. Mendonça et al.** — *BlockColdChain: Vaccine Cold Chain Blockchain* (`arXiv:2104.14357`).
5. **ALIVE (arXiv)** — *A Low-Cost Interactive Vaccine Storage Environment Module ensuring easy portability and remote tracking of operational logistics*.
6. **Systematic Review (University of Twente)** — *Internet of Things Applications for Cold Chain Vaccine Tracking: A Systematic Literature Review*.
7. **Beyond Thresholds (arXiv:2608.15082)** — *A Quality-Aware Decision Intelligence Framework for Cold Chain IoT Systems*.
8. **Fog-Based Cold Chain (arXiv:2609.14036)** — *Real-World Deployment and Performance Characterisation of Fog-Based Deep Learning for Cold-Chain Temperature Prediction over LoRaWAN*.
9. **Ananya Nair (2021)** — *Adoption of Internet of Things (IoT) in Real-Time Pharmaceutical Cold Chain Monitoring*, IJRMP (DOI: `10.63345/ijrmp.v10.i10.2`).

### Nhóm 3: Sensor Fault Detection (Stuck, Drift, Self-diagnosis)
10. **Khan, R., Saeed, U., & Koo, I. (2024)** — *FedLSTM: A Federated Learning Framework for Sensor Fault Detection in Wireless Sensor Networks*, *Electronics* (MDPI).
11. **Hasan, M. N., Jan, S. U., & Koo, I. (2024)** — *Sensor Fault Detection and Classification Using Multi-Step-Ahead Prediction with a Long Short-Term Memory Autoencoder*, *Applied Sciences* (MDPI).
12. **MDPI Sensors (2023)** — *Fault Detection on the Edge and Adaptive Communication for State of Alert in Industrial Internet of Things*.
13. **Streaming Telemetry Benchmark (arXiv:2610.13783)** — *Distinguishing Process Change, Instrument Fault and Data-Path Corruption in Streaming Telemetry*.
14. **Drift & Calibration Scheduling (arXiv:2506.09186)** — *Not all those who drift are lost: Drift correction and calibration scheduling for the IoT*.
15. **HiFiNet (arXiv)** — *Hierarchical Fault Identification in Wireless Sensor Networks via Edge-Based Classification and Graph Aggregation*.

### Khoảng trống nghiên cứu (Research Gap)
Các nghiên cứu trước thường đẩy dữ liệu lên Cloud hoặc dùng mô hình AI/Deep Learning nặng (LSTM-AE, GAT) dễ nhầm môi trường ổn định với lỗi *stuck*. Đóng góp của dự án là giải pháp **nhẹ chạy trực tiếp trên ESP** (ràng buộc nhiệt động lực học + kích hoạt heater chủ động + kiểm tra chéo) kết hợp **Store-and-Forward 0% data loss** trong mạng LAN nội bộ đạt chuẩn WHO TRS 961.

---

## 4. Checklist đo đạc thực tế tại phòng quản lý hóa chất

### A. Dữ liệu bắt buộc phải xuất mang về
* **`sensor_logs.csv`:** `node_id`, `timestamp_node`, `timestamp_pi_recv`, `temp_avg`, `temp_min`, `temp_max`, `rh_avg`, `rh_min`, `rh_max`, `dew_point`, `abs_humidity`, `is_buffered`, `ack_status`.
* **Log đối chiếu thiết bị chuẩn của phòng:** Ghi/chụp số đo trên nhiệt ẩm kế chuẩn của phòng tại **5–10 mốc giờ** để tính sai số $\Delta T, \Delta RH$ (đối chiếu ngưỡng $\pm 0.5\,^\circ\text{C}$ và $\pm 5\%\,\text{RH}$ của WHO).
* **`pi_perf.csv`:** Log mỗi 5–10s gồm `%CPU`, `RAM (MB)`, `thời gian ghi DB + trả ACK (ms)`, `API response time (ms)`.

### B. 4 bài test thực nghiệm tại chỗ
1. **Đo nền & tác động nhất thời:** Chạy song song các node, ghi chú mốc giờ mở cửa phòng/tủ hóa chất để kiểm chứng bản ghi 1 phút (`min/max`) bắt được biến động ngắn.
2. **Test Store-and-Forward (ngắt mạng 15–30 phút):** Đo tỷ lệ phục hồi dữ liệu (mục tiêu `100%`), thời gian đồng bộ bù (giây), và tỷ lệ trùng lặp (`0%`).
3. **Test tải Raspberry Pi:** Cho các phần mềm khác đồng loạt đọc dữ liệu (real-time & lịch sử), đo độ trễ phản hồi API và kiểm tra xem Pi có bị chậm trả ACK cho ESP không.
4. **Test Heater 1 lần (nếu đã có firmware):** Ghi log 10s/lần trong 5 phút (trước – trong – sau khi bật heater) để lấy đường cong $\Delta T$ tăng, $\Delta RH$ giảm và thời gian hồi phục.

### C. Ảnh hiện trường
Chụp ảnh vị trí đặt node ESP cạnh thiết bị chuẩn trong phòng hóa chất, Raspberry Pi gateway, và giao diện phần mềm đang đọc dữ liệu để dùng làm hình minh họa *Experimental Setup*.
