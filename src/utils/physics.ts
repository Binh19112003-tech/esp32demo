// Công thức vật lý dùng chung (frontend + backend sau này). Không import gì để backend Node dùng thẳng được.

// Điểm sương Td (°C) - Magnus-Tetens, bài báo Eq. 1
export function calcDewPoint(temp: number, rh: number): number {
  const safeRh = Math.max(1, Math.min(100, rh));
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(safeRh / 100) + (a * temp) / (b + temp);
  return Number(((b * alpha) / (a - alpha)).toFixed(2));
}

// Độ ẩm tuyệt đối AH (g/m³) - bài báo Eq. 2
export function calcAbsHumidity(temp: number, rh: number): number {
  const safeRh = Math.max(1, Math.min(100, rh));
  return Number(
    ((6.112 * Math.exp((17.67 * temp) / (temp + 243.5)) * safeRh * 2.1674) / (273.15 + temp)).toFixed(2)
  );
}

// Hiển thị số; chưa có dữ liệu (NaN) thì hiện "--" thay vì số giả
export function fmt(v: number, digits = 1): string {
  return Number.isFinite(v) ? v.toFixed(digits) : '--';
}
