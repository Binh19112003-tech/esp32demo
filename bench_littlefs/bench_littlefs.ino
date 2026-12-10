// Benchmark LittleFS cho bài báo (mục IV.A, Bảng II): dung lượng + tốc độ ghi
//   A. Bản ghi nhị phân 12 byte (giống firmware) ghi liên tục tới khi đầy phân vùng
//   B. Chuỗi JSON 79 byte (đúng gói firmware gửi API) ghi liên tục tới khi đầy
//   C. Cách firmware ghi thật: mở - ghi 12 byte - đóng cho TỪNG bản ghi (đo thời gian mỗi lần)
// Kết quả in ra Serial 115200 dạng bảng, copy vào bài báo.
//
// !!! CẢNH BÁO: sketch FORMAT phân vùng LittleFS -> XOÁ hàng đợi dữ liệu chưa gửi trên board.
//     Chỉ chạy trên board thử nghiệm, hoặc khi màn hình firmware chính báo "Ton: 0".
//     Đo xong nạp lại firmware sketch_nov29a (cùng bảng phân vùng, mặc định "Default 4MB with spiffs").
#include <LittleFS.h>

struct __attribute__((packed)) BanGhi {   // giống hệt sketch_nov29a
  uint32_t thoiGian;
  int16_t t100;
  uint16_t h100;
  uint8_t node, co, duTru, crc;
};
static_assert(sizeof(BanGhi) == 12, "BanGhi phai dung 12 byte");

const char* JSON_MAU = "{\"maNode\":\"ESP01\",\"nhietDo\":6.10,\"doAm\":32.50,\"thoiGian\":\"2026-12-09 07:00:00\"}";
const uint32_t SO_LAN_C = 500;   // số bản ghi đo kiểu C

void dinhDangLai() {
  LittleFS.end();
  LittleFS.format();
  LittleFS.begin(true);
}

size_t conTrong() { return LittleFS.totalBytes() - LittleFS.usedBytes(); }

// Ghi liên tục 1 file tới khi ghi không được nữa. Trả số bản ghi, thời gian (ms) qua tham chiếu.
uint32_t ghiToiKhiDay(const char* ten, const uint8_t* duLieu, size_t coBanGhi, unsigned long& ms) {
  File f = LittleFS.open(ten, "w");
  uint32_t n = 0;
  unsigned long t0 = millis();
  while (f.write(duLieu, coBanGhi) == coBanGhi) {
    if (++n % 1000 == 0) yield();
  }
  f.close();
  ms = millis() - t0;
  return n;
}

void inKetQua(const char* ten, size_t co, uint32_t n, unsigned long ms) {
  Serial.printf("%-16s | %4u B | %8u ban ghi | %7.1f KB | %6.2f s | %8.0f ban ghi/s | %6.1f ngay @10s | %6.1f ngay @60s\n",
                ten, (unsigned)co, n, n * co / 1024.0, ms / 1000.0, ms ? n * 1000.0 / ms : 0.0,
                n * 10.0 / 86400, n * 60.0 / 86400);
}

void setup() {
  Serial.begin(115200);
  delay(2000);
  if (!LittleFS.begin(true)) { Serial.println("Khong mo duoc LittleFS"); return; }
  Serial.printf("\nJSON mau dai %u byte: %s\n", (unsigned)strlen(JSON_MAU), JSON_MAU);

  // A. 12 byte
  dinhDangLai();
  size_t tongPhanVung = LittleFS.totalBytes();
  size_t trongA = conTrong();
  BanGhi b = {1796774400, 610, 3250, 1, 0, 0, 0};
  unsigned long msA;
  uint32_t nA = ghiToiKhiDay("/a.bin", (const uint8_t*)&b, sizeof(b), msA);

  // B. JSON 79 byte (mỗi dòng 1 gói)
  dinhDangLai();
  unsigned long msB;
  uint32_t nB = ghiToiKhiDay("/b.json", (const uint8_t*)JSON_MAU, strlen(JSON_MAU), msB);

  // C. Mở - ghi - đóng từng bản ghi (cách firmware ghi mỗi 10 s)
  dinhDangLai();
  unsigned long tongUs = 0, maxUs = 0;
  for (uint32_t i = 0; i < SO_LAN_C; i++) {
    unsigned long t0 = micros();
    File f = LittleFS.open("/c.bin", "a");
    f.write((const uint8_t*)&b, sizeof(b));
    f.close();
    unsigned long us = micros() - t0;
    tongUs += us;
    if (us > maxUs) maxUs = us;
    if (i % 50 == 0) yield();
  }

  Serial.printf("\nPhan vung LittleFS: tong %u KB, trong luc bat dau %u KB\n",
                (unsigned)(tongPhanVung / 1024), (unsigned)(trongA / 1024));
  Serial.println("Dinh dang         | Co     | So ban ghi     | Dung luong | Thoi gian | Toc do ghi       | Tu chu @10s     | Tu chu @60s");
  inKetQua("A. Nhi phan", sizeof(BanGhi), nA, msA);
  inKetQua("B. JSON", strlen(JSON_MAU), nB, msB);
  Serial.printf("Ty le A/B: %.2fx\n", nB ? (double)nA / nB : 0.0);
  Serial.printf("C. Mo-ghi-dong 12 B x %u: trung binh %.2f ms/ban ghi, lau nhat %.2f ms\n",
                SO_LAN_C, tongUs / 1000.0 / SO_LAN_C, maxUs / 1000.0);

  dinhDangLai();   // để lại phân vùng trống cho firmware chính
  Serial.println("Xong. Da format lai LittleFS. Nap lai firmware sketch_nov29a.");
}

void loop() {}
