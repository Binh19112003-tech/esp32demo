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
