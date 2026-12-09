// Hàng đợi trên flash (LittleFS + NVS) và gửi bù khi có kết nối lại

// ---------------- Hàng đợi trên flash ----------------
void khoiDongFlash() {
  coFlash = LittleFS.begin(true);       // true: lần đầu tự format
  if (!coFlash) { Serial.println("Khong mo duoc LittleFS!"); return; }

  File f = LittleFS.open(FILE_HANG_DOI, "r");
  tongTrongFile = f ? f.size() / sizeof(BanGhi) : 0;
  if (f) f.close();

  prefs.begin("hangdoi", false);
  daGui = prefs.getUInt("daGui", 0);
  if (daGui > tongTrongFile) daGui = tongTrongFile;   // phòng dữ liệu lệch
  Serial.printf("Flash: %u ban ghi trong file, da gui %u, ton %u\n", tongTrongFile, daGui, soTon());
}

bool ghiVaoFlash(const BanGhi& b) {
  if (!coFlash) return false;
  if (LittleFS.totalBytes() - LittleFS.usedBytes() < DE_TRONG_FLASH) {
    Serial.println("Flash day, khong ghi them duoc!");
    return false;
  }
  File f = LittleFS.open(FILE_HANG_DOI, "a");
  if (!f) return false;
  bool ok = f.write((const uint8_t*)&b, sizeof(b)) == sizeof(b);
  f.close();
  if (ok) tongTrongFile++;
  return ok;
}

bool docTuFlash(uint32_t viTri, BanGhi& b) {
  File f = LittleFS.open(FILE_HANG_DOI, "r");
  if (!f) return false;
  bool ok = f.seek(viTri * sizeof(BanGhi)) && f.read((uint8_t*)&b, sizeof(b)) == sizeof(b);
  f.close();
  return ok;
}

// Đánh dấu bản ghi đầu hàng đợi đã xong; gửi hết thì xoá file
void boQuaBanGhiDau() {
  daGui++;
  if (daGui >= tongTrongFile) {
    LittleFS.remove(FILE_HANG_DOI);
    tongTrongFile = daGui = 0;
    Serial.println("Da gui bu xong, xoa hang doi");
  }
  prefs.putUInt("daGui", daGui);
}

// ---------------- Gửi bù (gọi liên tục trong loop) ----------------
void guiBu() {
  // Có giờ rồi -> chuyển các bản ghi chờ giờ trong RAM sang flash
  if (soChoGio > 0 && coGio()) {
    uint32_t bayGio = time(nullptr), upNay = millis();
    for (int i = 0; i < soChoGio; i++) {
      BanGhi b = {bayGio - (upNay - choGio[i].up) / 1000, choGio[i].t10, choGio[i].h10};
      ghiVaoFlash(b);
    }
    Serial.printf("Da chuyen %d ban ghi cho gio vao flash\n", soChoGio);
    soChoGio = 0;
  }

  static unsigned long lanThu = 0, cho = 0;
  if (soTon() == 0 || !kenhSanSang()) return;
  if (millis() - lanThu < cho) return;
  lanThu = millis();

  BanGhi b;
  if (!docTuFlash(daGui, b)) {          // bản ghi hỏng -> bỏ qua
    boQuaBanGhiDau();
    return;
  }
  KetQua kq = xuLyMot(b, false);
  if (kq == GUI_LOI) {
    cho = 10000;                        // lỗi -> nghỉ 10 giây rồi thử lại
  } else {
    boQuaBanGhiDau();
    cho = 200;                          // OK -> gửi bản tiếp theo sau 0.2 giây
    if (kq == GUI_OK) {
      String viec = laSD() ? "chep sang the SD" : "gui bu";
      thongDiep = soTon() ? "Dang " + viec + "... con " + String(soTon()) + " ban ghi"
                          : "Da " + viec + " xong";
      mauThongDiep = soTon() ? VANG : XANH_LA;
    }
  }
  veGiaTri();
}
