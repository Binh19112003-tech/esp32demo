// Giờ: kiểm tra có giờ, đặt giờ, giữ giờ khi khởi động lại, hiển thị giờ

bool coGio() { return time(nullptr) > 1700000000; }   // đã có giờ thật (sau năm 2023)

void datGio(uint32_t unix) {
  struct timeval tv = {(time_t)unix, 0};
  settimeofday(&tv, nullptr);
  Serial.printf("Da dat gio: %u\n", unix);
}

// Khởi động lại nhưng giữ giờ hiện tại (lưu vào RTC RAM, không mất khi reset mềm)
void khoiDongLai() {
  if (coGio()) { gioTruocKhoiDong = time(nullptr); maGioHopLe = MA_GIO; }
  else maGioHopLe = 0;
  delay(1500);
  ESP.restart();
}

String gioThietBi() {
  if (!coGio()) return "chưa có giờ";
  time_t t = time(nullptr);
  struct tm ti;
  localtime_r(&t, &ti);
  char s[24];
  strftime(s, sizeof(s), "%H:%M:%S %d/%m/%Y", &ti);
  return s;
}

// ---------------- Giờ theo máy chủ (header HTTP "Date") ----------------
// Gateway trong LAN luôn gửi kèm giờ của nó -> thiết bị có giờ đúng mà không cần Internet/NTP.
// "Wed, 10 Dec 2026 16:52:05 GMT" -> giây Unix (0 nếu sai định dạng)
uint32_t docGioHttp(const String& s) {
  char thang[4] = {0};
  int ngay, nam, gio, phut, giay;
  if (sscanf(s.c_str(), "%*3s, %d %3s %d %d:%d:%d", &ngay, thang, &nam, &gio, &phut, &giay) != 6) return 0;
  const char* dsThang = "JanFebMarAprMayJunJulAugSepOctNovDec";
  const char* p = strstr(dsThang, thang);
  if (!p || (p - dsThang) % 3 || nam < 2023) return 0;
  int t = (p - dsThang) / 3 + 1;
  // Số ngày từ 1970-01-01 (thuật toán days_from_civil, đã đối chiếu với timegm)
  int y = nam - (t <= 2);
  int era = y / 400, yoe = y - era * 400;
  int doy = (153 * (t > 2 ? t - 3 : t + 9) + 2) / 5 + ngay - 1;
  int doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
  uint32_t soNgay = era * 146097 + doe - 719468;
  return soNgay * 86400UL + gio * 3600UL + phut * 60UL + giay;
}

// Chưa có giờ, hoặc lệch quá 2 s so với máy chủ -> chỉnh theo máy chủ (đồng hồ ESP32 trôi vài giây/ngày)
void capNhatGioTuMayChu(const String& date) {
  uint32_t t = docGioHttp(date);
  if (!t) return;
  long lech = (long)t - (long)time(nullptr);
  if (!coGio() || lech > 2 || lech < -2) {
    Serial.printf("Chinh gio theo may chu (lech %ld s)\n", lech);
    datGio(t);
  }
}
