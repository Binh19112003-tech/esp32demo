// Luồng chính mỗi 10 giây: đo -> gửi API / ghi thẻ SD, lỗi thì tạm lưu flash

// ---------------- Chọn nơi lưu theo phương thức ----------------
bool kenhSanSang() { return laSD() ? coSD : WiFi.status() == WL_CONNECTED; }

KetQua xuLyMot(const BanGhi& b, bool hienMessage) {
  return laSD() ? ghiSD(b, hienMessage) : guiMot(b, hienMessage);
}

// ---------------- Mỗi 10 giây: đo + gửi/ghi hoặc tạm lưu flash ----------------
void doVaXuLy() {
  if (!docCamBien()) {
    thongDiep = "Khong doc duoc DHT11"; mauThongDiep = DO;
    Serial.println(thongDiep);
    return;
  }
  int16_t t10 = lroundf(nhietDo * 10);
  uint16_t h10 = lroundf(doAm * 10);

  // Chưa có giờ -> giữ tạm trong RAM, khi có giờ sẽ tính lại giờ đo
  if (!coGio()) {
    if (soChoGio < CHO_GIO_MAX) choGio[soChoGio++] = {(uint32_t)millis(), t10, h10};
    thongDiep = "Chua co gio! Giu BOOT 3s de cai gio. Tam giu " + String(soChoGio) + " ban ghi";
    mauThongDiep = VANG;
    return;
  }

  BanGhi b = {(uint32_t)time(nullptr), t10, h10};

  // Không tồn đọng + kênh sẵn sàng -> gửi/ghi thẳng, không qua flash
  if (soTon() == 0 && soChoGio == 0 && kenhSanSang()) {
    if (xuLyMot(b, true) != GUI_LOI) return;
  } else if (!kenhSanSang()) {
    thongDiep = laSD() ? "LOI the SD - tam luu vao flash" : "Mat WiFi - da luu vao flash";
    mauThongDiep = laSD() ? DO : VANG;
  }

  // Lỗi / mất kênh / còn tồn đọng -> ghi vào cuối hàng đợi flash (giữ đúng thứ tự)
  if (!ghiVaoFlash(b)) {
    thongDiep = "LOI: flash day hoac hong, mat ban ghi!"; mauThongDiep = DO;
  }
}
