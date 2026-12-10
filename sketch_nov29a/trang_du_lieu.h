// Giao diện trang xem dữ liệu: http://<IP thiết bị>/
// Viết HTML/CSS/JS bình thường giữa hai dòng R"html( ... )html" bên dưới.
// Trang không tải gì từ Internet (biểu đồ tự vẽ bằng canvas) nên chạy được trong mạng nội bộ.
#pragma once
#include <pgmspace.h>

const char TRANG_DU_LIEU[] PROGMEM = R"html(<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nhiệt ẩm kế</title>
<style>
:root{--nd:#e8590c;--da:#1c7ed6;--nen:#f1f3f5;--chu:#212529;--mo:#868e96;--vien:#dee2e6}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;font-family:system-ui,"Segoe UI",Arial,sans-serif;background:var(--nen);color:var(--chu)}
header{background:#1f3a5f;color:#fff;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px}
header h1{font-size:18px;margin:0}
#tt{font-size:13px;opacity:.85}
main{max-width:960px;margin:auto;padding:12px}
.the{background:#fff;border-radius:10px;padding:14px;margin-bottom:12px;box-shadow:0 1px 3px #0001}
.so{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.so .nhan{font-size:13px;color:var(--mo)}
.so .gt{font-size:40px;font-weight:700;line-height:1.2}
.nd .gt{color:var(--nd)}.da .gt{color:var(--da)}
.tab{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.tab button,.tab input,select{padding:7px 12px;border:1px solid var(--vien);background:#fff;border-radius:6px;font-size:14px;cursor:pointer;font-family:inherit}
.tab button.on{background:#1f3a5f;color:#fff;border-color:#1f3a5f}
h3{font-size:14px;margin:6px 0}
canvas{width:100%;height:220px;display:block;touch-action:pan-y}
.tk{font-size:13px;color:var(--mo);margin:4px 0 14px;display:flex;gap:14px;flex-wrap:wrap}
.tk b{color:var(--chu)}
#tb{color:var(--mo);font-size:14px;padding:40px 0;text-align:center}
.nut{display:inline-block;padding:8px 14px;background:#2b8a3e;color:#fff;border-radius:6px;text-decoration:none;font-size:14px}
.mo{color:var(--mo);font-size:13px}
</style></head><body>
<header><h1 id="ten">Nhiệt ẩm kế</h1><div id="tt">Đang kết nối...</div></header>
<main>
 <div class="so">
  <div class="the nd"><div class="nhan">Nhiệt độ</div><div class="gt"><span id="t">--</span> °C</div></div>
  <div class="the da"><div class="nhan">Độ ẩm</div><div class="gt"><span id="h">--</span> %</div></div>
 </div>

 <div class="the">
  <div class="tab" id="tabs">
   <button data-k="ngay" class="on">Hôm nay</button>
   <button data-k="7">7 ngày</button>
   <button data-k="30">30 ngày</button>
   <input type="date" id="chonNgay" title="Xem 1 ngày bất kỳ">
  </div>
  <div class="mo" id="ghiChu" hidden></div>
  <div id="tb">Đang tải...</div>
  <div id="bd" hidden>
   <h3>Nhiệt độ (°C)</h3><canvas id="cT"></canvas><div class="tk" id="tkT"></div>
   <h3>Độ ẩm (%)</h3><canvas id="cH"></canvas><div class="tk" id="tkH"></div>
  </div>
 </div>

 <div class="the" id="khungTai" hidden>
  <h3>Tải dữ liệu gốc (file CSV, mở bằng Excel)</h3>
  <select id="dsNgay"></select> <a class="nut" id="nutTai" href="#">Tải về</a>
  <p class="mo" id="sd"></p>
 </div>
</main>

<script>
const $ = id => document.getElementById(id);
const hai = n => String(n).padStart(2, '0');
const gioPhut = d => hai(d.getHours()) + ':' + hai(d.getMinutes());
const ngayThang = d => hai(d.getDate()) + '/' + hai(d.getMonth() + 1);

let homNay = '', coLichSu = false;
let kieu = 'ngay', ngayXem = '';          // kieu: 'ngay' | '7' | '30'
let duLieu = [], buoc = 120, diemChon = -1;

// Thiết bị chưa có giờ (mất điện, không có Internet) -> lấy giờ của máy đang mở trang
fetch('/api/dat-gio', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'},
  body: 'gio=' + Math.floor(Date.now() / 1000)}).catch(() => {});

// ---------- Số đo hiện tại + trạng thái ----------
async function capNhat() {
  try {
    const d = await (await fetch('/api/hien-tai')).json();
    $('ten').textContent = 'Nhiệt ẩm kế - ' + d.node;
    document.title = d.node + ' - Nhiệt ẩm kế';
    $('t').textContent = d.t == null ? '--' : d.t.toFixed(1);
    $('h').textContent = d.h == null ? '--' : d.h.toFixed(0);
    $('tt').textContent = (d.gio ? 'Giờ thiết bị ' + new Date(d.gio * 1000).toLocaleTimeString('vi-VN') : 'Thiết bị chưa có giờ')
      + ' · ' + (d.cheDo == 'sd' ? 'Lưu thẻ SD' : 'Gửi API') + (d.ton ? ' · Chờ gửi: ' + d.ton : '')
      + (d.td != null ? ' · Td ' + d.td.toFixed(1) + '°C · AH ' + d.ah.toFixed(1) + ' g/m³' : '')
      + (d.loiCamBien ? ' · ⚠ NGHI LỖI CẢM BIẾN' : '') + (d.cuuHo ? ' · WiFi CỨU HỘ (mất mạng bệnh viện)' : '');
    // Báo động Eq. 5: tô màu thanh tiêu đề giống màn hình thiết bị
    document.querySelector('header').style.background = d.baoDong ? '#c92a2a' : d.canhBao ? '#e67700' : '#1f3a5f';
    if (d.baoDong) $('tt').textContent = '🚨 BÁO ĐỘNG ' + d.vuot + ' · ' + $('tt').textContent;
    else if (d.canhBao) $('tt').textContent = '⚠ Vượt ngưỡng ' + d.vuot + (d.cuaMo ? ' (có thể do mở cửa)' : '')
      + ' · chờ ' + d.giayVuot + '/' + Math.round(d.tauG * 60) + ' s · ' + $('tt').textContent;
    coLichSu = d.coSD && !!d.homNay;
    $('tabs').hidden = !coLichSu;
    // Chế độ API / cứu hộ: không có thẻ SD -> xem các bản ghi gần nhất còn trên flash
    if (!coLichSu && d.cheDo != 'sd' && d.gio) { $('khungTai').hidden = true; taiGanDay(); return; }
    $('ghiChu').hidden = true;
    if (!coLichSu) {
      $('tb').hidden = false; $('bd').hidden = true; $('khungTai').hidden = true;
      $('tb').textContent = d.cheDo != 'sd' ? 'Biểu đồ lịch sử chỉ có khi thiết bị lưu dữ liệu vào thẻ SD.'
        : !d.coSD ? 'Không đọc được thẻ SD.' : 'Thiết bị chưa có giờ, đang chờ đồng bộ...';
      return;
    }
    $('khungTai').hidden = false;
    $('sd').textContent = 'Thẻ SD: đã dùng ' + (d.sdDung / 1e6).toFixed(1) + ' MB / ' + (d.sdTong / 1e6).toFixed(0) + ' MB';
    if (homNay != d.homNay) {                      // lần đầu, hoặc vừa qua ngày mới
      homNay = d.homNay;
      $('chonNgay').max = homNay;
      if (!ngayXem) $('chonNgay').value = homNay;
      taiLichSu(); taiDsNgay();
    }
  } catch (e) {
    $('tt').textContent = 'Mất kết nối với thiết bị';
  }
}

// ---------- Lịch sử ----------
async function taiLichSu() {
  if (!coLichSu) return;
  if (!duLieu.length) { $('tb').textContent = 'Đang tải...'; $('tb').hidden = false; $('bd').hidden = true; }
  const url = kieu == 'ngay' ? '/api/ngay?d=' + (ngayXem || homNay) : '/api/nhieu-ngay?so=' + kieu;
  try {
    const r = await (await fetch(url)).json();
    duLieu = r.d || []; buoc = r.buoc || 120; diemChon = -1;
    if (!duLieu.length) {
      $('tb').textContent = 'Không có dữ liệu trong khoảng này.'; $('tb').hidden = false; $('bd').hidden = true;
      return;
    }
    $('tb').hidden = true; $('bd').hidden = false;
    veTatCa();
  } catch (e) {
    $('tb').textContent = 'Lỗi tải dữ liệu.'; $('tb').hidden = false; $('bd').hidden = true;
  }
}

async function taiGanDay() {
  try {
    const r = await (await fetch('/api/gan-day')).json();
    duLieu = r.d || []; buoc = r.buoc || 10;
    $('ghiChu').hidden = false;
    $('ghiChu').textContent = 'Các lần đo gần nhất còn lưu trên thiết bị (tối đa 1 giờ), kể cả lúc mất mạng.';
    if (!duLieu.length) {
      $('tb').textContent = 'Chưa có dữ liệu gần đây.'; $('tb').hidden = false; $('bd').hidden = true;
      return;
    }
    $('tb').hidden = true; $('bd').hidden = false;
    veTatCa();
  } catch (e) {
    $('tb').textContent = 'Lỗi tải dữ liệu.'; $('tb').hidden = false; $('bd').hidden = true;
  }
}

async function taiDsNgay() {
  try {
    const ds = await (await fetch('/api/ds-ngay')).json();
    $('dsNgay').innerHTML = ds.map(n => `<option value="${n}">${n.split('-').reverse().join('/')}</option>`).join('');
    capNhatLinkTai();
  } catch (e) {}
}
function capNhatLinkTai() { $('nutTai').href = '/tai?d=' + $('dsNgay').value; }

// ---------- Vẽ biểu đồ ----------
// cot: vị trí trong mỗi dòng dữ liệu [ts, tTB, tMin, tMax, hTB, hMin, hMax]
function veBieuDo(cv, tb, mn, mx, mau, donVi, oThongKe) {
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext('2d');
  c.scale(dpr, dpr); c.clearRect(0, 0, W, H);

  const L = 38, R = 8, T = 8, B = 22;
  const x0 = duLieu[0][0], x1 = Math.max(duLieu[duLieu.length - 1][0], x0 + buoc);
  let lo = Math.min(...duLieu.map(r => r[mn])), hi = Math.max(...duLieu.map(r => r[mx]));
  if (hi - lo < 2) { const g = (lo + hi) / 2; lo = g - 1; hi = g + 1; }
  const le = (hi - lo) * 0.1; lo -= le; hi += le;
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R);
  const Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  cv._X = X; cv._L = L; cv._R = R;

  // Lưới + nhãn trục
  c.font = '11px system-ui,Arial'; c.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const v = lo + (hi - lo) * i / 4, y = Y(v);
    c.strokeStyle = '#e9ecef'; c.beginPath(); c.moveTo(L, y); c.lineTo(W - R, y); c.stroke();
    c.fillStyle = '#868e96'; c.fillText(v.toFixed(1), 2, y + 4);
  }
  const nhieuNgay = x1 - x0 > 1.5 * 86400;
  for (let i = 0; i <= 4; i++) {
    const t = x0 + (x1 - x0) * i / 4, d = new Date(t * 1000);
    const s = nhieuNgay ? ngayThang(d) : gioPhut(d);
    c.fillText(s, Math.min(Math.max(X(t) - 15, L), W - R - 32), H - 6);
  }

  // Chia đoạn: mất dữ liệu quá 3 nhóm liền thì ngắt đường, không nối bừa
  const doan = [[]];
  duLieu.forEach((r, i) => {
    if (i && r[0] - duLieu[i - 1][0] > 3 * buoc) doan.push([]);
    doan[doan.length - 1].push(r);
  });
  // Dải min-max
  c.fillStyle = mau + '30';
  doan.forEach(d => {
    c.beginPath();
    d.forEach((r, i) => i ? c.lineTo(X(r[0]), Y(r[mx])) : c.moveTo(X(r[0]), Y(r[mx])));
    for (let i = d.length - 1; i >= 0; i--) c.lineTo(X(d[i][0]), Y(d[i][mn]));
    c.closePath(); c.fill();
  });
  // Đường trung bình
  c.strokeStyle = mau; c.lineWidth = 2;
  doan.forEach(d => {
    c.beginPath();
    d.forEach((r, i) => i ? c.lineTo(X(r[0]), Y(r[tb])) : c.moveTo(X(r[0]), Y(r[tb])));
    if (d.length == 1) c.arc(X(d[0][0]), Y(d[0][tb]), 2, 0, 7);
    c.stroke();
  });

  // Điểm đang chỉ chuột / chạm
  if (diemChon >= 0) {
    const r = duLieu[diemChon], x = X(r[0]);
    c.strokeStyle = '#495057'; c.lineWidth = 1; c.setLineDash([4, 3]);
    c.beginPath(); c.moveTo(x, T); c.lineTo(x, H - B); c.stroke(); c.setLineDash([]);
    c.fillStyle = mau; c.beginPath(); c.arc(x, Y(r[tb]), 4, 0, 7); c.fill();
    const d = new Date(r[0] * 1000);
    const nhan = (nhieuNgay ? ngayThang(d) + ' ' : '') + gioPhut(d) + '  ' + r[tb].toFixed(1) + donVi
      + '  (' + r[mn].toFixed(1) + '–' + r[mx].toFixed(1) + ')';
    c.font = '12px system-ui,Arial';
    const w = c.measureText(nhan).width + 10, bx = Math.min(Math.max(x - w / 2, L), W - R - w);
    c.fillStyle = '#212529e6'; c.fillRect(bx, T, w, 20);
    c.fillStyle = '#fff'; c.fillText(nhan, bx + 5, T + 14);
  }

  // Thống kê
  let iMin = 0, iMax = 0, tong = 0;
  duLieu.forEach((r, i) => {
    if (r[mn] < duLieu[iMin][mn]) iMin = i;
    if (r[mx] > duLieu[iMax][mx]) iMax = i;
    tong += r[tb];
  });
  const luc = i => { const d = new Date(duLieu[i][0] * 1000); return (nhieuNgay ? ngayThang(d) + ' ' : '') + gioPhut(d); };
  oThongKe.innerHTML = `<span>Thấp nhất <b>${duLieu[iMin][mn].toFixed(1)}${donVi}</b> lúc ${luc(iMin)}</span>`
    + `<span>Cao nhất <b>${duLieu[iMax][mx].toFixed(1)}${donVi}</b> lúc ${luc(iMax)}</span>`
    + `<span>Trung bình <b>${(tong / duLieu.length).toFixed(1)}${donVi}</b></span>`;
}

function veTatCa() {
  if (!duLieu.length || $('bd').hidden) return;
  veBieuDo($('cT'), 1, 2, 3, '#e8590c', '°C', $('tkT'));
  veBieuDo($('cH'), 4, 5, 6, '#1c7ed6', '%', $('tkH'));
}

// Chỉ chuột / chạm vào biểu đồ -> hiện giá trị tại điểm gần nhất
function chonDiem(e) {
  const cv = e.currentTarget, X = cv._X;
  if (!X || !duLieu.length) return;
  const x = e.clientX - cv.getBoundingClientRect().left;
  let tot = 0;
  duLieu.forEach((r, i) => { if (Math.abs(X(r[0]) - x) < Math.abs(X(duLieu[tot][0]) - x)) tot = i; });
  if (tot != diemChon) { diemChon = tot; veTatCa(); }
}
['cT', 'cH'].forEach(id => {
  $(id).addEventListener('pointermove', chonDiem);
  $(id).addEventListener('pointerdown', chonDiem);
  $(id).addEventListener('pointerleave', () => { diemChon = -1; veTatCa(); });
});

// ---------- Nút chọn khoảng thời gian ----------
document.querySelectorAll('.tab button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tab button').forEach(x => x.classList.toggle('on', x == b));
  kieu = b.dataset.k; ngayXem = ''; duLieu = [];
  $('chonNgay').value = homNay;
  taiLichSu();
});
$('chonNgay').onchange = e => {
  if (!e.target.value) return;
  document.querySelectorAll('.tab button').forEach(x => x.classList.toggle('on', x.dataset.k == 'ngay' && e.target.value == homNay));
  kieu = 'ngay'; ngayXem = e.target.value == homNay ? '' : e.target.value; duLieu = [];
  taiLichSu();
};
$('dsNgay').onchange = capNhatLinkTai;
window.addEventListener('resize', veTatCa);

capNhat();
setInterval(capNhat, 10000);
// Đang xem hôm nay / nhiều ngày -> mỗi phút tải lại biểu đồ cho có điểm mới
setInterval(() => { if (!ngayXem) taiLichSu(); }, 60000);
</script>
</body></html>
)html";
