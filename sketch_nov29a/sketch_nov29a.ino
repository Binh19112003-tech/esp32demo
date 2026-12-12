// ESP32-2432S028 (LCD 2.8") + SHT31 (I2C)
// Mỗi 10 giây đo 1 lần, rồi tuỳ phương thức chọn ở trang cấu hình:
//   - API    : gửi POST lên máy chủ, hiển thị message máy chủ trả về lên LCD
//   - Thẻ SD : ghi vào /data/YYYY-MM-DD.csv trên thẻ (mở được bằng Excel)
// Giờ của thiết bị (không cần Internet):
//  - Chế độ API: tự lấy theo header "Date" trong phản hồi của máy chủ (gateway trong LAN)
//  - Mỗi lần lưu cấu hình: đặt theo giờ điện thoại/máy tính đang mở trang
//  - Tuỳ chọn: máy chủ NTP nhập ở trang cấu hình (để trống = không dùng)
//
// Store-and-Forward (bài báo III.B) - ghi flash TRƯỚC, chỉ xoá khi máy chủ trả ACK (HTTP 201):
//  - RAM     : giá trị đo hiện tại; bản ghi đo lúc chưa có giờ (chờ có giờ)
//  - LittleFS: hàng đợi vòng /q/<đoạn>.bin, mỗi bản ghi 12 byte (có CRC-8), mất điện không mất
//  - NVS     : "dau" = bản ghi cũ nhất chưa gửi, "ghiDe" = số bản ghi bị ghi đè khi flash đầy
// Mọi lần đo đều ghi vào cuối hàng đợi; guiBu() gửi từ đầu hàng đợi, có ACK mới tiến con trỏ.
// Flash đầy -> xoá đoạn cũ nhất (mất dữ liệu cũ nhất, có đếm) thay vì ngừng ghi dữ liệu mới.
#include <WiFi.h>
#include <HTTPClient.h>
#include <time.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <SPI.h>
#include <Adafruit_GFX.h>  // Thư viện: "Adafruit GFX Library"
#include <Wire.h>          // SHT31 đọc trực tiếp qua I2C, không cần thư viện riêng
#include <ArduinoJson.h>   // Thư viện: "ArduinoJson" (Benoit Blanchon), bản 7.x
#include <WebServer.h>
#include <DNSServer.h>
#include <ESPmDNS.h>         // có sẵn trong core ESP32: vào http://esp01.local thay vì nhớ IP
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

// WiFi do ESP32 tự phát (chế độ cấu hình + chế độ cứu hộ). Mật khẩu đổi được ở trang cấu hình.
const char* AP_PASS = "12345678";        // mặc định khi chưa đặt, tối thiểu 8 ký tự
#define NUT_BOOT 0                       // nút BOOT trên board (GPIO 0)

String wifiSsid, wifiPass, serverUrl, maNode;   // đọc từ NVS lúc khởi động
String mayChuNtp;                                // rỗng = không dùng NTP (lấy giờ theo máy chủ API)
String apiKey;                                   // gửi kèm header X-Api-Key; rỗng = không gửi
String matKhauAP;                                // mật khẩu WiFi cấu hình / cứu hộ
bool cheDoCuuHo = false;                         // đang phát WiFi cứu hộ vì mất WiFi > 30 s
// Ngưỡng GSP + thời gian ân hạn khi mở cửa (bài báo Eq. 5), đặt ở trang cấu hình
float nguongTMin, nguongTMax, nguongHMin, nguongHMax;
float tauGPhut;                                  // τ_g (phút), bài báo đề xuất 3-5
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

// ====== SHT31 (I2C) - cổng CN1: SDA = GPIO 27, SCL = GPIO 22 ======
#define SHT_SDA  27
#define SHT_SCL  22
#define SHT_ADDR 0x44                    // chân ADDR nối GND (nối VCC thì 0x45)
const char* TEN_CAM_BIEN = "SHT31";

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
float diemSuong = NAN, doAmTuyetDoi = NAN;  // Td (°C, Eq. 1) và AH (g/m³, Eq. 2) tính trên node
bool loiCamBien = false;                    // Tầng 1a: số đo vi phạm bất biến vật lý (SENSOR_ANOMALY)
// Kết quả đánh giá báo động (canh_bao.ino)
bool cuaMoSuyRa = false;                    // nhiệt độ/độ ẩm tăng vọt -> coi như cửa tủ đang mở
bool canhBaoMem = false;                    // ngoài ngưỡng nhưng còn trong thời gian ân hạn (chưa báo động)
bool baoDong = false;                       // báo động thật theo Eq. 5
unsigned long giayVuot = 0;                 // đã ngoài ngưỡng liên tục bao nhiêu giây
String thongDiep = "Dang khoi dong...";   // message hiển thị ở LCD
uint16_t mauThongDiep = VANG;
String gioGui = "";
String qrDaVe = "";                       // địa chỉ mã QR trang web đang vẽ trên LCD
unsigned long lanCuoi = 0;
bool lanDau = true;

// ====== Bản ghi lưu flash: 12 byte (bài báo III.B, Hình 3) ======
struct __attribute__((packed)) BanGhi {
  uint32_t thoiGian;   // Unix time (giây)
  int16_t  t100;       // nhiệt độ x100 (6.10 -> 610)
  uint16_t h100;       // độ ẩm x100   (32.50 -> 3250)
  uint8_t  node;       // số node (ESP01 -> 1), để file flash tự mô tả
  uint8_t  co;         // cờ trạng thái (bit), xem CO_... bên dưới
  uint8_t  duTru;      // dự trữ = 0
  uint8_t  crc;        // CRC-8 của 11 byte đầu (phát hiện bản ghi hỏng)
};
static_assert(sizeof(BanGhi) == 12, "BanGhi phai dung 12 byte");
// Cờ trạng thái trong bản ghi (khớp server/gateway/domain/models.py)
const uint8_t CO_CUA_MO         = 0x01;   // (M4) cửa tủ đang mở
const uint8_t CO_BAO_DONG       = 0x02;   // (M4) đang báo động thật (Eq. 5)
const uint8_t CO_DANG_SUOI      = 0x04;   // (M4, SHT31) đang bật sưởi tự kiểm tra
const uint8_t CO_LOI_CAM_BIEN   = 0x08;   // Tầng 1a: Td > T hoặc AH nhảy bất thường
const uint8_t CO_GIO_DIEU_CHINH = 0x80;   // giờ đo bị đẩy +1 s vì đồng hồ vừa chỉnh lùi (tránh trùng giờ)

// Hàng đợi vòng: các đoạn /q/<số đoạn>.bin, mỗi đoạn tối đa BG_MOI_DOAN bản ghi.
// Chỉ ghi nối thêm vì LittleFS ghi đè giữa file phải chép lại cả phần sau (chậm + mòn flash).
// Chỉ số bản ghi là số tuyệt đối tăng dần: đoạn = chỉ số / BG_MOI_DOAN.
const char* THU_MUC_HANG_DOI = "/q";
const uint32_t BG_MOI_DOAN = 2048;        // 2048 x 12 B = 24 KB mỗi đoạn
const size_t DE_TRONG_FLASH = 32 * 1024;  // chừa cho metadata LittleFS
Preferences prefs;
uint32_t dau = 0;                         // bản ghi cũ nhất chưa gửi (lưu NVS, lưu thưa)
uint32_t cuoi = 0;                        // vị trí ghi tiếp theo (tính lại từ file lúc khởi động)
uint32_t soGhiDe = 0;                     // số bản ghi chưa gửi bị xoá vì flash đầy (lưu NVS)
uint8_t soNode = 0;
bool coFlash = false;

// Bản ghi đo lúc chưa có giờ: giữ trong RAM theo millis(), có giờ thì đổi sang giờ thật
struct ChoGio { uint32_t up; int16_t t100; uint16_t h100; };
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
uint32_t soTon() { return cuoi - dau; }
bool laSD() { return cheDoLuu == "sd"; }
String tenAP() { return maNode + "-CauHinh"; }

// ====== Các phần khác nằm ở các tab (file .ino) cùng thư mục ======
//  cam_bien.ino  đọc cảm biến          lcd.ino       vẽ màn hình
//  xu_ly.ino     luồng đo -> lưu       hang_doi.ino  hàng đợi flash + gửi bù
//  gui_api.ino   gửi API               the_sd.ino    ghi thẻ SD
//  gio.ino       quản lý giờ           cau_hinh.ino  trang cấu hình + nút BOOT
//  cuu_ho.ino    WiFi cứu hộ khi mất mạng (SoftAP)
//  canh_bao.ino  báo động tại chỗ theo Eq. 5 (chống báo giả khi mở cửa)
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
  Wire.begin(SHT_SDA, SHT_SCL, 100000);

  setenv("TZ", "ICT-7", 1);   // giờ Việt Nam (GMT+7)
  tzset();
  // Vừa khởi động lại sau khi lưu cấu hình -> lấy lại giờ đã giữ
  if (maGioHopLe == MA_GIO && !coGio()) datGio(gioTruocKhoiDong + 2);
  maGioHopLe = 0;

  docCauHinh();
  soNode = soCuaNode();       // "ESP01" -> 1, ghi vào từng bản ghi flash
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
  kiemTraCuuHo();
  if (cheDoCauHinh || cheDoCuuHo) dns.processNextRequest();
  if (cheDoCauHinh) {
    // Sai WiFi nhà thì ngừng thử kết nối lại, vì việc dò WiFi liên tục làm WiFi cấu hình chập chờn
    static bool daDungThu = false;
    if (!daDungThu && WiFi.status() != WL_CONNECTED && millis() > 20000) {
      WiFi.setAutoReconnect(false);
      WiFi.disconnect();
      daDungThu = true;
    }
  }

  // mDNS: vào trang thiết bị bằng http://esp01.local (tên = mã node viết thường)
  static bool daMdns = false;
  if (!daMdns && WiFi.status() == WL_CONNECTED) {
    String ten = maNode;
    ten.toLowerCase();
    daMdns = MDNS.begin(ten.c_str());
    if (daMdns) MDNS.addService("http", "tcp", 80);
  }

  // NTP chỉ khi người dùng nhập máy chủ NTP (mạng bệnh viện thường không ra Internet)
  static bool daCauHinhGio = false;
  if (!daCauHinhGio && mayChuNtp != "" && WiFi.status() == WL_CONNECTED) {
    configTzTime("ICT-7", mayChuNtp.c_str());
    daCauHinhGio = true;
  }
  // Chưa có giờ + chế độ API -> hỏi giờ máy chủ (header Date) 15 s/lần cho tới khi có
  static unsigned long lanHoiGio = 0;
  if (!coGio() && !laSD() && WiFi.status() == WL_CONNECTED && millis() - lanHoiGio >= 15000) {
    lanHoiGio = millis();
    hoiGioMayChu();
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
