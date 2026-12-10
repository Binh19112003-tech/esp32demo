// LCD: bỏ dấu tiếng Việt, màn hình chính, màn hình cấu hình (mã QR)

// ---------------- Bỏ dấu tiếng Việt (font LCD chỉ có chữ không dấu) ----------------
const char* BANG_DAU[] = {
  "aàáạảãâầấậẩẫăằắặẳẵ", "AÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ",
  "eèéẹẻẽêềếệểễ",       "EÈÉẸẺẼÊỀẾỆỂỄ",
  "iìíịỉĩ",             "IÌÍỊỈĨ",
  "oòóọỏõôồốộổỗơờớợởỡ", "OÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ",
  "uùúụủũưừứựửữ",       "UÙÚỤỦŨƯỪỨỰỬỮ",
  "yỳýỵỷỹ",             "YỲÝỴỶỸ",
  "dđ",                 "DĐ",
};

String boDau(const String& s) {
  String kq;
  for (int i = 0; i < (int)s.length(); ) {
    uint8_t c = s[i];
    int len = c < 0x80 ? 1 : (c >> 5) == 6 ? 2 : (c >> 4) == 14 ? 3 : 4;
    String kyTu = s.substring(i, i + len);
    i += len;
    if (len == 1) { kq += kyTu; continue; }
    char thay = '?';
    for (const char* nhom : BANG_DAU) {
      if (String(nhom).indexOf(kyTu) > 0) { thay = nhom[0]; break; }
    }
    kq += thay;
  }
  return kq;
}

// ---------------- LCD ----------------
void inGiua(const String& s, int x, int w, int y, uint8_t size, uint16_t mau) {
  tft.setTextSize(size);
  tft.setTextColor(mau);
  int16_t x1, y1; uint16_t tw, th;
  tft.getTextBounds(s, 0, 0, &x1, &y1, &tw, &th);
  tft.setCursor(x + (w - (int)tw) / 2, y);
  tft.print(s);
}

int tieuDeDaVe = -1;                     // trạng thái thanh tiêu đề đang vẽ (-1 = phải vẽ lại)

void veKhung() {
  tft.fillScreen(DEN);
  qrDaVe = "";                           // màn hình vừa xoá -> phải vẽ lại mã QR
  tieuDeDaVe = -1;

  tft.drawRoundRect(6, 36, 150, 120, 12, CAM);
  tft.drawRoundRect(164, 36, 150, 120, 12, XANH_NGOC);
  inGiua("NHIET DO", 6, 150, 46, 2, CAM);
  inGiua("DO AM", 164, 150, 46, 2, XANH_NGOC);
  inGiua("do C", 6, 150, 132, 2, XAM);
  inGiua("%", 164, 150, 132, 2, XAM);
}

// ---------------- Màn hình cấu hình (có mã QR) ----------------
// Vùng vuông để vẽ mã QR tiếp theo (hàm vẽ tự căn giữa trong vùng này)
int qrVungX, qrVungY, qrVungCanh;

void veQR(esp_qrcode_handle_t qr) {
  int n = esp_qrcode_get_size(qr);
  int o = qrVungCanh / (n + 4);                  // kích thước 1 ô; chừa 2 ô viền trắng mỗi bên
  int canh = (n + 4) * o;
  int x0 = qrVungX + (qrVungCanh - canh) / 2;
  int y0 = qrVungY + (qrVungCanh - canh) / 2;
  tft.fillRect(x0, y0, canh, canh, TRANG);
  for (int y = 0; y < n; y++)
    for (int x = 0; x < n; x++)
      if (esp_qrcode_get_module(qr, x, y))
        tft.fillRect(x0 + (x + 2) * o, y0 + (y + 2) * o, o, o, DEN);
}

void veMaQR(const String& noiDung, int x, int y, int canh) {
  qrVungX = x; qrVungY = y; qrVungCanh = canh;
  esp_qrcode_config_t cfg = ESP_QRCODE_CONFIG_DEFAULT();
  cfg.display_func = veQR;
  esp_qrcode_generate(&cfg, noiDung.c_str());
}

// Màn hình cấu hình: 2 mã QR
//   (1) Kết nối WiFi cấu hình   (2) Mở trang http://192.168.4.1 (khi trang không tự bật)
void veManHinhCauHinh() {
  tft.fillScreen(DEN);
  tft.fillRect(0, 0, 320, 34, CAM);
  inGiua(cheDoLuu == "" ? "CHUA CAU HINH" : "CHE DO CAU HINH", 0, 320, 10, 2, DEN);
  tft.drawFastVLine(160, 40, 196, XAM);
  tft.setTextWrap(false);

  // Cột trái: (1) WiFi
  inGiua("1 Vao WiFi", 0, 160, 42, 2, XANH_NGOC);
  veMaQR("WIFI:T:WPA;S:" + tenAP() + ";P:" + matKhauAP + ";;", 15, 62, 130);
  inGiua(tenAP(), 0, 160, 198, tenAP().length() <= 13 ? 2 : 1, TRANG);
  inGiua("MK: " + matKhauAP, 0, 160, 220, matKhauAP.length() <= 9 ? 2 : 1, TRANG);

  // Cột phải: (2) Mở trang cấu hình
  inGiua("2 Mo trang", 160, 160, 42, 2, VANG);
  veMaQR("http://192.168.4.1/", 190, 77, 100);
  inGiua("192.168.4.1", 160, 160, 198, 2, TRANG);
  inGiua("neu trang khong tu mo", 160, 160, 222, 1, XAM);
}

// Thanh tiêu đề = đèn báo trạng thái (Eq. 5): xanh bình thường, vàng đang trong ân hạn τ_g, đỏ báo động
void veTieuDe() {
  int tt = baoDong ? 2 : canhBaoMem ? 1 : 0;
  if (tt == tieuDeDaVe && tt != 1) return;   // vàng có đếm giây nên vẽ lại mỗi lần
  tieuDeDaVe = tt;
  tft.fillRect(0, 0, 320, 30, tt == 2 ? DO : tt == 1 ? VANG : XANH_DUONG);
  String s = tt == 2 ? "BAO DONG " + moTaVuot()
           : tt == 1 ? (cuaMoSuyRa ? "CUA MO? " : "VUOT ") + String(giayVuot) + "/" + String((int)(tauGPhut * 60)) + "s"
           : "NHIET AM KE - " + maNode;
  inGiua(s, 0, 320, 8, 2, tt == 1 ? DEN : TRANG);
}

void veGiaTri() {
  if (cheDoCauHinh) return;   // đang hiện màn hình cấu hình, không vẽ đè (vẫn đo + lưu ngầm)
  veTieuDe();
  tft.fillRect(12, 70, 138, 56, DEN);
  tft.fillRect(170, 70, 138, 56, DEN);
  inGiua(isnan(nhietDo) ? "--" : String(nhietDo, 1), 6, 150, 82, 4, TRANG);
  inGiua(isnan(doAm)    ? "--" : String(doAm, 0),    164, 150, 82, 4, TRANG);
  // Td / AH tính trên node (Tầng 1a), đỏ khi nghi cảm biến lỗi
  tft.fillRect(12, 116, 138, 10, DEN);
  tft.fillRect(170, 116, 138, 10, DEN);
  if (!isnan(diemSuong)) {
    inGiua("Td " + String(diemSuong, 1) + " C", 6, 150, 117, 1, loiCamBien ? DO : XAM);
    inGiua("AH " + String(doAmTuyetDoi, 1) + " g/m3", 164, 150, 117, 1, loiCamBien ? DO : XAM);
  }

  tft.fillRect(0, 160, 320, 16, DEN);    // dòng trạng thái
  tft.fillRect(0, 176, 256, 64, DEN);    // vùng message (chừa góc phải cho mã QR)
  tft.setTextWrap(false);

  // Dòng 1: (thẻ SD) + WiFi + giờ gửi/ghi gần nhất + số bản ghi tồn đọng
  tft.setTextSize(1);
  tft.setCursor(4, 164);
  if (laSD()) {
    tft.setTextColor(coSD ? XANH_LA : DO);
    tft.print(coSD ? "SD: OK  " : "SD: LOI  ");
  }
  bool wifiOK = WiFi.status() == WL_CONNECTED;
  tft.setTextColor(wifiOK ? XANH_LA : cheDoCuuHo ? VANG : laSD() ? XAM : DO);
  tft.print(wifiOK ? "WiFi: " + WiFi.localIP().toString()
            : cheDoCuuHo ? "CUU HO: " + tenCuuHo()
            : String(wifiSsid == "" ? "WiFi: tat" : "WiFi: mat ket noi"));
  if (gioGui.length()) { tft.setTextColor(XAM); tft.print((laSD() ? "  Luu: " : "  Gui: ") + gioGui); }
  uint32_t ton = soTon() + soChoGio;
  tft.setTextColor(!coFlash ? DO : ton ? VANG : XAM);
  tft.print(coFlash ? "  Ton: " + String(ton) : String("  LOI FLASH"));

  // Dòng 2-4: message, tối đa 3 dòng x 21 ký tự (không đè lên mã QR)
  tft.setTextSize(2);
  tft.setTextColor(mauThongDiep);
  for (int i = 0; i < 3; i++) {
    String dong = thongDiep.substring(i * 21, i * 21 + 21);
    if (dong == "") break;
    tft.setCursor(2, 180 + i * 20);
    tft.print(dong);
  }

  veQRTrangWeb(wifiOK);
}

// Mã QR nhỏ góc phải dưới: có WiFi -> mở trang xem dữ liệu http://<IP>/;
// đang cứu hộ -> vào WiFi cứu hộ (điện thoại vào là tự mở trang). Chỉ vẽ lại khi nội dung đổi.
void veQRTrangWeb(bool wifiOK) {
  String url = wifiOK ? "http://" + WiFi.localIP().toString() + "/"
             : cheDoCuuHo ? "WIFI:T:WPA;S:" + tenCuuHo() + ";P:" + matKhauAP + ";;" : "";
  if (url == qrDaVe) return;
  tft.fillRect(256, 176, 64, 64, DEN);
  if (url != "") veMaQR(url, 259, 179, 60);
  qrDaVe = url;
}
