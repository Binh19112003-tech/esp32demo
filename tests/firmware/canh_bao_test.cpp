// Test báo động Eq. 5 của firmware (sketch_nov29a/canh_bao.ino) trên máy tính, không cần board.
//   g++ -std=c++17 -o canh_bao_test tests/firmware/canh_bao_test.cpp && ./canh_bao_test
#include <cassert>
#include <cmath>
#include <cstdio>
#include <string>
using std::isnan;   // Arduino có sẵn isnan ở phạm vi toàn cục

struct String {   // đủ cho moTaVuot()
  std::string s;
  String(const char* c) : s(c) {}
  String(float v, int nd) { char b[32]; snprintf(b, sizeof b, "%.*f", nd, v); s = b; }
};
String operator+(const String& a, const String& b) { return String((a.s + b.s).c_str()); }
String operator+(const char* a, const String& b) { return String((std::string(a) + b.s).c_str()); }
String operator+(const String& a, const char* b) { return String((a.s + b).c_str()); }

// Biến toàn cục của sketch_nov29a.ino mà canh_bao.ino dùng
float nhietDo, doAm;
float nguongTMin = 2, nguongTMax = 8, nguongHMin = 25, nguongHMax = 60, tauGPhut = 5;
bool cuaMoSuyRa, canhBaoMem, baoDong;
unsigned long giayVuot;

void danhGiaBaoDong(float t, float h, unsigned long ms);
String moTaVuot();
#include "../../sketch_nov29a/canh_bao.ino"

unsigned long ms = 1000;
void reset() { cuaMoSuyRa = canhBaoMem = baoDong = false; giayVuot = 0; }
// Đo 1 lần (mỗi chu kỳ 10 s), trả về trạng thái báo động
bool do1(float t, float h = 33) { nhietDo = t; doAm = h; ms += 10000; danhGiaBaoDong(t, h, ms); return baoDong; }

int main() {
  // 1. Tủ ổn định 6.0-6.2 °C: không cảnh báo gì
  for (int i = 0; i < 20; i++) assert(!do1(6.0f + 0.1f * (i % 3)) && !canhBaoMem && !cuaMoSuyRa);

  // 2. Mở cửa lấy thuốc: nhảy lên 8.6 (vọt) rồi lạnh dần về trong ~2 phút -> chỉ cảnh báo vàng
  do1(8.6f, 40);
  assert(cuaMoSuyRa && canhBaoMem && !baoDong);
  for (float t = 8.5f; t > 8.0f; t -= 0.1f) assert(!do1(t, 36));   // đang lạnh lại
  assert(canhBaoMem && giayVuot > 0);
  assert(!do1(7.6f) && !canhBaoMem && giayVuot == 0);                // về ngưỡng -> hết cảnh báo
  for (int i = 0; i < 4; i++) do1(6.1f);

  // 3. Máy nén hỏng: tăng từ từ 0.05 °C/10 s, không vọt -> báo động ngay khi vượt (không chờ τ_g 5 phút)
  float t = 7.8f;
  int lanVuot = -1;
  for (int i = 0; i < 40 && !baoDong; i++) { do1(t); t += 0.05f; if (t > 8.0f && lanVuot < 0) lanVuot = i; }
  assert(baoDong && !cuaMoSuyRa && giayVuot < 60);                  // < 1 phút sau khi vượt
  // 6. Đã báo động thì giữ, kể cả khi bắt đầu lạnh lại nhưng vẫn ngoài ngưỡng
  assert(do1(8.3f) && do1(8.2f) && do1(8.1f));
  assert(!do1(7.9f) && !canhBaoMem);                                  // về ngưỡng mới tắt
  for (int i = 0; i < 4; i++) do1(6.1f);

  // 4. Mở cửa rồi để nguyên (cửa mở lâu / không lạnh lại): hết dấu hiệu "vọt" 30 s mà nhiệt đứng yên -> báo động
  do1(9.0f, 45);
  assert(cuaMoSuyRa && !baoDong);
  int n = 0;
  while (!do1(9.0f, 45) && n < 30) n++;
  assert(baoDong && n <= 4);                                          // ~30-40 s, sớm hơn nhiều so với τ_g
  do1(6.5f);
  for (int i = 0; i < 4; i++) do1(6.1f);

  // 5. Mở cửa, lạnh lại nhưng quá chậm: vẫn ngoài ngưỡng khi hết τ_g = 5 phút -> báo động đúng lúc hết hạn
  do1(9.5f, 45);
  float tc = 9.5f;
  int k = 0;
  while (!baoDong && k < 60) { tc -= 0.04f; do1(tc, 45); k++; }   // giảm 0.12 °C/30 s: đang lạnh lại
  assert(baoDong && giayVuot >= 300 && giayVuot <= 310);
  do1(6.0f);
  for (int i = 0; i < 4; i++) do1(6.1f);

  // 7. Độ ẩm vượt ngưỡng kéo dài (nhiệt độ bình thường) -> báo động, mô tả đúng
  do1(6.1f, 70);
  int m = 0;
  while (!do1(6.1f, 70) && m < 40) m++;
  assert(baoDong && moTaVuot().s == "RH=70>60");
  do1(6.1f, 33);
  assert(!baoDong && !canhBaoMem);

  puts("canh_bao test: OK (7 tinh huong)");
  return 0;
}
