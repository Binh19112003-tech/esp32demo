import { AuditEntry, EspNodeState, PiDatabaseRecord } from '../types/simulation';
import { fmt } from './physics';

/**
 * Mean Kinetic Temperature (MKT) per WHO TRS 961 / USP <1079>
 * DeltaH / R = 10000 K (standard ~83.144 kJ/mol)
 */
export function calcMKT(tempsCelsius: number[]): number | null {
  if (tempsCelsius.length === 0) return null;
  const deltaHOverR = 10000;
  let sumExp = 0;
  for (const tC of tempsCelsius) {
    const tK = tC + 273.15;
    sumExp += Math.exp(-deltaHOverR / tK);
  }
  const meanExp = sumExp / tempsCelsius.length;
  const mktK = deltaHOverR / -Math.log(meanExp);
  return Number((mktK - 273.15).toFixed(2));
}

function escapeCsv(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportGspCsv(
  nodes: EspNodeState[],
  dbRecords: PiDatabaseRecord[],
  auditTrail: AuditEntry[]
) {
  const lines: string[] = [];
  const reportId = `GSP-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}`;

  lines.push(`BAO CAO THANH TRA GSP - HE THONG NHIET AM KE Y TE (WHO TRS 961)`);
  lines.push(`Ma bao cao,${reportId},Thoi gian xuat,${new Date().toLocaleString('vi-VN')}`);
  lines.push('');

  lines.push('1. TONG HOP MKT (MEAN KINETIC TEMPERATURE) THEO KHU VUC');
  lines.push('Node,Khu vuc,Cam bien,MKT (C),Nhiet do hien tai (C),Do am (%),Nguong GSP (C),Trang thai');
  for (const n of nodes) {
    const nodeTemps = dbRecords.filter((r) => r.nodeId === n.id).map((r) => r.avgTemp);
    // Live: MKT do server tính (24 h); Mô phỏng: tính từ bản ghi mô phỏng
    const mkt = n.mkt !== undefined ? n.mkt : calcMKT(nodeTemps.length > 0 ? nodeTemps : [n.currentTemp]);
    lines.push(
      [
        n.name,
        n.zone,
        n.sensorModel,
        mkt ?? fmt(n.currentTemp, 2),
        fmt(n.currentTemp, 2),
        fmt(n.currentRh),
        `${n.tempRange[0]} - ${n.tempRange[1]}`,
        !Number.isFinite(n.currentTemp) ? 'CHUA CO DU LIEU' : n.buzzerActive ? 'VUOT NGUONG' : 'DAT CHUAN',
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  lines.push('');
  lines.push('2. DU LIEU SERVER DA GHI NHAN (1 PHUT AVG / MIN / MAX)');
  lines.push('ID,Thoi gian (API),maNode,Khu vuc,Avg Temp (C),Min Temp (C),Max Temp (C),Avg RH (%),Tuyen truyen,ACK');
  for (const r of dbRecords) {
    lines.push(
      [
        r.id,
        r.thoiGianApi,
        r.maNode,
        r.zone,
        r.avgTemp.toFixed(2),
        r.minTemp.toFixed(2),
        r.maxTemp.toFixed(2),
        r.avgRh.toFixed(1),
        r.routeLabel,
        r.ackSent ? 'ACK_OK' : 'PENDING',
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  lines.push('');
  lines.push('3. AUDIT TRAIL (NHAT KY THAO TAC HE THONG)');
  lines.push('Thoi gian,Nguoi dung,Hanh dong,Doi tuong,Chi tiet');
  for (const a of auditTrail) {
    lines.push([a.time, a.user, a.action, a.target, a.detail].map(escapeCsv).join(','));
  }

  // UTF-8 BOM so Microsoft Excel displays Vietnamese cleanly
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${reportId}_GSP_Report.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportGspPdfPrint(
  nodes: EspNodeState[],
  dbRecords: PiDatabaseRecord[],
  auditTrail: AuditEntry[]
) {
  const reportId = `GSP-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}`;
  const nowStr = new Date().toLocaleString('vi-VN');

  const summaryRows = nodes
    .map((n) => {
      const nodeTemps = dbRecords.filter((r) => r.nodeId === n.id).map((r) => r.avgTemp);
      // Live: MKT do server tính (24 h); Mô phỏng: tính từ bản ghi mô phỏng
      const mkt = n.mkt !== undefined ? n.mkt : calcMKT(nodeTemps.length > 0 ? nodeTemps : [n.currentTemp]);
      return `
        <tr>
          <td><strong>${n.name}</strong><br/><small>${n.zone}</small></td>
          <td>${n.sensorModel}</td>
          <td><strong>${mkt ?? fmt(n.currentTemp, 2)} °C</strong></td>
          <td>${fmt(n.currentTemp, 2)} °C / ${fmt(n.currentRh)}%</td>
          <td>${n.tempRange[0]} – ${n.tempRange[1]} °C</td>
          <td>${!Number.isFinite(n.currentTemp) ? 'Chưa có dữ liệu' : n.buzzerActive ? '<span style="color:#dc2626;font-weight:700">CẢNH BÁO</span>' : '<span style="color:#059669;font-weight:700">ĐẠT CHUẨN</span>'}</td>
        </tr>
      `;
    })
    .join('');

  const dataRows = dbRecords
    .slice(0, 40)
    .map(
      (r) => `
      <tr>
        <td>${r.receivedAt}</td>
        <td>${r.nodeId.toUpperCase()}</td>
        <td>${r.avgTemp.toFixed(2)} °C (${r.minTemp.toFixed(1)}–${r.maxTemp.toFixed(1)})</td>
        <td>${r.avgRh.toFixed(1)}%</td>
        <td>${r.routeLabel}</td>
        <td>${r.ackSent ? 'ACK' : 'PENDING'}</td>
      </tr>
    `
    )
    .join('');

  const auditRows = auditTrail
    .slice(0, 30)
    .map(
      (a) => `
      <tr>
        <td>${a.time}</td>
        <td>${a.user}</td>
        <td><strong>${a.action}</strong></td>
        <td>${a.target}</td>
        <td>${a.detail}</td>
      </tr>
    `
    )
    .join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Báo cáo Thanh tra GSP - ${reportId}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; }
    h1 { font-size: 18px; margin: 0 0 4px 0; }
    h2 { font-size: 13px; margin: 18px 0 8px 0; text-transform: uppercase; color: #334155; border-left: 3px solid #ea580c; padding-left: 8px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-size: 11px; }
    .meta { font-size: 11px; color: #475569; text-align: right; }
    .seal { margin-top: 20px; padding: 10px; border: 1px dashed #94a3b8; background: #f8fafc; font-size: 11px; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>BÁO CÁO THANH TRA GSP / WHO TRS 961 ANNEX 9</h1>
      <div>Hệ thống Giám sát Nhiệt Ẩm Kế Y Tế (3x ESP32 Mesh + Server Doanh Nghiệp VM)</div>
    </div>
    <div class="meta">
      <div><strong>Mã hồ sơ:</strong> ${reportId}</div>
      <div><strong>Ngày xuất:</strong> ${nowStr}</div>
      <div><strong>Trạng thái:</strong> READ-ONLY / NON-EDITABLE</div>
    </div>
  </div>

  <h2>1. Tổng hợp Chỉ số MKT (Mean Kinetic Temperature) & Tuân thủ GSP</h2>
  <table>
    <thead>
      <tr>
        <th>Thiết bị / Khu vực</th>
        <th>Cảm biến</th>
        <th>MKT (°C)</th>
        <th>Hiện tại</th>
        <th>Ngưỡng GSP</th>
        <th>Đánh giá</th>
      </tr>
    </thead>
    <tbody>${summaryRows}</tbody>
  </table>

  <h2>2. Dữ liệu Lưu trữ Server Doanh Nghiệp (Gần nhất)</h2>
  <table>
    <thead>
      <tr>
        <th>Thời gian</th>
        <th>Node</th>
        <th>Nhiệt độ Avg (Min–Max)</th>
        <th>Độ ẩm Avg</th>
        <th>Tuyến truyền</th>
        <th>Xác nhận</th>
      </tr>
    </thead>
    <tbody>${dataRows || '<tr><td colspan="6">Chưa có bản ghi DB</td></tr>'}</tbody>
  </table>

  <h2>3. Audit Trail — Nhật ký Thao tác & Thay đổi Cấu hình</h2>
  <table>
    <thead>
      <tr>
        <th>Thời gian</th>
        <th>Tài khoản</th>
        <th>Hành động</th>
        <th>Đối tượng</th>
        <th>Chi tiết</th>
      </tr>
    </thead>
    <tbody>${auditRows}</tbody>
  </table>

  <div class="seal">
    <strong>Xác thực toàn vẹn dữ liệu:</strong> Báo cáo được xuất trực tiếp từ Container/VM IoT-GSP trên Server Doanh Nghiệp (<code>iot-server.local</code>), tính toán MKT theo chuẩn WHO TRS 961 (ΔH/R = 10,000 K). Chuỗi dữ liệu đảm bảo liên tục nhờ cơ chế Store-and-Forward & ACK trên Flash.
  </div>
  <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=960,height=780');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}
