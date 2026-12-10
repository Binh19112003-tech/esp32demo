// Cấu hình: đọc NVS, trang web cấu hình, lưu cấu hình, nút BOOT

// ---------------- Cấu hình (lưu trong NVS) ----------------
void docCauHinh() {
  Preferences p;
  p.begin("cauhinh", true);
  wifiSsid  = p.getString("ssid", MAC_DINH_SSID);
  wifiPass  = p.getString("pass", MAC_DINH_PASS);
  serverUrl = p.getString("url",  MAC_DINH_URL);
  maNode    = p.getString("node", MAC_DINH_NODE);
  cheDoLuu  = p.getString("luu",  "");
  mayChuNtp = p.getString("ntp",  "");
  apiKey    = p.getString("key",  "");
  matKhauAP = p.getString("appass", AP_PASS);
  nguongTMin = p.getFloat("tmin", 2);     // mặc định tủ lạnh dược phẩm 2-8 °C
  nguongTMax = p.getFloat("tmax", 8);
  nguongHMin = p.getFloat("hmin", 25);
  nguongHMax = p.getFloat("hmax", 60);
  tauGPhut   = p.getFloat("taug", 5);     // bài báo: 3-5 phút
  p.end();
  if (cheDoLuu == "" && wifiSsid != "") cheDoLuu = "api";   // bản cũ (trước khi có mục này) = API
  Serial.printf("Cau hinh: Luu=%s  WiFi=%s  URL=%s  Node=%s\n",
                cheDoLuu.c_str(), wifiSsid.c_str(), serverUrl.c_str(), maNode.c_str());
}

// Chống lỗi HTML khi giá trị có dấu " < > &
String maHoaHtml(const String& s) {
  String r;
  for (char c : s) {
    if (c == '"') r += "&quot;"; else if (c == '<') r += "&lt;";
    else if (c == '>') r += "&gt;"; else if (c == '&') r += "&amp;"; else r += c;
  }
  return r;
}

void trangCauHinh() {
  int n = WiFi.scanNetworks();            // quét WiFi xung quanh (~2 giây)
  String dsWifi;
  for (int i = 0; i < n; i++)
    dsWifi += "<option value=\"" + maHoaHtml(WiFi.SSID(i)) + "\">" + String(WiFi.RSSI(i)) + " dBm</option>";
  WiFi.scanDelete();

  bool ketNoi = WiFi.status() == WL_CONNECTED;
  String h = F("<!DOCTYPE html><html><head><meta charset='utf-8'>"
    "<meta name='viewport' content='width=device-width,initial-scale=1'><title>Cau hinh</title><style>"
    "body{font-family:Arial;background:#f2f4f7;margin:0;padding:16px}"
    ".box{max-width:420px;margin:auto;background:#fff;border-radius:12px;padding:18px;box-shadow:0 2px 8px #0002}"
    "h2{margin:0 0 4px;color:#1f3a5f}.st{font-size:13px;color:#555;margin-bottom:12px}"
    "label{display:block;font-weight:bold;margin:12px 0 4px;font-size:14px}"
    "input{width:100%;box-sizing:border-box;padding:9px;font-size:15px;border:1px solid #bbb;border-radius:6px}"
    ".g{font-size:12px;color:#777;margin-top:3px}"
    "button{width:100%;padding:12px;margin-top:16px;font-size:16px;border:0;border-radius:6px;color:#fff;cursor:pointer}"
    ".luu{background:#2a7}.thoat{background:#888}"
    ".chon{display:flex;gap:8px}.chon label{flex:1;font-weight:normal;margin:0;border:1px solid #bbb;border-radius:6px;padding:10px;cursor:pointer}"
    ".chon input{width:auto;margin-right:6px}.gio{background:#eef5ff;border-radius:6px;padding:8px;font-size:13px;margin-top:12px}"
    "</style></head><body><div class='box'>");
  h += "<h2>Cấu hình " + maHoaHtml(maNode) + "</h2>";
  h += "<div class='st'>WiFi: " + String(ketNoi ? "đã kết nối " + maHoaHtml(WiFi.SSID()) + " (" + WiFi.localIP().toString() + ")" : "chưa kết nối");
  h += " · Thẻ SD: " + String(coSD ? "có" : "không có") + " · Bản ghi tồn: " + String(soTon() + soChoGio) + "</div>";
  h += "<form method='POST' action='/luu' onsubmit='gio.value=Math.floor(Date.now()/1000)'>";

  // Phương thức lưu dữ liệu
  bool sd = laSD();
  h += "<label>Phương thức lưu dữ liệu</label><div class='chon'>";
  h += "<label><input type='radio' name='luu' value='api' onchange='doi()'" + String(sd ? "" : " checked") + ">Gửi lên API</label>";
  h += "<label><input type='radio' name='luu' value='sd' onchange='doi()'" + String(sd ? " checked" : "") + ">Lưu vào thẻ SD</label></div>";
  h += "<div class='g' id='gSD'>Dữ liệu ghi vào thẻ nhớ, mỗi ngày 1 file CSV (mở bằng Excel).</div>";

  h += "<label>Tên WiFi (SSID) <span id='tuyChon' style='font-weight:normal;color:#777'>- tùy chọn</span></label>";
  h += "<div class='g' id='gWifi'>Kết nối WiFi để xem dữ liệu từ xa qua trình duyệt và tự chỉnh giờ qua Internet. Bỏ trống nếu không cần.</div><input name='ssid' list='ds' value=\"" + maHoaHtml(wifiSsid) + "\">";
  h += "<datalist id='ds'>" + dsWifi + "</datalist><div class='g'>Bấm vào ô để chọn WiFi tìm thấy xung quanh</div>";
  h += "<label>Mật khẩu WiFi</label><input name='pass' type='password' id='mk' placeholder='Để trống = giữ mật khẩu cũ'>";
  h += "<div class='g'><input type='checkbox' style='width:auto' onclick=\"mk.type=this.checked?'text':'password'\"> Hiện mật khẩu</div>";
  h += "<div id='kApi'><label>Địa chỉ API</label><input name='url' value=\"" + maHoaHtml(serverUrl) + "\">";
  h += "<div class='g'>Ví dụ: http://192.168.1.212:1100/aiot/do-moi-truong</div></div>";
  h += "<label>Mã node</label><input name='node' required maxlength='20' value=\"" + maHoaHtml(maNode) + "\">";
  h += "<label>Ngưỡng nhiệt độ (°C)</label><div class='chon'><input name='tmin' type='number' step='0.1' required value='" + String(nguongTMin, 1) + "'><input name='tmax' type='number' step='0.1' required value='" + String(nguongTMax, 1) + "'></div>";
  h += "<label>Ngưỡng độ ẩm (%)</label><div class='chon'><input name='hmin' type='number' step='1' required value='" + String(nguongHMin, 0) + "'><input name='hmax' type='number' step='1' required value='" + String(nguongHMax, 0) + "'></div>";
  h += "<label>Thời gian ân hạn khi mở cửa (phút)</label><input name='taug' type='number' step='0.5' min='0.5' max='30' required value='" + String(tauGPhut, 1) + "'>";
  h += "<div class='g'>Vượt ngưỡng do mở cửa thì chỉ cảnh báo vàng trong thời gian này; nếu cửa đã đóng mà không lạnh lại thì báo động ngay. Bài báo đề xuất 3-5 phút.</div>";
  h += "<label>Máy chủ NTP <span style='font-weight:normal;color:#777'>- tùy chọn</span></label>";
  h += "<input name='ntp' maxlength='63' placeholder='Để trống' value=\"" + maHoaHtml(mayChuNtp) + "\">";
  h += "<div class='g'>Để trống: chế độ API tự lấy giờ theo máy chủ (không cần Internet). Chỉ nhập khi mạng có máy chủ NTP, ví dụ IP gateway hoặc pool.ntp.org.</div>";
  h += "<div id='kKey'><label>API key</label><input name='key' type='password' maxlength='64' placeholder='" + String(apiKey == "" ? "Chưa đặt" : "Để trống = giữ key cũ") + "'>";
  h += "<div class='g'>Phải trùng apiKey của node này trong server/nodes.json. Gõ một dấu - để xoá key.</div></div>";
  h += "<label>Mật khẩu WiFi cấu hình / cứu hộ</label><input name='appass' type='password' maxlength='63' placeholder='Để trống = giữ mật khẩu cũ'>";
  h += "<div class='g'>Tối thiểu 8 ký tự. Dùng cho WiFi " + maHoaHtml(tenAP()) + " và " + maHoaHtml(tenCuuHo()) + String(matKhauAP == AP_PASS ? " - <b style='color:#c00'>đang là mật khẩu mặc định, nên đổi</b>" : "") + ".</div>";

  // Giờ: lấy theo điện thoại/máy tính đang mở trang
  h += "<div class='gio'>Giờ thiết bị: <b>" + gioThietBi() + "</b><br>Giờ trên máy bạn: <b id='gm'></b><br>";
  h += "Khi bấm Lưu, giờ thiết bị sẽ được đặt theo giờ trên máy bạn.</div>";
  h += "<input type='hidden' name='gio' id='gio'>";

  h += "<button class='luu' type='submit'>LƯU & KHỞI ĐỘNG LẠI</button></form>";
  h += "<button class='thoat' onclick=\"location.href='/thoat?gio='+Math.floor(Date.now()/1000)\">THOÁT (không lưu)</button>";
  h += F("<script>"
    "function doi(){var sd=document.querySelector('input[name=luu]:checked').value=='sd';"
    "kApi.style.display=sd?'none':'';kKey.style.display=sd?'none':'';gSD.style.display=sd?'':'none';"
    "tuyChon.style.display=sd?'':'none';gWifi.style.display=sd?'':'none';}"
    "function dongHo(){gm.textContent=new Date().toLocaleString('vi-VN');}"
    "doi();dongHo();setInterval(dongHo,1000);"
    "</script></div></body></html>");
  web.send(200, "text/html", h);
}

void trangThongBao(const String& noiDung) {
  web.send(200, "text/html",
    "<!DOCTYPE html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
    "<body style='font-family:Arial;text-align:center;padding:40px'><h3>" + noiDung + "</h3></body></html>");
}

// Giờ gửi từ trình duyệt (giây Unix) -> đặt giờ cho thiết bị
void datGioTuTrinhDuyet() {
  uint32_t gio = web.arg("gio").toInt();
  if (gio > 1700000000) datGio(gio);
}

void luuCauHinh() {
  String luu = web.arg("luu"), ssid = web.arg("ssid"), pass = web.arg("pass");
  String url = web.arg("url"), node = web.arg("node"), ntp = web.arg("ntp");
  String key = web.arg("key"), appass = web.arg("appass");
  float tmin = web.arg("tmin").toFloat(), tmax = web.arg("tmax").toFloat();
  float hmin = web.arg("hmin").toFloat(), hmax = web.arg("hmax").toFloat(), taug = web.arg("taug").toFloat();
  ssid.trim(); url.trim(); node.trim(); ntp.trim(); key.trim();
  String loi = "";
  if (luu != "api" && luu != "sd") loi = "Chưa chọn phương thức lưu dữ liệu";
  else if (node == "") loi = "Thiếu mã node";
  else if (luu == "api" && ssid == "") loi = "Gửi lên API thì phải có WiFi";
  else if (luu == "api" && !url.startsWith("http")) loi = "Địa chỉ API phải bắt đầu bằng http://";
  else if (appass != "" && appass.length() < 8) loi = "Mật khẩu WiFi cấu hình / cứu hộ phải từ 8 ký tự";
  else if (!(tmin < tmax) || !(hmin < hmax)) loi = "Ngưỡng: giá trị 'từ' phải nhỏ hơn 'đến'";
  else if (hmin < 0 || hmax > 100) loi = "Ngưỡng độ ẩm phải trong 0-100%";
  else if (taug < 0.5 || taug > 30) loi = "Thời gian ân hạn phải từ 0.5 đến 30 phút";
  if (loi != "") {
    trangThongBao(loi + "<br><br><a href='/'>Quay lại</a>");
    return;
  }

  datGioTuTrinhDuyet();
  Preferences p;
  p.begin("cauhinh", false);
  p.putString("luu", luu);
  p.putString("ssid", ssid);
  if (pass != "") p.putString("pass", pass);   // để trống = giữ mật khẩu cũ
  if (url != "") p.putString("url", url);
  p.putString("node", node);
  p.putString("ntp", ntp);
  if (key == "-") p.putString("key", "");      // "-" = xoá key
  else if (key != "") p.putString("key", key);  // để trống = giữ key cũ
  if (appass != "") p.putString("appass", appass);
  p.putFloat("tmin", tmin); p.putFloat("tmax", tmax);
  p.putFloat("hmin", hmin); p.putFloat("hmax", hmax);
  p.putFloat("taug", taug);
  p.end();
  Serial.println("Da luu cau hinh moi, khoi dong lai");
  trangThongBao("Đã lưu! Giờ thiết bị: " + gioThietBi() + "<br>Thiết bị đang khởi động lại...");
  khoiDongLai();
}

void vaoCheDoCauHinh() {
  if (cheDoCauHinh) return;
  if (cheDoCuuHo) { dns.stop(); cheDoCuuHo = false; }   // đang cứu hộ -> chuyển hẳn sang WiFi cấu hình
  cheDoCauHinh = true;
  WiFi.mode(WIFI_AP_STA);                       // vẫn giữ kết nối WiFi nhà (nếu có) để tiếp tục gửi
  WiFi.softAP(tenAP().c_str(), matKhauAP.c_str());
  dns.start(53, "*", WiFi.softAPIP());          // mọi tên miền -> 192.168.4.1 (điện thoại tự mở trang)
  // Web server đã chạy sẵn (batWeb); trang "/" tự đổi sang trang cấu hình khi cheDoCauHinh = true
  Serial.println("Che do cau hinh: WiFi " + tenAP() + " / " + matKhauAP + " -> http://192.168.4.1");
  veManHinhCauHinh();
}

// Giữ nút BOOT 3 giây -> vào chế độ cấu hình
void kiemTraNutBoot() {
  static unsigned long nhanTu = 0;
  if (digitalRead(NUT_BOOT) == LOW) {
    if (nhanTu == 0) nhanTu = millis();
    else if (millis() - nhanTu >= 3000) vaoCheDoCauHinh();
  } else {
    nhanTu = 0;
  }
}
