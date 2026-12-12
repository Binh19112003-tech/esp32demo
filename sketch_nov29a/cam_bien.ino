// Cảm biến nhiệt độ / độ ẩm SHT31 qua I2C (đổi cảm biến thì chỉ sửa docCamBien)
// + Tầng 1a tự chẩn đoán (bài báo III.C): bất biến nhiệt động học tính ngay trên node

// Ngưỡng nhảy độ ẩm tuyệt đối trong 1 chu kỳ 10 s mà nhiệt độ gần như không đổi -> nghi cảm biến lỗi.
// Mở cửa tủ làm cả nhiệt độ lẫn AH cùng đổi nên không bị tính là lỗi.
// ponytail: ngưỡng chọn theo tủ lạnh 2-8 °C (AH ~2-3 g/m³); phòng thường AH cao hơn -> chỉnh nếu báo nhầm.
const float NGUONG_NHAY_AH = 1.5;     // g/m³ trong 10 s
const float NHIET_GAN_NHU_DUNG = 0.5; // °C trong 10 s

// ---------------- Đo ----------------
// CRC-8 của SHT3x: đa thức 0x31, khởi tạo 0xFF (datasheet mục 4.12)
uint8_t crcSht(const uint8_t* d) {
  uint8_t c = 0xFF;
  for (int i = 0; i < 2; i++) {
    c ^= d[i];
    for (int b = 0; b < 8; b++) c = (c & 0x80) ? (c << 1) ^ 0x31 : c << 1;
  }
  return c;
}

// Đo 1 lần, độ lặp cao (lệnh 0x2400, ~15 ms). Lỗi bus hoặc sai CRC -> false.
bool docSht31(float& t, float& h) {
  Wire.beginTransmission(SHT_ADDR);
  Wire.write(0x24); Wire.write(0x00);
  if (Wire.endTransmission() != 0) return false;
  delay(20);
  uint8_t d[6];
  if (Wire.requestFrom((uint8_t)SHT_ADDR, (uint8_t)6) != 6) return false;
  for (int i = 0; i < 6; i++) d[i] = Wire.read();
  if (crcSht(d) != d[2] || crcSht(d + 3) != d[5]) return false;
  t = -45 + 175.0f * ((d[0] << 8) | d[1]) / 65535.0f;
  h = 100.0f * ((d[3] << 8) | d[4]) / 65535.0f;
  return true;
}

bool docCamBien() {
  float t, h;
  if (!docSht31(t, h)) { nhietDo = doAm = diemSuong = doAmTuyetDoi = NAN; return false; }
  nhietDo = t; doAm = h;
  diemSuong = tinhDiemSuong(t, h);
  doAmTuyetDoi = tinhDoAmTuyetDoi(t, h);
  loiCamBien = kiemTraBatThuong(t, h, diemSuong, doAmTuyetDoi);
  return true;
}

// Điểm sương Td (°C), Magnus-Tetens - Eq. 1. Không chặn RH > 100 để còn phát hiện Td > T.
float tinhDiemSuong(float t, float rh) {
  float g = logf(fmaxf(rh, 0.1f) / 100) + 17.625f * t / (243.04f + t);
  return 243.04f * g / (17.625f - g);
}

// Độ ẩm tuyệt đối AH (g/m³) - Eq. 2
float tinhDoAmTuyetDoi(float t, float rh) {
  return 6.112f * expf(17.67f * t / (t + 243.5f)) * fmaxf(rh, 0.f) * 2.1674f / (273.15f + t);
}

// true = số đo vô lý về vật lý (đặt cờ CO_LOI_CAM_BIEN)
bool kiemTraBatThuong(float t, float rh, float td, float ah) {
  static float ahTruoc = NAN, tTruoc = NAN;
  bool loi = td > t || rh > 100 || rh < 0;   // Td > T chỉ xảy ra khi RH > 100 %: cảm biến báo sai
  if (!isnan(ahTruoc) && fabsf(ah - ahTruoc) > NGUONG_NHAY_AH && fabsf(t - tTruoc) < NHIET_GAN_NHU_DUNG)
    loi = true;                              // hơi nước "nhảy" mà nhiệt độ đứng yên: không phải mở cửa
  ahTruoc = ah;
  tTruoc = t;
  return loi;
}
