# Tóm tắt hội thoại: Hệ thống Nhiệt ẩm kế trong ngành Y tế

- **Tài liệu gốc:** `C:\Users\admin\Downloads\Tai_Lieu\Untitled document.docx`
- **Trạng thái tài liệu:** Bản nháp ý tưởng (outline), chưa phải đặc tả kỹ thuật hoàn chỉnh.

---

## 1. Tổng quan & 3 USP chính
1. **Không mất dữ liệu, không phụ thuộc Internet:** Thiết bị tự lưu đệm, tự gửi bù khi có lại kết nối và vẫn kêu còi cảnh báo tại chỗ → chuỗi dữ liệu liên tục, sẵn sàng cho thanh tra GSP và kiểm định chất lượng.
2. **Tích hợp tập trung trên máy chủ bệnh viện:** Gom dữ liệu từ phòng máy chủ, phòng CT, kho hóa chất, kho thuốc về một nơi; tương thích đa phần mềm.
3. **Tự phát hiện cảm biến lỗi:** Kết hợp node tự kiểm tra, kiểm tra chéo và kiểm tra chủ động.

## 2. Tiêu chuẩn tham chiếu & Cảm biến
- **WHO TRS 961, Annex 9** (`trs961-annex9-supp6.pdf`) cho sản phẩm dược phẩm nhạy cảm nhiệt độ (TTSPP):
  - **Nhiệt độ:** Độ chính xác **± 0,5 °C** hoặc tốt hơn; đặt tại nơi biến động nhiệt lớn nhất, tránh tác động nhất thời (như mở cửa).
  - **Độ ẩm:** Độ chính xác **± 5% RH**; đặt tại vị trí bất lợi nhất (worst-case), tránh tác động nhất thời.
- **Cảm biến đề xuất:** **SHT31-D** (± 2% RH, ± 0,3 °C). *(Lưu ý: phần tự kiểm tra bằng heater lại nhắc tới dòng **SHT4x**).*

## 3. Quy trình hoạt động (Store-and-forward)
**Luồng dữ liệu:** `ESP node` → `Raspberry Pi gateway` → `LAN cơ sở` (các phần mềm khác / AI có thể đọc dữ liệu).

1. **Đo (mỗi 10 giây):** ESP node (cấp nguồn điện lưới hoặc PoE) đọc cảm biến.
2. **Ghi đệm (mỗi 1 phút):** Gộp 6 lần đo thành 1 bản ghi gồm **trung bình, min, max** + **heartbeat**, lưu xuống Flash/queue của node (chi tiết hơn chu kỳ 5–15 phút của WHO/GSP, không bỏ sót đợt vượt ngưỡng ngắn).
3. **Truyền & Xác nhận:** Ngay sau mỗi lần ghi, node gửi lên Pi gateway → Pi ghi vào DB → phản hồi **ACK** → node mới xóa khỏi bộ nhớ tạm. Nếu mất mạng, node giữ dữ liệu để gửi bù và vẫn kêu còi cảnh báo tại chỗ.
4. **Phát hiện cảm biến lỗi (3 tầng):**
   - **Tầng 1 (tại node):** Kiểm tra ràng buộc vật lý (điểm sương ≤ nhiệt độ, độ ẩm tuyệt đối không nhảy vô lý) + bật heater vài giây mỗi ngày 1 lần để kiểm tra phản ứng nhiệt/ẩm.
   - **Tầng 2 (kiểm tra chéo):** Lắp 2 node tại khu vực trọng yếu; lệch > 2 lần sai số → 1 cảm biến hỏng.
   - **Tầng 3 (định kỳ):** Hiệu chuẩn các node **1 tháng/lần**.

## 4. Đầu ra sản phẩm
- **Hệ thống phần cứng & Gateway:** ESP node (có Flash đệm, còi báo động) + Raspberry Pi gateway lưu DB nội bộ.
- **Chuỗi dữ liệu liên tục chuẩn thanh tra GSP:** Bản ghi 1 phút (avg, min, max, heartbeat) tập trung tại máy chủ bệnh viện, không đứt quãng khi mất Internet.
- **Cảnh báo tại chỗ & Giám sát sức khỏe cảm biến:** Còi báo vượt ngưỡng độc lập + phát hiện sớm cảm biến hỏng/kẹt.
- **Nguồn dữ liệu mở trên LAN:** Cho phép các phần mềm bệnh viện tích hợp hoặc tự huấn luyện model AI.

## 5. Các điểm còn thiếu trong tài liệu (Cần bổ sung)
1. **Phần viết dở:** Mục *"thuật toán tối ưu việc đọc ghi"* chưa có nội dung.
2. **Chưa thống nhất mã cảm biến:** Trên chọn **SHT31-D**, dưới dùng heater của **SHT4x**.
3. **Thiếu đặc tả đầu ra phần mềm & báo cáo GSP:** Chưa có UI/UX Dashboard, cấu hình ngưỡng từng loại phòng, định dạng xuất báo cáo thanh tra (PDF/Excel, audit log, lịch sử hiệu chuẩn).
4. **Thiếu chi tiết giao thức & hạ tầng:** Chưa chốt giao thức ESP ↔ Pi (MQTT/HTTP/RS485, Wi-Fi/PoE), định dạng payload, dung lượng Flash/thời gian lưu đệm tối đa khi mất mạng, cách đọc dữ liệu qua LAN (REST API/MQTT/DB view) và bảo mật/phân quyền.
5. **Thiếu kịch bản cảnh báo & sự cố:** Chưa có ngưỡng còi, thời gian trễ tránh báo giả khi mở cửa, kênh thông báo từ xa, và nguồn dự phòng (UPS) cho Pi / PoE switch khi mất điện lưới.
