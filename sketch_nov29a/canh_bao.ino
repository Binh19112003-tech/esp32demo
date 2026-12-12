// Báo động tại chỗ theo bài báo Eq. 5 - chống báo động giả khi mở cửa tủ, nhưng vẫn ghi đủ mọi số đo.
// Chỉ dùng phần cứng đang có (SHT31 + màn hình). Chưa có công tắc cửa nên "cửa mở" được nhận biết qua
// nhiệt độ / độ ẩm tăng vọt - bài báo cho phép: "door = OPEN (or rapid |dT/dt| and |dRH/dt| transients)".
//
//   Báo động = ngoài ngưỡng VÀ ( ngoài ngưỡng liên tục > τ_g  HOẶC  (cửa đã đóng VÀ dT/dt >= 0) )
//
// - Mở cửa lấy thuốc: tăng vọt rồi lạnh lại trong τ_g -> chỉ cảnh báo vàng, không báo động.
// - Máy nén hỏng: nhiệt độ tăng từ từ (không tăng vọt) và không lạnh lại -> báo động sau ~30 s, không chờ τ_g.
// - Đã báo động thì giữ cho tới khi số đo về lại trong ngưỡng (không nhấp nháy bật/tắt).

// ponytail: ngưỡng chọn cho tủ lạnh + DHT11 (bước 0.1 °C, 1 %RH), vẫn dùng cho SHT31 (nhiễu thấp hơn); đổi tủ thì chỉnh lại.
const float NHAY_T_MO_CUA = 0.3;          // °C tăng trong 1 chu kỳ 10 s -> coi như cửa vừa mở
const float NHAY_H_MO_CUA = 3.0;          // %RH tăng trong 1 chu kỳ 10 s
const unsigned long CUA_DONG_SAU = 30000; // hết tăng vọt 30 s -> coi như cửa đã đóng
const float DOC_HOI_PHUC = -0.05;         // dT trong 30 s phải < giá trị này mới tính là đang lạnh lại
                                          // (DHT11 dao động ±0.1 °C nên không dùng đúng 0)

// Gọi sau mỗi lần đo được. ms = millis() lúc đo.
void danhGiaBaoDong(float t, float h, unsigned long ms) {
  static float tTruoc = NAN, hTruoc = NAN;
  static unsigned long lanTangVot = 0, vuotTu = 0;
  static bool daTangVot = false, dangVuot = false;
  static float tMoc[4];                   // 4 lần đo gần nhất (~30 s) để tính dT/dt
  static int nMoc = 0, iMoc = 0;

  if (!isnan(tTruoc) && (t - tTruoc >= NHAY_T_MO_CUA || h - hTruoc >= NHAY_H_MO_CUA)) {
    lanTangVot = ms;
    daTangVot = true;
  }
  tTruoc = t;
  hTruoc = h;
  cuaMoSuyRa = daTangVot && ms - lanTangVot < CUA_DONG_SAU;

  tMoc[iMoc] = t;                         // vòng 4 phần tử: sau khi ghi, iMoc trỏ tới mốc cũ nhất
  iMoc = (iMoc + 1) % 4;
  if (nMoc < 4) nMoc++;

  bool ngoaiNguong = t < nguongTMin || t > nguongTMax || h < nguongHMin || h > nguongHMax;
  if (!ngoaiNguong) {
    dangVuot = false;
    giayVuot = 0;
    baoDong = canhBaoMem = false;
    return;
  }
  if (!dangVuot) { dangVuot = true; vuotTu = ms; }
  giayVuot = (ms - vuotTu) / 1000;

  bool quaAnHan = ms - vuotTu >= (unsigned long)(tauGPhut * 60000);
  bool khongLanhLai = nMoc == 4 && !cuaMoSuyRa && t - tMoc[iMoc] > DOC_HOI_PHUC;
  baoDong = baoDong || quaAnHan || khongLanhLai;
  canhBaoMem = !baoDong;
}

// Câu ngắn cho LCD / trang web: cái gì đang vượt ngưỡng
String moTaVuot() {
  if (nhietDo > nguongTMax) return "T=" + String(nhietDo, 1) + ">" + String(nguongTMax, 1);
  if (nhietDo < nguongTMin) return "T=" + String(nhietDo, 1) + "<" + String(nguongTMin, 1);
  if (doAm > nguongHMax) return "RH=" + String(doAm, 0) + ">" + String(nguongHMax, 0);
  return "RH=" + String(doAm, 0) + "<" + String(nguongHMin, 0);
}
