// Hàng đợi vòng trên flash (LittleFS + NVS), ghi trước - xoá sau ACK, và gửi bù khi có kết nối lại
//
// Bố cục: /q/<đoạn>.bin, mỗi đoạn tối đa BG_MOI_DOAN bản ghi 12 byte. Bản ghi thứ i (chỉ số tuyệt đối)
// nằm ở đoạn i / BG_MOI_DOAN, vị trí (i % BG_MOI_DOAN) * 12. [dau, cuoi) là các bản ghi chưa gửi.
//  - Ghi: nối vào đoạn của "cuoi". Mở đoạn mới mà flash không đủ chỗ -> xoá đoạn cũ nhất (bộ đệm vòng).
//  - Gửi: đọc bản ghi "dau", có ACK thì dau++. Giữ lại 1 đoạn đã gửi gần nhất (để trang cứu hộ /api/gan-day
//    xem được xu hướng gần đây), đoạn cũ hơn thì xoá. Flash đầy thì đoạn giữ lại này bị xoá trước tiên.
//  - Khởi động: cuoi tính từ đoạn mới nhất + kích thước file, dau đọc NVS (không cần lưu cuoi).

// ---------------- Tiện ích ----------------
uint8_t crc8(const uint8_t* p, size_t n) {       // CRC-8, đa thức 0x07
  uint8_t c = 0;
  while (n--) {
    c ^= *p++;
    for (int i = 0; i < 8; i++) c = (c & 0x80) ? (uint8_t)((c << 1) ^ 0x07) : (uint8_t)(c << 1);
  }
  return c;
}

uint8_t soCuaNode() {                            // "ESP01" -> 1 (không có số -> 0)
  String so;
  for (char ch : maNode) if (isDigit(ch)) so += ch;
  return (uint8_t)so.toInt();
}

String tenDoan(uint32_t doan) { return String(THU_MUC_HANG_DOI) + "/" + String(doan) + ".bin"; }

// Lưu "dau" vào NVS thưa (tối đa 1 lần/phút) để đỡ mòn flash NVS.
// Mất điện -> gửi lại tối đa ~1 phút bản ghi đã gửi; máy chủ chống trùng (vẫn trả 201) nên không sao.
void luuDau(bool ngay) {
  static uint32_t daLuu = 0xFFFFFFFF;
  static unsigned long lanLuu = 0;
  if (dau == daLuu) return;
  if (ngay || millis() - lanLuu >= 60000) {
    prefs.putUInt("dau", dau);
    daLuu = dau;
    lanLuu = millis();
  }
}

// ---------------- Khởi động ----------------
void khoiDongFlash() {
  coFlash = LittleFS.begin(true);       // true: lần đầu tự format
  if (!coFlash) { Serial.println("Khong mo duoc LittleFS!"); return; }
  if (!LittleFS.exists(THU_MUC_HANG_DOI)) LittleFS.mkdir(THU_MUC_HANG_DOI);
  prefs.begin("hangdoi", false);
  soGhiDe = prefs.getUInt("ghiDe", 0);
  dau = prefs.getUInt("dau", 0);

  // Tìm đoạn cũ nhất / mới nhất từ tên file
  bool coDoan = false;
  uint32_t doanDau = 0, doanCuoi = 0;
  size_t coDoanCuoi = 0;
  File thuMuc = LittleFS.open(THU_MUC_HANG_DOI);
  while (File f = thuMuc.openNextFile()) {
    String ten = f.name();
    int cheo = ten.lastIndexOf('/');
    if (cheo >= 0) ten = ten.substring(cheo + 1);
    uint32_t doan = strtoul(ten.c_str(), nullptr, 10);
    if (!coDoan || doan < doanDau) doanDau = doan;
    if (!coDoan || doan >= doanCuoi) { doanCuoi = doan; coDoanCuoi = f.size(); }
    coDoan = true;
    f.close();
  }
  thuMuc.close();

  // Đoạn đã gửi hết cũ hơn đoạn được giữ lại (mất điện đúng lúc chưa kịp xoá) -> xoá, kẻo nằm lại mãi
  while (coDoan && doanDau < doanCuoi && doanDau + 1 < dau / BG_MOI_DOAN) LittleFS.remove(tenDoan(doanDau++));

  if (coDoan) {
    cuoi = doanCuoi * BG_MOI_DOAN + coDoanCuoi / sizeof(BanGhi);
    // LittleFS chỉ lưu thay đổi khi đóng file nên không có bản ghi ghi dở; phòng hờ thì sang đoạn mới
    if (coDoanCuoi % sizeof(BanGhi)) cuoi = (doanCuoi + 1) * BG_MOI_DOAN;
    if (dau < doanDau * BG_MOI_DOAN) dau = doanDau * BG_MOI_DOAN;   // đoạn trước đó đã xoá = đã gửi/ghi đè
    if (dau > cuoi) dau = cuoi;
  } else {
    cuoi = dau;                          // hết tồn: đi tiếp từ chỉ số cũ để chỉ số luôn tăng
  }
  chuyenHangDoiCu();
  Serial.printf("Flash: hang doi [%u, %u) ton %u, da ghi de %u\n", dau, cuoi, soTon(), soGhiDe);
}

// Firmware cũ: /queue.bin bản ghi 8 byte (giờ, t x10, h x10) + NVS "daGui". Chép phần chưa gửi sang
// hàng đợi mới rồi mới xoá file cũ -> nâng cấp firmware không mất bản ghi nào.
void chuyenHangDoiCu() {
  const char* FILE_CU = "/queue.bin";
  if (!LittleFS.exists(FILE_CU)) return;
  struct __attribute__((packed)) BanGhiCu { uint32_t thoiGian; int16_t t10; uint16_t h10; };
  File f = LittleFS.open(FILE_CU, "r");
  uint32_t tong = f ? f.size() / sizeof(BanGhiCu) : 0;
  uint32_t daGuiCu = min(prefs.getUInt("daGui", 0), tong);
  uint32_t daChep = 0;
  BanGhiCu c;
  if (f && f.seek(daGuiCu * sizeof(BanGhiCu))) {
    while (f.read((uint8_t*)&c, sizeof(c)) == sizeof(c)) {
      BanGhi b = {c.thoiGian, (int16_t)(c.t10 * 10), (uint16_t)(c.h10 * 10)};
      if (!ghiVaoFlash(b)) break;
      daChep++;
    }
  }
  if (f) f.close();
  if (daChep == tong - daGuiCu) {
    LittleFS.remove(FILE_CU);
    prefs.remove("daGui");
    Serial.printf("Da chuyen %u ban ghi tu hang doi cu (8 byte) sang 12 byte\n", daChep);
  } else {
    // Giữ file cũ để không mất dữ liệu; lần khởi động sau chép lại (bản trùng máy chủ tự bỏ)
    Serial.printf("LOI: chi chuyen duoc %u/%u ban ghi cu, giu lai %s\n", daChep, tong - daGuiCu, FILE_CU);
  }
}

// ---------------- Ghi / đọc ----------------
// Xoá đoạn cũ nhất khi flash đầy. Trả false nếu không còn đoạn nào cũ hơn đoạn đang ghi.
bool xoaDoanCuNhat() {
  // Ưu tiên xoá đoạn đã gửi đang giữ lại để xem xu hướng -> không mất bản ghi chưa gửi nào
  if (dau >= BG_MOI_DOAN && LittleFS.remove(tenDoan(dau / BG_MOI_DOAN - 1))) return true;
  uint32_t doan = dau / BG_MOI_DOAN;
  if (doan >= cuoi / BG_MOI_DOAN) return false;
  uint32_t ketThuc = (doan + 1) * BG_MOI_DOAN;
  uint32_t mat = min(ketThuc, cuoi) - dau;
  LittleFS.remove(tenDoan(doan));
  dau = ketThuc;
  soGhiDe += mat;
  prefs.putUInt("ghiDe", soGhiDe);
  luuDau(true);
  Serial.printf("Flash day: xoa doan %u, mat %u ban ghi cu nhat (tong %u)\n", doan, mat, soGhiDe);
  return true;
}

bool ghiVaoFlash(BanGhi b) {
  if (!coFlash) return false;
  b.node = soNode;
  b.duTru = 0;
  b.crc = crc8((const uint8_t*)&b, sizeof(b) - 1);
  if (cuoi % BG_MOI_DOAN == 0) {        // sắp mở đoạn mới -> đảm bảo đủ chỗ cho cả đoạn
    while (LittleFS.totalBytes() - LittleFS.usedBytes() < BG_MOI_DOAN * sizeof(BanGhi) + DE_TRONG_FLASH) {
      if (!xoaDoanCuNhat()) { Serial.println("Flash day, khong ghi them duoc!"); return false; }
    }
  }
  File f = LittleFS.open(tenDoan(cuoi / BG_MOI_DOAN), "a");
  if (!f) return false;
  bool ok = f.write((const uint8_t*)&b, sizeof(b)) == sizeof(b);
  f.close();
  if (ok) cuoi++;
  return ok;
}

// false nếu không đọc được hoặc sai CRC
bool docTuFlash(uint32_t viTri, BanGhi& b) {
  File f = LittleFS.open(tenDoan(viTri / BG_MOI_DOAN), "r");
  if (!f) return false;
  bool ok = f.seek((viTri % BG_MOI_DOAN) * sizeof(BanGhi)) && f.read((uint8_t*)&b, sizeof(b)) == sizeof(b);
  f.close();
  return ok && crc8((const uint8_t*)&b, sizeof(b) - 1) == b.crc;
}

// Bản ghi đầu hàng đợi đã xong (ACK / bị từ chối / hỏng). Sang đoạn mới thì xoá đoạn đã gửi cũ hơn
// đoạn vừa gửi xong (đoạn vừa gửi xong được giữ lại để xem xu hướng).
void tienDau() {
  dau++;
  if (dau % BG_MOI_DOAN == 0) {
    if (dau >= 2 * BG_MOI_DOAN) LittleFS.remove(tenDoan(dau / BG_MOI_DOAN - 2));
    luuDau(true);
  } else {
    luuDau(false);
  }
}

// ---------------- Gửi (gọi liên tục trong loop) ----------------
void guiBu() {
  // Có giờ rồi -> chuyển các bản ghi chờ giờ trong RAM sang flash
  if (soChoGio > 0 && coGio()) {
    uint32_t bayGio = time(nullptr), upNay = millis();
    for (int i = 0; i < soChoGio; i++) {
      BanGhi b = {bayGio - (upNay - choGio[i].up) / 1000, choGio[i].t100, choGio[i].h100};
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
  if (!docTuFlash(dau, b)) {             // bản ghi hỏng (sai CRC) -> bỏ qua
    Serial.printf("Ban ghi %u hong, bo qua\n", dau);
    tienDau();
    return;
  }
  bool moiNhat = soTon() == 1;           // bản ghi vừa đo -> hiện message máy chủ lên LCD như trước
  KetQua kq = xuLyMot(b, moiNhat);
  if (kq == GUI_LOI) {
    cho = 10000;                         // lỗi -> giữ bản ghi, nghỉ 10 giây rồi thử lại
  } else {
    tienDau();                           // ACK (hoặc máy chủ chê dữ liệu hỏng) -> mới bỏ khỏi hàng đợi
    cho = 200;                           // gửi bản tiếp theo sau 0.2 giây
    if (kq == GUI_OK && !moiNhat) {
      String viec = laSD() ? "chep sang the SD" : "gui bu";
      thongDiep = soTon() ? "Dang " + viec + "... con " + String(soTon()) + " ban ghi"
                          : "Da " + viec + " xong";
      mauThongDiep = soTon() ? VANG : XANH_LA;
    }
  }
  veGiaTri();
}
