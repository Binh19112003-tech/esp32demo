// Chế độ cứu hộ (bài báo III.B, "Auto-Fallback SoftAP"):
// mất WiFi bệnh viện quá 30 s -> ESP32 tự phát WiFi riêng <maNode>_RESCUE_AP, nhân viên dùng điện thoại
// vào http://192.168.4.1 xem số đo + xu hướng gần đây (đọc từ hàng đợi flash), không cần router/Internet.
// Trong lúc đó vẫn đo + ghi flash bình thường, và cứ 60 s thử nối lại WiFi bệnh viện.
// Có WiFi lại ổn định 60 s -> tắt WiFi cứu hộ, gửi bù như thường.

const unsigned long CUU_HO_SAU   = 30000;   // mất WiFi bao lâu thì bật cứu hộ
const unsigned long THU_LAI_WIFI = 60000;   // đang cứu hộ: bao lâu thử nối lại WiFi bệnh viện 1 lần
const unsigned long ON_DINH_TAT  = 60000;   // có WiFi lại liên tục bao lâu thì tắt cứu hộ

String tenCuuHo() { return maNode + "_RESCUE_AP"; }

void batCuuHo() {
  cheDoCuuHo = true;
  // ESP32 tự dò lại WiFi liên tục sẽ nhảy kênh làm WiFi cứu hộ chập chờn -> tự thử 60 s/lần
  WiFi.setAutoReconnect(false);
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(tenCuuHo().c_str(), matKhauAP.c_str());
  dns.start(53, "*", WiFi.softAPIP());       // điện thoại vào WiFi là tự mở trang xem số đo
  thongDiep = "Mat WiFi: phat " + tenCuuHo() + " -> 192.168.4.1";
  mauThongDiep = VANG;
  Serial.println("CUU HO: bat WiFi " + tenCuuHo() + " / " + matKhauAP + " -> http://192.168.4.1");
  veGiaTri();
}

void tatCuuHo() {
  dns.stop();
  WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  cheDoCuuHo = false;
  thongDiep = "Co WiFi lai - tat WiFi cuu ho";
  mauThongDiep = XANH_LA;
  Serial.println("CUU HO: tat, WiFi benh vien on dinh");
  veGiaTri();
}

// Gọi liên tục trong loop
void kiemTraCuuHo() {
  if (cheDoCauHinh || wifiSsid == "") return;   // đang cấu hình, hoặc không dùng WiFi (chế độ SD thuần)
  // Cờ riêng cho "đang đếm" (không dùng mốc = 0 làm cờ: millis() có thể đúng bằng 0 / mẹo |1 gây tràn số)
  static unsigned long matTu = 0, coLaiTu = 0, lanThu = 0;
  static bool dangMat = false, dangCoLai = false;
  bool coWifi = WiFi.status() == WL_CONNECTED;

  if (!cheDoCuuHo) {
    if (coWifi) { dangMat = false; return; }
    if (!dangMat) { dangMat = true; matTu = millis(); }
    if (millis() - matTu >= CUU_HO_SAU) { batCuuHo(); lanThu = millis(); }
    return;
  }

  if (coWifi) {
    if (!dangCoLai) { dangCoLai = true; coLaiTu = millis(); }
    if (millis() - coLaiTu >= ON_DINH_TAT) { tatCuuHo(); dangCoLai = dangMat = false; }
  } else {
    dangCoLai = false;
    if (millis() - lanThu >= THU_LAI_WIFI) {
      lanThu = millis();
      WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
    }
  }
}
