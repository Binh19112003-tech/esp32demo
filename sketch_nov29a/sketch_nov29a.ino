// ESP32-2432S028 (LCD 2.8") + DHT11
// Mỗi 10 giây đo 1 lần, rồi tuỳ phương thức chọn ở trang cấu hình:
//   - API    : gửi POST lên máy chủ, hiển thị message máy chủ trả về lên LCD
//   - Thẻ SD : ghi vào /data/YYYY-MM-DD.csv trên thẻ (mở được bằng Excel)
// Giờ của thiết bị được đặt theo giờ điện thoại/máy tính mỗi lần lưu cấu hình,
// và tự đồng bộ qua Internet (NTP) nếu mạng có Internet.
//
// Lưu trữ khi chưa ghi/gửi được (mất mạng, lỗi thẻ SD):
//  - RAM     : giá trị đo hiện tại; bản ghi đo lúc chưa có giờ (chờ đồng bộ NTP)
//  - LittleFS: file /queue.bin chứa các bản ghi chưa gửi được (8 byte/bản ghi, mất điện không mất)
//  - NVS     : "daGui" = số bản ghi trong file đã gửi thành công (mất điện gửi tiếp đúng chỗ)
// Có mạng + không tồn đọng -> gửi thẳng, không ghi flash (đỡ mòn flash).
// Mất mạng hoặc còn tồn đọng -> ghi vào cuối file, gửi bù dần khi có mạng lại.
#include <WiFi.h>
#include <HTTPClient.h>
#include <time.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <SPI.h>
#include <Adafruit_GFX.h>  // Thư viện: "Adafruit GFX Library"
#include <DHT.h>           // Thư viện: "DHT sensor library" (Adafruit) + "Adafruit Unified Sensor"
#include <ArduinoJson.h>   // Thư viện: "ArduinoJson" (Benoit Blanchon), bản 7.x
#include <WebServer.h>
#include <DNSServer.h>
#include <qrcode.h>        // có sẵn trong core ESP32, dùng vẽ mã QR
#include <SD.h>
#include <sys/time.h>
#include <vector>
#include <algorithm>
#include "trang_du_lieu.h"  // HTML/CSS/JS của trang xem dữ liệu (sửa giao diện ở file này)

// ====== CẤU HÌNH MẶC ĐỊNH ======
// Cấu hình thật được lưu trong NVS, người dùng sửa qua trang web:
//   - Thiết bị mới (chưa có WiFi) -> LCD hiện "CHUA CAU HINH" + mã QR
//   - Muốn sửa lại: giữ nút BOOT 3 giây -> LCD hiện lại mã QR
const char* MAC_DINH_SSID = "";          // để trống: thiết bị mới phải cấu hình WiFi
const char* MAC_DINH_PASS = "";
const char* MAC_DINH_URL  = "http://192.168.1.212:1100/aiot/do-moi-truong";
const char* MAC_DINH_NODE = "ESP01";
const unsigned long CHU_KY = 10000;      // 10 giây đo + gửi 1 lần

// WiFi do ESP32 tự phát khi ở chế độ cấu hình
const char* AP_PASS = "12345678";        // tối thiểu 8 ký tự
#define NUT_BOOT 0                       // nút BOOT trên board (GPIO 0)

String wifiSsid, wifiPass, serverUrl, maNode;   // đọc từ NVS lúc khởi động
String cheDoLuu;                                 // "api" hoặc "sd"; rỗng = chưa cấu hình
bool cheDoCauHinh = false;

// ====== Thẻ microSD - khe "TF" trên board (cố định) ======
#define SD_CS   5
#define SD_SCK  18
#define SD_MISO 19
#define SD_MOSI 23
SPIClass spiSD(VSPI);    // LCD dùng HSPI, thẻ SD dùng VSPI riêng
bool coSD = false;

// Giữ giờ qua lần khởi động lại bằng phần mềm (sau khi lưu cấu hình)
RTC_NOINIT_ATTR uint32_t gioTruocKhoiDong;
RTC_NOINIT_ATTR uint32_t maGioHopLe;
const uint32_t MA_GIO = 0x51D7C10C;
WebServer web(80);
DNSServer dns;

// ====== Chọn driver LCD ======
// Board 2 cổng USB (Type-C + Micro USB) thường là ST7789, board 1 cổng Micro USB là ILI9341.
#define LCD_ST7789 1       // 1 = ST7789, 0 = ILI9341
#if LCD_ST7789
  #include <Adafruit_ST7789.h>
#else
  #include <Adafruit_ILI9341.h>
#endif

// ====== Chân LCD trên board (cố định, không sửa) ======
#define TFT_SCK  14
#define TFT_MISO 12
#define TFT_MOSI 13
#define TFT_CS   15
#define TFT_DC   2
#define TFT_BL   21

SPIClass hspi(HSPI);
#if LCD_ST7789
  Adafruit_ST7789 tft(&hspi, TFT_CS, TFT_DC, -1);
#else
  Adafruit_ILI9341 tft(&hspi, TFT_DC, TFT_CS, -1);
#endif

// ====== DHT11 - cổng CN1 (GPIO 27) ======
#define DHT_PIN  27
#define DHT_TYPE DHT11
DHT dht(DHT_PIN, DHT_TYPE);

// ====== Màu (RGB565) ======
#define DEN        0x0000
#define TRANG      0xFFFF
#define XAM        0x8410
#define CAM        0xFD20
#define XANH_NGOC  0x07FF
#define XANH_DUONG 0x3A9F
#define XANH_LA    0x07E0
#define DO         0xF800
#define VANG       0xFFE0

float nhietDo = NAN, doAm = NAN;
String thongDiep = "Dang khoi dong...";   // message hiển thị ở LCD
uint16_t mauThongDiep = VANG;
String gioGui = "";
String qrDaVe = "";                       // địa chỉ mã QR trang web đang vẽ trên LCD
unsigned long lanCuoi = 0;
bool lanDau = true;

// ====== Bản ghi lưu flash: 8 byte ======
struct __attribute__((packed)) BanGhi {
  uint32_t thoiGian;   // Unix time (giây)
  int16_t  t10;        // nhiệt độ x10 (28.5 -> 285)
  uint16_t h10;        // độ ẩm x10   (65.0 -> 650)
};

const char* FILE_HANG_DOI = "/queue.bin";
const size_t DE_TRONG_FLASH = 16 * 1024;  // chừa lại 16KB, flash gần đầy thì ngừng ghi
Preferences prefs;
uint32_t tongTrongFile = 0;               // số bản ghi đang có trong file
uint32_t daGui = 0;                       // số bản ghi đầu file đã gửi xong (lưu NVS)
bool coFlash = false;

// Bản ghi đo lúc chưa có giờ: giữ trong RAM theo millis(), có giờ thì đổi sang giờ thật
struct ChoGio { uint32_t up; int16_t t10; uint16_t h10; };
const int CHO_GIO_MAX = 360;              // 1 giờ
ChoGio choGio[CHO_GIO_MAX];
int soChoGio = 0;

enum KetQua { GUI_OK, BI_TU_CHOI, GUI_LOI };

// Nhóm dữ liệu gộp theo khoảng thời gian (cho biểu đồ trên trang xem dữ liệu)
struct Nhom {
  uint32_t ts;                     // thời điểm đầu nhóm (Unix)
  float tTong, tMin, tMax;         // nhiệt độ: tổng (để tính trung bình), min, max
  float hTong, hMin, hMax;         // độ ẩm
  uint32_t n;                      // số lần đo trong nhóm
};

// Lưu ý: Arduino tự sinh khai báo hàm ngay trước hàm đầu tiên trong file,
// nên mọi struct/enum phải khai báo TRƯỚC hàm đầu tiên này.
uint32_t soTon() { return tongTrongFile - daGui; }
bool laSD() { return cheDoLuu == "sd"; }
String tenAP() { return maNode + "-CauHinh"; }

// ====== Các phần khác nằm ở các tab (file .ino) cùng thư mục ======
//  cam_bien.ino  đọc cảm biến          lcd.ino       vẽ màn hình
//  xu_ly.ino     luồng đo -> lưu       hang_doi.ino  hàng đợi flash + gửi bù
//  gui_api.ino   gửi API               the_sd.ino    ghi thẻ SD
//  gio.ino       quản lý giờ           cau_hinh.ino  trang cấu hình + nút BOOT
//  web.ino       web server: trang xem dữ liệu, các API JSON, tải CSV
//  trang_du_lieu.h   giao diện trang xem dữ liệu (HTML + CSS + JS)
// Arduino ghép các tab vào sau file này rồi mới biên dịch, nên mọi biến toàn cục,
// struct, enum dùng chung phải khai báo ở file này.

// ---------------- Setup / Loop ----------------
void setup() {
  Serial.begin(115200);

  pinMode(TFT_BL, OUTPUT);
  digitalWrite(TFT_BL, HIGH);
  hspi.begin(TFT_SCK, TFT_MISO, TFT_MOSI, TFT_CS);
#if LCD_ST7789
  tft.init(240, 320);
  tft.invertDisplay(false);   // màu bị ngược -> đổi thành true
#else
  tft.begin();
#endif
  tft.setRotation(1);

  pinMode(NUT_BOOT, INPUT_PULLUP);
  dht.begin();

  setenv("TZ", "ICT-7", 1);   // giờ Việt Nam (GMT+7)
  tzset();
  // Vừa khởi động lại sau khi lưu cấu hình -> lấy lại giờ đã giữ
  if (maGioHopLe == MA_GIO && !coGio()) datGio(gioTruocKhoiDong + 2);
  maGioHopLe = 0;

  docCauHinh();
  khoiDongFlash();
  if (laSD()) khoiDongSD();

  veKhung();
  WiFi.mode(WIFI_STA);
  if (cheDoLuu == "") {
    vaoCheDoCauHinh();        // thiết bị mới -> bắt buộc cấu hình
  } else if (wifiSsid != "") {
    WiFi.setAutoReconnect(true);
    WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
    thongDiep = "Dang ket noi WiFi " + wifiSsid + "...";
  } else {
    thongDiep = "Che do the SD (khong dung WiFi)";
  }
  batWeb();                   // trang xem dữ liệu (WiFi bệnh viện) + trang cấu hình (WiFi riêng)
  veGiaTri();
}

void loop() {
  kiemTraNutBoot();
  web.handleClient();
  if (cheDoCauHinh) {
    dns.processNextRequest();
    // Sai WiFi nhà thì ngừng thử kết nối lại, vì việc dò WiFi liên tục làm WiFi cấu hình chập chờn
    static bool daDungThu = false;
    if (!daDungThu && WiFi.status() != WL_CONNECTED && millis() > 20000) {
      WiFi.setAutoReconnect(false);
      WiFi.disconnect();
      daDungThu = true;
    }
  }

  // Có WiFi rồi mới xin giờ từ Internet (NTP) - chỉ làm 1 lần, sau đó tự đồng bộ định kỳ
  static bool daCauHinhGio = false;
  if (!daCauHinhGio && WiFi.status() == WL_CONNECTED) {
    configTzTime("ICT-7", "pool.ntp.org", "time.google.com");
    daCauHinhGio = true;
  }

  // Chế độ SD mà thẻ lỗi / bị rút -> 30 giây thử mở lại 1 lần
  static unsigned long lanThuSD = 0;
  if (laSD() && !coSD && millis() - lanThuSD >= 30000) {
    lanThuSD = millis();
    SD.end();
    khoiDongSD();
  }

  if (lanDau || millis() - lanCuoi >= CHU_KY) {
    lanDau = false;
    lanCuoi = millis();
    doVaXuLy();
    veGiaTri();
  }

  guiBu();
}
