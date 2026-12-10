// Web server (cổng 80) - luôn chạy:
//   - Qua WiFi bệnh viện: http://<IP trên LCD>  -> trang xem dữ liệu
//   - Qua WiFi cấu hình : http://192.168.4.1    -> trang cấu hình (chỉ khi giữ BOOT 3 giây)
//
// Đường dẫn:
//   GET  /                       trang xem dữ liệu (hoặc trang cấu hình khi đang cấu hình)
//   GET  /api/hien-tai           số đo hiện tại + trạng thái thiết bị
//   GET  /api/ngay?d=2026-12-09  dữ liệu 1 ngày, gộp mỗi 2 phút
//   GET  /api/nhieu-ngay?so=7    dữ liệu N ngày gần nhất (1-31), gộp mỗi giờ
//   GET  /api/ds-ngay            danh sách ngày có dữ liệu trên thẻ
//   GET  /api/gan-day?so=360     bản ghi gần nhất còn trên flash (chế độ API / cứu hộ, không cần thẻ SD)
//   GET  /tai?d=2026-12-09       tải file CSV của 1 ngày
//   POST /api/dat-gio  gio=...   đặt giờ theo trình duyệt (chỉ khi thiết bị chưa có giờ)
//   POST /luu, GET /thoat        lưu / thoát cấu hình (chỉ khi đang ở chế độ cấu hình)

void guiJson(int ma, const String& s) {
  web.sendHeader("Cache-Control", "no-store");
  web.send(ma, "application/json", s);
}

// Lịch sử chỉ có khi lưu thẻ SD, thẻ đang đọc được và thiết bị đã có giờ
bool kiemTraCoLichSu() {
  if (!laSD() || !coSD) {
    guiJson(503, "{\"loi\":\"Khong co du lieu the SD\"}");
    return false;
  }
  return true;
}

void apiHienTai() {
  JsonDocument d;
  d["node"]   = maNode;
  d["cheDo"]  = cheDoLuu;
  if (!isnan(nhietDo)) d["t"] = serialized(String(nhietDo, 1)); else d["t"] = nullptr;
  if (!isnan(doAm))    d["h"] = serialized(String(doAm, 1));    else d["h"] = nullptr;
  d["gio"]    = coGio() ? (uint32_t)time(nullptr) : 0;
  d["homNay"] = coGio() ? ngayCua(time(nullptr)) : "";
  d["coSD"]   = laSD() && coSD;
  if (laSD() && coSD) {
    d["sdTong"] = (double)SD.totalBytes();
    d["sdDung"] = (double)SD.usedBytes();
  }
  d["ton"]    = soTon() + soChoGio;
  d["ghiDe"]  = soGhiDe;                 // bản ghi chưa gửi đã mất vì flash đầy
  if (!isnan(diemSuong)) {
    d["td"] = serialized(String(diemSuong, 1));
    d["ah"] = serialized(String(doAmTuyetDoi, 2));
  }
  d["loiCamBien"] = loiCamBien;
  d["cuuHo"]  = cheDoCuuHo;
  d["baoDong"] = baoDong;                // Eq. 5
  d["canhBao"] = canhBaoMem;             // ngoài ngưỡng, còn trong ân hạn τ_g
  d["cuaMo"]   = cuaMoSuyRa;
  d["giayVuot"] = giayVuot;
  d["tauG"]    = tauGPhut;
  if (baoDong || canhBaoMem) d["vuot"] = moTaVuot();
  d["luc"]    = gioGui;
  d["thongDiep"] = thongDiep;
  String s;
  serializeJson(d, s);
  guiJson(200, s);
}

void apiNgay() {
  if (!kiemTraCoLichSu()) return;
  String ngay = web.arg("d");
  if (!laNgayHopLe(ngay)) { guiJson(400, "{\"loi\":\"Sai dinh dang ngay\"}"); return; }
  std::vector<Nhom> ds;
  quetNgay(ngay, 120, ds);                     // gộp mỗi 2 phút -> tối đa 720 điểm
  guiJson(200, nhomSangJson(ds, 120));
}

void apiNhieuNgay() {
  if (!kiemTraCoLichSu()) return;
  if (!coGio()) { guiJson(503, "{\"loi\":\"Thiet bi chua co gio\"}"); return; }
  int so = constrain(web.arg("so").toInt(), 1, 31);
  uint32_t homNay = dauNgay(ngayCua(time(nullptr)));
  std::vector<Nhom> ds;
  for (int i = so - 1; i >= 0; i--) {
    tongHopGio(ngayCua(homNay - i * 86400UL + 3600), ds);   // +1 giờ cho chắc nằm trong ngày
    yield();
  }
  guiJson(200, nhomSangJson(ds, 3600));
}

void taiCsv() {
  if (!kiemTraCoLichSu()) return;
  String ngay = web.arg("d");
  if (!laNgayHopLe(ngay)) { web.send(400, "text/plain", "Sai dinh dang ngay"); return; }
  File f = SD.open("/data/" + ngay + ".csv");
  if (!f) { web.send(404, "text/plain", "Khong co du lieu ngay " + ngay); return; }
  web.sendHeader("Content-Disposition", "attachment; filename=\"" + maNode + "_" + ngay + ".csv\"");
  web.streamFile(f, "text/csv");
  f.close();
}

// Bản ghi gần nhất còn trên flash, cùng dạng JSON với /api/ngay để trang dùng chung biểu đồ.
// Đọc thẳng hàng đợi nên vẫn xem được khi mất mạng (chế độ cứu hộ).
// ponytail: mở file cho từng bản ghi (~360 lần), đủ nhanh cho 1 trang; cần nhanh hơn thì đọc tuần tự theo đoạn.
void apiGanDay() {
  uint32_t so = web.hasArg("so") ? constrain(web.arg("so").toInt(), 1, 2048) : 360;
  uint32_t tu = cuoi > so ? cuoi - so : 0;
  String s;
  s.reserve(so * 48 + 32);
  s = "{\"buoc\":10,\"d\":[";
  char m[96];
  bool dauTien = true;
  BanGhi b;
  for (uint32_t i = tu; i < cuoi; i++) {
    if (!docTuFlash(i, b)) continue;              // đoạn cũ đã xoá / bản ghi hỏng
    float t = b.t100 / 100.0, h = b.h100 / 100.0;
    snprintf(m, sizeof(m), "%s[%u,%.2f,%.2f,%.2f,%.2f,%.2f,%.2f]", dauTien ? "" : ",", b.thoiGian, t, t, t, h, h, h);
    s += m;
    dauTien = false;
    if (i % 64 == 0) yield();
  }
  guiJson(200, s + "]}");
}

void batWeb() {
  web.on("/", HTTP_GET, []() {
    if (cheDoCauHinh) trangCauHinh();
    else web.send_P(200, "text/html", TRANG_DU_LIEU);
  });

  web.on("/api/hien-tai", HTTP_GET, apiHienTai);
  web.on("/api/ngay", HTTP_GET, apiNgay);
  web.on("/api/nhieu-ngay", HTTP_GET, apiNhieuNgay);
  web.on("/api/ds-ngay", HTTP_GET, []() {
    if (kiemTraCoLichSu()) guiJson(200, dsNgayJson());
  });
  web.on("/tai", HTTP_GET, taiCsv);
  web.on("/api/gan-day", HTTP_GET, apiGanDay);
  web.on("/api/dat-gio", HTTP_POST, []() {
    if (!coGio()) datGioTuTrinhDuyet();          // đã có giờ thì không cho đổi từ trang xem
    guiJson(200, String("{\"coGio\":") + (coGio() ? "true" : "false") + "}");
  });

  // Chỉ cho đổi cấu hình khi đang ở chế độ cấu hình (đứng cạnh thiết bị, giữ BOOT 3 giây)
  web.on("/luu", HTTP_POST, []() {
    if (!cheDoCauHinh) { web.send(403, "text/plain", "Giu nut BOOT 3 giay de vao che do cau hinh"); return; }
    luuCauHinh();
  });
  web.on("/thoat", HTTP_GET, []() {
    if (!cheDoCauHinh) { web.send(403, "text/plain", "Khong o che do cau hinh"); return; }
    if (!coGio()) datGioTuTrinhDuyet();          // thoát không lưu nhưng vẫn lấy giờ nếu đang thiếu
    trangThongBao("Đã thoát, thiết bị đang khởi động lại...");
    khoiDongLai();
  });

  web.onNotFound([]() {
    if (cheDoCauHinh || cheDoCuuHo) {            // điện thoại dò mạng -> tự mở trang cấu hình / xem số đo
      web.sendHeader("Location", "http://192.168.4.1/");
      web.send(302);
    } else {
      web.send(404, "text/plain", "Khong tim thay");
    }
  });
  web.begin();
}
