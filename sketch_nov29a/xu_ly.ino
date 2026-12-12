// Luồng chính mỗi 10 giây: đo -> ghi flash -> guiBu() gửi API / ghi thẻ SD, có ACK mới xoá khỏi flash

// ---------------- Chọn nơi lưu theo phương thức ----------------
bool kenhSanSang() { return laSD() ? coSD : WiFi.status() == WL_CONNECTED; }

KetQua xuLyMot(const BanGhi& b, bool hienMessage) {
  return laSD() ? ghiSD(b, hienMessage) : guiMot(b, hienMessage);
}

// ---------------- Mỗi 10 giây: đo + ghi vào hàng đợi flash ----------------
void doVaXuLy() {
  if (!docCamBien()) {
    thongDiep = String("Khong doc duoc ") + TEN_CAM_BIEN; mauThongDiep = DO;
    Serial.println(thongDiep);
    return;
  }
  danhGiaBaoDong(nhietDo, doAm, millis());          // Eq. 5: báo động tại chỗ, kể cả khi mất mạng / chưa có giờ
  int16_t t100 = lroundf(nhietDo * 100);
  uint16_t h100 = lroundf(doAm * 100);

  // Chưa có giờ -> giữ tạm trong RAM, khi có giờ sẽ tính lại giờ đo
  if (!coGio()) {
    if (soChoGio < CHO_GIO_MAX) choGio[soChoGio++] = {(uint32_t)millis(), t100, h100};
    thongDiep = "Chua co gio! Giu BOOT 3s de cai gio. Tam giu " + String(soChoGio) + " ban ghi";
    mauThongDiep = VANG;
    return;
  }

  // Giờ đo phải tăng dần: đồng hồ vừa bị chỉnh lùi (theo máy chủ) thì đẩy lên 1 s và đánh dấu,
  // vì máy chủ chống trùng theo (maNode, thoiGian) -> trùng giờ sẽ bị coi là bản ghi cũ và mất.
  static uint32_t gioTruoc = 0;
  BanGhi b = {(uint32_t)time(nullptr), t100, h100};   // node, cờ, CRC do ghiVaoFlash() điền
  if (b.thoiGian <= gioTruoc) {
    b.thoiGian = gioTruoc + 1;
    b.co |= CO_GIO_DIEU_CHINH;
  }
  gioTruoc = b.thoiGian;
  if (loiCamBien) {                                     // Tầng 1a: vẫn lưu + gửi, kèm cờ để server cảnh báo
    b.co |= CO_LOI_CAM_BIEN;
    thongDiep = "Nghi LOI CAM BIEN (Td>T hoac AH nhay)"; mauThongDiep = DO;
  }
  if (cuaMoSuyRa) b.co |= CO_CUA_MO;
  if (baoDong) b.co |= CO_BAO_DONG;

  // Ghi flash TRƯỚC; guiBu() trong loop gửi ngay và chỉ xoá khỏi flash khi có ACK
  if (ghiVaoFlash(b)) {
    if (!kenhSanSang()) {
      thongDiep = laSD() ? "LOI the SD - tam luu vao flash" : "Mat WiFi - da luu vao flash";
      mauThongDiep = laSD() ? DO : VANG;
    }
    return;
  }

  // Flash hỏng/không ghi được -> cố gửi/ghi thẳng để không mất bản ghi
  if (!kenhSanSang() || xuLyMot(b, true) == GUI_LOI) {
    thongDiep = "LOI: flash hong + mat ket noi, mat ban ghi!"; mauThongDiep = DO;
    Serial.println(thongDiep);
  }
}
