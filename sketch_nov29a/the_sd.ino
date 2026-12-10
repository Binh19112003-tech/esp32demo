// Thẻ microSD: khởi động thẻ, ghi bản ghi vào /data/YYYY-MM-DD.csv,
// đọc dữ liệu cho trang xem dữ liệu.
//
// Cấu trúc trên thẻ:
//   /data/2026-12-09.csv       dữ liệu gốc, mỗi lần đo 1 dòng (mở bằng Excel)
//   /data/tom/2026-12-09.csv   tổng hợp theo giờ của ngày đã qua (để xem 7/30 ngày cho nhanh),
//                              tự tạo khi có người xem, tự xoá khi ngày đó có dữ liệu ghi bù

// ---------------- Thẻ SD ----------------
void khoiDongSD() {
  spiSD.begin(SD_SCK, SD_MISO, SD_MOSI, SD_CS);
  coSD = SD.begin(SD_CS, spiSD, 20000000);
  if (coSD) {
    if (!SD.exists("/data")) SD.mkdir("/data");
    if (!SD.exists("/data/tom")) SD.mkdir("/data/tom");
    Serial.printf("The SD: %.2f GB, da dung %.1f MB\n", SD.totalBytes() / 1e9, SD.usedBytes() / 1e6);
  } else {
    Serial.println("Khong mo duoc the SD");
  }
}

// Ghi 1 bản ghi vào file CSV của ngày đo: /data/2026-12-09.csv
KetQua ghiSD(const BanGhi& b, bool hienMessage) {
  if (!coSD) return GUI_LOI;
  time_t tg = b.thoiGian;
  struct tm ti;
  localtime_r(&tg, &ti);
  char tenFile[24], thoiGian[20];
  strftime(tenFile, sizeof(tenFile), "/data/%Y-%m-%d.csv", &ti);
  strftime(thoiGian, sizeof(thoiGian), "%Y-%m-%d %H:%M:%S", &ti);

  bool fileMoi = !SD.exists(tenFile);
  File f = SD.open(tenFile, FILE_APPEND);
  if (!f) {
    coSD = false;                        // thẻ lỗi / bị rút -> loop sẽ thử mở lại
    thongDiep = "LOI the SD - tam luu vao flash"; mauThongDiep = DO;
    return GUI_LOI;
  }
  if (fileMoi) f.print("thoiGian,nhietDo,doAm\r\n");
  f.printf("%s,%.2f,%.2f\r\n", thoiGian, b.t100 / 100.0, b.h100 / 100.0);
  f.close();

  // Ghi bù vào ngày cũ -> file tổng hợp của ngày đó không còn đúng, xoá để tạo lại khi xem
  String ngay = String(tenFile + 6).substring(0, 10);
  if (ngay != ngayCua(time(nullptr))) SD.remove("/data/tom/" + ngay + ".csv");

  gioGui = String(thoiGian).substring(11);
  if (hienMessage) { thongDiep = "Da ghi the SD: " + String(tenFile + 6); mauThongDiep = XANH_LA; }
  return GUI_OK;
}

// ---------------- Đọc dữ liệu cho trang xem dữ liệu ----------------
// Ngày (giờ VN) của 1 thời điểm Unix: "2026-12-09"
String ngayCua(uint32_t unix) {
  time_t t = unix;
  struct tm ti;
  localtime_r(&t, &ti);
  char s[11];
  strftime(s, sizeof(s), "%Y-%m-%d", &ti);
  return s;
}

// "2026-12-09" -> thời điểm Unix lúc 00:00:00 giờ VN
uint32_t dauNgay(const String& ngay) {
  struct tm ti = {};
  ti.tm_year = ngay.substring(0, 4).toInt() - 1900;
  ti.tm_mon  = ngay.substring(5, 7).toInt() - 1;
  ti.tm_mday = ngay.substring(8, 10).toInt();
  return mktime(&ti);
}

// Kiểm tra đúng dạng YYYY-MM-DD (chặn đường dẫn lạ như "../")
bool laNgayHopLe(const String& s) {
  if (s.length() != 10) return false;
  for (int i = 0; i < 10; i++) {
    if (i == 4 || i == 7) { if (s[i] != '-') return false; }
    else if (!isDigit(s[i])) return false;
  }
  return true;
}

// Đọc file CSV gốc của 1 ngày, gộp thành từng nhóm 'buoc' giây (trung bình/min/max)
void quetNgay(const String& ngay, uint32_t buoc, std::vector<Nhom>& kq) {
  File f = SD.open("/data/" + ngay + ".csv");
  if (!f) return;
  uint32_t goc = dauNgay(ngay);
  int soNhom = 86400 / buoc;
  std::vector<Nhom> o(soNhom);
  for (int i = 0; i < soNhom; i++) o[i] = {goc + i * buoc, 0, 1e9, -1e9, 0, 1e9, -1e9, 0};

  // Dòng dạng: 2026-12-09 08:15:30,28.5,65.0
  auto xuLyDong = [&](char* d, int len) {
    if (len < 23 || !isDigit(d[0]) || d[19] != ',') return;   // bỏ dòng tiêu đề / dòng hỏng
    uint32_t giay = atoi(d + 11) * 3600 + atoi(d + 14) * 60 + atoi(d + 17);
    char* phay2 = strchr(d + 20, ',');
    if (!phay2 || giay >= 86400) return;
    float t = atof(d + 20), h = atof(phay2 + 1);
    Nhom& g = o[giay / buoc];
    g.tTong += t; g.tMin = min(g.tMin, t); g.tMax = max(g.tMax, t);
    g.hTong += h; g.hMin = min(g.hMin, h); g.hMax = max(g.hMax, h);
    g.n++;
  };

  uint8_t buf[512];
  char dong[64];
  int len = 0, n;
  while ((n = f.read(buf, sizeof(buf))) > 0) {
    for (int i = 0; i < n; i++) {
      char c = buf[i];
      if (c == '\n' || c == '\r') { if (len) { dong[len] = 0; xuLyDong(dong, len); len = 0; } }
      else if (len < 63) dong[len++] = c;
    }
    yield();
  }
  if (len) { dong[len] = 0; xuLyDong(dong, len); }
  f.close();

  for (auto& g : o) if (g.n) kq.push_back(g);
}

// Tổng hợp theo giờ của 1 ngày. Ngày đã qua thì dùng/tạo file /data/tom/ cho nhanh.
void tongHopGio(const String& ngay, std::vector<Nhom>& kq) {
  bool laHomNay = ngay == ngayCua(time(nullptr));
  String duongDan = "/data/tom/" + ngay + ".csv";

  if (!laHomNay) {
    File f = SD.open(duongDan);
    if (f) {
      while (f.available()) {
        String d = f.readStringUntil('\n');
        Nhom g;
        float tTb, hTb;
        unsigned n;
        if (sscanf(d.c_str(), "%u,%f,%f,%f,%f,%f,%f,%u", &g.ts, &tTb, &g.tMin, &g.tMax,
                   &hTb, &g.hMin, &g.hMax, &n) == 8 && n > 0) {
          g.n = n; g.tTong = tTb * n; g.hTong = hTb * n;
          kq.push_back(g);
        }
      }
      f.close();
      return;
    }
  }

  size_t truoc = kq.size();
  quetNgay(ngay, 3600, kq);
  if (laHomNay || kq.size() == truoc) return;

  File f = SD.open(duongDan, FILE_WRITE);       // lưu lại cho lần xem sau
  if (!f) return;
  for (size_t i = truoc; i < kq.size(); i++) {
    const Nhom& g = kq[i];
    f.printf("%u,%.2f,%.1f,%.1f,%.2f,%.1f,%.1f,%u\n", g.ts, g.tTong / g.n, g.tMin, g.tMax,
             g.hTong / g.n, g.hMin, g.hMax, g.n);
  }
  f.close();
}

// Danh sách nhóm -> JSON: [[thoiDiem, tTB, tMin, tMax, hTB, hMin, hMax], ...]
String nhomSangJson(const std::vector<Nhom>& ds, uint32_t buoc) {
  String s;
  s.reserve(ds.size() * 48 + 32);
  s = "{\"buoc\":" + String(buoc) + ",\"d\":[";
  char m[96];
  for (size_t i = 0; i < ds.size(); i++) {
    const Nhom& g = ds[i];
    snprintf(m, sizeof(m), "%s[%u,%.1f,%.1f,%.1f,%.1f,%.1f,%.1f]", i ? "," : "", g.ts,
             g.tTong / g.n, g.tMin, g.tMax, g.hTong / g.n, g.hMin, g.hMax);
    s += m;
  }
  return s + "]}";
}

// Các ngày có file dữ liệu, mới nhất trước: ["2026-12-09","2026-12-08",...]
String dsNgayJson() {
  std::vector<String> ds;
  File thuMuc = SD.open("/data");
  if (thuMuc) {
    while (File f = thuMuc.openNextFile()) {
      String ten = f.name();
      int cheo = ten.lastIndexOf('/');
      if (cheo >= 0) ten = ten.substring(cheo + 1);
      if (!f.isDirectory() && ten.endsWith(".csv") && laNgayHopLe(ten.substring(0, 10)))
        ds.push_back(ten.substring(0, 10));
      f.close();
    }
    thuMuc.close();
  }
  std::sort(ds.begin(), ds.end(), [](const String& a, const String& b) { return a > b; });
  String s = "[";
  for (size_t i = 0; i < ds.size(); i++) s += (i ? ",\"" : "\"") + ds[i] + "\"";
  return s + "]";
}
