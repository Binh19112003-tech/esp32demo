// Test hàng đợi vòng của firmware (sketch_nov29a/hang_doi.ino) trên máy tính, không cần board.
// Giả lập LittleFS (bộ nhớ, có giới hạn dung lượng theo block 4 KB), Preferences (NVS), String, millis.
//   g++ -std=c++17 -O1 -o hang_doi_test tests/firmware/hang_doi_test.cpp && ./hang_doi_test
#include <algorithm>
#include <cassert>
#include <cctype>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <map>
#include <string>
#include <vector>
using std::min;

// ---------------- Arduino giả ----------------
class String {
 public:
  std::string s;
  String() {}
  String(const char* c) : s(c) {}
  String(const std::string& c) : s(c) {}
  String(char c) : s(1, c) {}
  String(int v) : s(std::to_string(v)) {}
  String(unsigned v) : s(std::to_string(v)) {}
  String(unsigned long v) : s(std::to_string(v)) {}
  const char* c_str() const { return s.c_str(); }
  int lastIndexOf(char c) const { auto p = s.rfind(c); return p == std::string::npos ? -1 : (int)p; }
  String substring(int a) const { return String(s.substr(a)); }
  long toInt() const { return atol(s.c_str()); }
  String& operator+=(char c) { s += c; return *this; }
  String& operator+=(const String& o) { s += o.s; return *this; }
  bool operator==(const char* o) const { return s == o; }
  std::string::const_iterator begin() const { return s.begin(); }
  std::string::const_iterator end() const { return s.end(); }
};
String operator+(const String& a, const String& b) { return String(a.s + b.s); }
String operator+(const String& a, const char* b) { return String(a.s + b); }
String operator+(const char* a, const String& b) { return String(std::string(a) + b.s); }
bool isDigit(char c) { return std::isdigit((unsigned char)c); }

unsigned long gioGia = 0;   // millis giả, test tự tăng
unsigned long millis() { return gioGia; }

struct { void printf(const char* f, ...) { va_list a; va_start(a, f); vprintf(f, a); va_end(a); }
         void println(const char* s) { puts(s); } } Serial;

// ---------------- LittleFS giả ----------------
std::map<std::string, std::vector<uint8_t>> tep;   // đường dẫn -> nội dung
std::map<std::string, bool> thuMuc;
size_t tongFlash = 1400 * 1024;

std::string base(const std::string& p) { auto i = p.rfind('/'); return i == std::string::npos ? p : p.substr(i + 1); }

class File {
 public:
  std::string path; size_t pos = 0; bool mo = false, laThuMuc = false;
  std::vector<std::string> ds; size_t iDs = 0;
  explicit operator bool() const { return mo; }
  size_t size() const { return tep.count(path) ? tep.at(path).size() : 0; }
  bool seek(size_t p) { if (p > size()) return false; pos = p; return true; }
  size_t read(uint8_t* b, size_t n) {
    auto& v = tep[path]; size_t k = min(n, v.size() - min(pos, v.size()));
    memcpy(b, v.data() + pos, k); pos += k; return k;
  }
  size_t write(const uint8_t* b, size_t n);
  void close() { mo = false; }
  const char* name() { static std::string t; t = base(path); return t.c_str(); }
  File openNextFile() {
    File f;
    if (iDs < ds.size()) { f.path = ds[iDs++]; f.mo = true; }
    return f;
  }
};

struct {
  size_t totalBytes() { return tongFlash; }
  size_t usedBytes() {   // làm tròn theo block 4 KB + 2 block metadata
    size_t u = 2 * 4096;
    for (auto& [k, v] : tep) u += (v.size() + 4095) / 4096 * 4096;
    return u;
  }
  bool begin(bool) { return true; }
  bool exists(const String& p) { return tep.count(p.s) || thuMuc.count(p.s); }
  bool mkdir(const String& p) { thuMuc[p.s] = true; return true; }
  bool remove(const String& p) { return tep.erase(p.s) > 0; }
  File open(const String& p, const char* mode = "r") {
    File f; f.path = p.s;
    if (thuMuc.count(p.s)) {
      f.mo = f.laThuMuc = true;
      for (auto& [k, v] : tep) if (k.rfind(p.s + "/", 0) == 0) f.ds.push_back(k);
      return f;
    }
    if (mode[0] == 'r' && !tep.count(p.s)) return f;
    if (mode[0] == 'w') tep[p.s].clear();
    if (mode[0] == 'a') { tep[p.s]; f.pos = tep[p.s].size(); }
    f.mo = true; return f;
  }
} LittleFS;

size_t File::write(const uint8_t* b, size_t n) {
  auto& v = tep[path];
  size_t blockMoi = (v.size() + n + 4095) / 4096 - (v.size() + 4095) / 4096;
  if (LittleFS.usedBytes() + blockMoi * 4096 > tongFlash) return 0;   // đầy
  v.insert(v.end(), b, b + n); pos += n; return n;
}

// ---------------- Preferences giả ----------------
std::map<std::string, uint32_t> nvs;
int soLanGhiNvs = 0;
struct Preferences {
  bool begin(const char*, bool) { return true; }
  uint32_t getUInt(const char* k, uint32_t d) { return nvs.count(k) ? nvs[k] : d; }
  void putUInt(const char* k, uint32_t v) { nvs[k] = v; soLanGhiNvs++; }
  bool remove(const char* k) { return nvs.erase(k) > 0; }
};

// ---------------- Phần khai báo của sketch_nov29a.ino mà hang_doi.ino dùng ----------------
struct __attribute__((packed)) BanGhi {
  uint32_t thoiGian; int16_t t100; uint16_t h100; uint8_t node, co, duTru, crc;
};
static_assert(sizeof(BanGhi) == 12, "12 byte");
const char* THU_MUC_HANG_DOI = "/q";
const uint32_t BG_MOI_DOAN = 2048;
const size_t DE_TRONG_FLASH = 32 * 1024;
Preferences prefs;
uint32_t dau = 0, cuoi = 0, soGhiDe = 0;
uint8_t soNode = 0;
bool coFlash = false;
struct ChoGio { uint32_t up; int16_t t100; uint16_t h100; };
ChoGio choGio[360];
int soChoGio = 0;
enum KetQua { GUI_OK, BI_TU_CHOI, GUI_LOI };
String maNode = "ESP01", thongDiep;
uint16_t mauThongDiep;
const uint16_t VANG = 1, XANH_LA = 2;
uint32_t soTon() { return cuoi - dau; }
bool laSD() { return false; }
bool coGio() { return true; }
bool kenhSanSang() { return true; }
void veGiaTri() {}

// Kênh gửi giả: ghi lại bản ghi đã "gửi", trả kết quả theo kichBan
std::vector<BanGhi> daGuiDi;
KetQua kichBan = GUI_OK;
KetQua xuLyMot(const BanGhi& b, bool) { if (kichBan != GUI_LOI) daGuiDi.push_back(b); return kichBan; }

// Arduino IDE tự sinh khai báo trước cho mọi hàm trong .ino; g++ thì không -> khai báo tay
uint8_t crc8(const uint8_t* p, size_t n);
uint8_t soCuaNode();
String tenDoan(uint32_t doan);
void luuDau(bool ngay);
void khoiDongFlash();
void chuyenHangDoiCu();
bool xoaDoanCuNhat();
bool ghiVaoFlash(BanGhi b);
bool docTuFlash(uint32_t viTri, BanGhi& b);
void tienDau();
void guiBu();

#include "../../sketch_nov29a/hang_doi.ino"

// ---------------- Tiện ích test ----------------
void khoiDongLai() {   // mất điện: RAM về 0, flash + NVS còn nguyên
  dau = cuoi = soGhiDe = 0; coFlash = false;
  soNode = soCuaNode();
  khoiDongFlash();
}
void xoaHet() { tep.clear(); thuMuc.clear(); nvs.clear(); daGuiDi.clear(); kichBan = GUI_OK; khoiDongLai(); }
BanGhi mau(uint32_t i) { return BanGhi{1796774400 + i * 10, (int16_t)(600 + i % 50), 3250}; }
void ghi(uint32_t tu, uint32_t n) { for (uint32_t i = tu; i < tu + n; i++) assert(ghiVaoFlash(mau(i))); }
void guiHet(uint32_t gioiHan = 1000000) {   // gọi guiBu tới khi hết tồn, mỗi lần tăng millis 1 s
  for (uint32_t k = 0; soTon() && k < gioiHan; k++) { gioGia += 1000; guiBu(); }
}
size_t soDoan() { size_t n = 0; for (auto& [k, v] : tep) n += k.rfind("/q/", 0) == 0; return n; }

int main() {
  // 1. Ghi -> gửi -> đúng thứ tự, đúng giá trị, CRC + số node được điền, gửi xong thì xoá đoạn đầy
  xoaHet();
  ghi(0, 5);
  assert(soTon() == 5);
  guiHet();
  assert(soTon() == 0 && daGuiDi.size() == 5);
  for (uint32_t i = 0; i < 5; i++)
    assert(daGuiDi[i].thoiGian == mau(i).thoiGian && daGuiDi[i].t100 == mau(i).t100 && daGuiDi[i].node == 1);

  // 2. Qua ranh giới đoạn: đoạn vừa gửi xong được giữ lại (xem xu hướng), đoạn cũ hơn thì xoá
  xoaHet();
  ghi(0, 3 * BG_MOI_DOAN + 10);
  assert(soDoan() == 4);
  guiHet();
  assert(daGuiDi.size() == 3 * BG_MOI_DOAN + 10);
  assert(soDoan() == 2 && tep.count("/q/2.bin") && tep.count("/q/3.bin"));

  // 3. Mất điện giữa chừng: không mất bản ghi chưa gửi; có thể gửi lại vài bản đã gửi (máy chủ chống trùng)
  xoaHet();
  ghi(0, 3000);
  for (int k = 0; k < 100; k++) { gioGia += 1000; guiBu(); }    // gửi 100 bản trong ~100 s
  uint32_t dauThat = dau;
  khoiDongLai();
  assert(cuoi == 3000);
  assert(dau <= dauThat && dauThat - dau <= 60);                 // NVS lưu thưa 1 lần/phút
  assert(soTon() >= 3000 - dauThat);

  // 4. Lỗi gửi -> giữ nguyên; bị từ chối (422) -> bỏ qua bản đó
  xoaHet();
  ghi(0, 3);
  kichBan = GUI_LOI; gioGia += 20000; guiBu();
  assert(soTon() == 3 && daGuiDi.empty());
  kichBan = BI_TU_CHOI; gioGia += 20000; guiBu();
  assert(soTon() == 2);

  // 5. Bản ghi hỏng (sai CRC) -> bỏ qua, không gửi bản hỏng
  xoaHet();
  ghi(0, 3);
  tep["/q/0.bin"][12 + 4] ^= 0xFF;                               // làm hỏng nhiệt độ bản ghi thứ 2
  guiHet();
  assert(daGuiDi.size() == 2 && daGuiDi[1].thoiGian == mau(2).thoiGian);

  // 6. Flash đầy -> bộ đệm vòng: xoá đoạn cũ nhất, đếm số mất, luôn ghi được dữ liệu mới
  xoaHet();
  tongFlash = 2 * 4096 + 5 * BG_MOI_DOAN * 12 + DE_TRONG_FLASH;  // vừa ~5 đoạn
  uint32_t tong = 12 * BG_MOI_DOAN;
  ghi(0, tong);                                                   // assert trong ghi(): không lần nào thất bại
  assert(soGhiDe > 0 && soGhiDe == dau && soTon() == tong - soGhiDe);
  assert(soTon() >= 3 * BG_MOI_DOAN);                             // vẫn giữ được phần lớn dung lượng
  guiHet();
  assert(daGuiDi.front().thoiGian == mau(soGhiDe).thoiGian);       // gửi từ bản cũ nhất còn lại
  assert(daGuiDi.back().thoiGian == mau(tong - 1).thoiGian);
  for (size_t i = 1; i < daGuiDi.size(); i++) assert(daGuiDi[i].thoiGian > daGuiDi[i - 1].thoiGian);
  khoiDongLai();
  assert(soGhiDe == nvs["ghiDe"] && soGhiDe > 0);                 // số bị ghi đè còn sau khởi động lại
  tongFlash = 1400 * 1024;

  // 7. Đoạn đã gửi hết cũ hơn đoạn giữ lại nhưng chưa kịp xoá (mất điện) -> khởi động lại thì dọn
  xoaHet();
  ghi(0, 2 * BG_MOI_DOAN + 5);
  nvs["dau"] = 2 * BG_MOI_DOAN;                                   // NVS: đã gửi hết đoạn 0 và 1
  khoiDongLai();
  assert(!tep.count("/q/0.bin") && tep.count("/q/1.bin"));        // 0 xoá, 1 giữ lại để xem xu hướng
  assert(dau == 2 * BG_MOI_DOAN && soTon() == 5);

  // 8. Nâng cấp từ firmware cũ: /queue.bin 8 byte + NVS daGui -> chép phần chưa gửi, x10 -> x100
  xoaHet();
  struct __attribute__((packed)) Cu { uint32_t t; int16_t t10; uint16_t h10; };
  for (uint32_t i = 0; i < 10; i++) {
    Cu c{1796774400 + i * 10, (int16_t)(285 + i), 650};
    auto* p = (uint8_t*)&c; tep["/queue.bin"].insert(tep["/queue.bin"].end(), p, p + sizeof(c));
  }
  nvs["daGui"] = 4;
  khoiDongLai();
  assert(soTon() == 6 && !tep.count("/queue.bin") && !nvs.count("daGui"));
  guiHet();
  assert(daGuiDi.size() == 6 && daGuiDi[0].thoiGian == 1796774400 + 40 && daGuiDi[0].t100 == 2890);

  // 9. Hết tồn rồi khởi động lại: chỉ số đi tiếp, không đè/nhầm đoạn cũ
  xoaHet();
  ghi(0, 10); guiHet(); gioGia += 120000; luuDau(false);
  khoiDongLai();
  assert(soTon() == 0);
  ghi(10, 3);
  assert(soTon() == 3);

  // 10. Mòn NVS: chạy bình thường 1 giờ (360 lần đo, gửi ngay) -> ghi NVS cỡ 1 lần/phút, không phải mỗi lần đo
  xoaHet();
  soLanGhiNvs = 0;
  for (uint32_t i = 0; i < 360; i++) { ghi(i, 1); gioGia += 10000; guiBu(); }
  assert(soTon() == 0 && soLanGhiNvs <= 62);

  printf("hang_doi test: OK (%d nhom kiem tra)\n", 10);
  return 0;
}
