// Gửi 1 bản ghi lên API (HTTP POST JSON)

// ---------------- Gửi 1 bản ghi lên API ----------------
KetQua guiMot(const BanGhi& b, bool hienMessage) {
  if (WiFi.status() != WL_CONNECTED) return GUI_LOI;

  time_t tg = b.thoiGian;
  struct tm ti;
  localtime_r(&tg, &ti);
  char thoiGian[20];
  strftime(thoiGian, sizeof(thoiGian), "%Y-%m-%d %H:%M:%S", &ti);

  JsonDocument gui;
  gui["maNode"]   = maNode;
  gui["nhietDo"]  = serialized(String(b.t100 / 100.0, 2));
  gui["doAm"]     = serialized(String(b.h100 / 100.0, 2));
  gui["thoiGian"] = thoiGian;
  // Tầng 1a tính trên node (Eq. 1-2) + cờ trạng thái của bản ghi
  float t = b.t100 / 100.0, h = b.h100 / 100.0;
  gui["td"] = serialized(String(tinhDiemSuong(t, h), 2));
  gui["ah"] = serialized(String(tinhDoAmTuyetDoi(t, h), 2));
  gui["co"] = b.co;
  // Heartbeat (bài báo III.C) gắn kèm mọi gói: server biết node còn sống + tình trạng thiết bị
  gui["uptime"]  = millis() / 1000;
  gui["rssi"]    = WiFi.RSSI();
  gui["heap"]    = ESP.getFreeHeap();
  gui["ton"]     = soTon();
  gui["ghiDe"]   = soGhiDe;
  gui["ip"]      = WiFi.localIP().toString();
  gui["camBien"] = TEN_CAM_BIEN;
  String body;
  serializeJson(gui, body);

  HTTPClient http;
  http.setTimeout(5000);
  http.begin(serverUrl);
  http.addHeader("Content-Type", "application/json");
  if (apiKey != "") http.addHeader("X-Api-Key", apiKey);   // server kiểm tra key theo từng node
  const char* layHeader[] = {"Date"};
  http.collectHeaders(layHeader, 1);
  int code = http.POST(body);
  String tl = code > 0 ? http.getString() : "";
  if (code > 0) capNhatGioTuMayChu(http.header("Date"));
  http.end();
  Serial.printf("Gui %s -> HTTP %d: %s\n", body.c_str(), code, tl.c_str());

  if (code <= 0) {
    thongDiep = "Khong ket noi duoc may chu (" + HTTPClient::errorToString(code) + ")";
    mauThongDiep = DO;
    return GUI_LOI;
  }

  JsonDocument nhan;
  bool laJson = !deserializeJson(nhan, tl);
  String msg = laJson ? boDau(String(nhan["message"] | "(khong co message)"))
                      : "HTTP " + String(code) + " - phan hoi khong phai JSON";

  if (code == 201 && laJson && (nhan["success"] | false)) {
    gioGui = String(thoiGian).substring(11);
    if (hienMessage) { thongDiep = msg; mauThongDiep = XANH_LA; }
    return GUI_OK;
  }

  thongDiep = "HTTP " + String(code) + ": " + msg;
  mauThongDiep = DO;
  // 400/422 = máy chủ chê dữ liệu -> gửi lại cũng vô ích, bỏ qua bản ghi này.
  // Các lỗi khác (404, 405, 500, 503...) thường do máy chủ/cấu hình -> giữ lại, gửi lại sau.
  return (code == 400 || code == 422) ? BI_TU_CHOI : GUI_LOI;
}

// Chưa có giờ: hỏi máy chủ API bằng 1 GET bất kỳ, chỉ cần header "Date" (mọi mã HTTP đều có)
void hoiGioMayChu() {
  HTTPClient http;
  http.setTimeout(3000);
  if (!http.begin(serverUrl)) return;
  const char* layHeader[] = {"Date"};
  http.collectHeaders(layHeader, 1);
  if (http.GET() > 0) capNhatGioTuMayChu(http.header("Date"));
  http.end();
}
