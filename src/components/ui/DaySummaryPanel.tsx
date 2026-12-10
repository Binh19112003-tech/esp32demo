import React, { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { ApiDay, getJson } from '../../live/useLiveData';

const HOI_LAI_MS = 30_000;   // bảng theo ngày đổi chậm, không cần hỏi mỗi 5 s

// Live: các ngày có dữ liệu của 1 node + độ đầy đủ (server tính). Bấm 1 dòng để xem ngày đó trên biểu đồ.
export const DaySummaryPanel: React.FC<{ maNode: string; ngayDangXem: string | null; onChonNgay: (ngay: string) => void }> = ({
  maNode,
  ngayDangXem,
  onChonNgay,
}) => {
  const [days, setDays] = useState<ApiDay[]>([]);
  const [loi, setLoi] = useState<string | null>(null);

  useEffect(() => {
    let dung = false;
    const hoi = () =>
      getJson<ApiDay[]>(`/api/days?maNode=${encodeURIComponent(maNode)}`)
        .then((d) => !dung && (setDays(d), setLoi(null)))
        .catch((e) => !dung && setLoi(String(e.message ?? e)));
    hoi();
    const id = setInterval(hoi, HOI_LAI_MS);
    return () => {
      dung = true;
      clearInterval(id);
    };
  }, [maNode]);

  return (
    <div className="mt-3 rounded border border-slate-200 bg-white p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-700">
          <CalendarDays className="h-3.5 w-3.5 text-sky-600" />
          Các ngày có dữ liệu - {maNode}
        </span>
        <span className={`text-[10px] ${loi ? 'text-rose-600' : 'text-slate-400'}`}>{loi ?? `${days.length} ngày`}</span>
      </div>
      {days.length === 0 ? (
        <div className="py-4 text-center text-[11px] text-slate-400">Chưa có dữ liệu</div>
      ) : (
        <div className="max-h-56 overflow-y-auto">
          <table className="w-full text-left text-[10px]">
            <thead className="sticky top-0 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-1.5 py-1">Ngày</th>
                <th className="px-1.5 py-1">Khung đo</th>
                <th className="px-1.5 py-1" title="Số bản ghi / số mẫu kỳ vọng (10 s) trong khung đo">Đủ</th>
                <th className="px-1.5 py-1" title="Số bản ghi / 8640 mẫu của cả ngày">Phủ ngày</th>
                <th className="px-1.5 py-1">T (°C)</th>
                <th className="px-1.5 py-1">MKT</th>
                <th className="px-1.5 py-1">Vượt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {days.map((d) => (
                <tr
                  key={d.ngay}
                  onClick={() => onChonNgay(d.ngay)}
                  className={`cursor-pointer ${d.ngay === ngayDangXem ? 'bg-sky-50' : 'hover:bg-slate-50'}`}
                >
                  <td className="px-1.5 py-1 font-sans font-semibold text-sky-700">{d.ngay}</td>
                  <td className="px-1.5 py-1 text-slate-500">
                    {d.gioDau.slice(0, 5)}–{d.gioCuoi.slice(0, 5)}
                    <div className="text-[9px] text-slate-400">{d.soBanGhi} bản ghi</div>
                  </td>
                  <td className={`px-1.5 py-1 font-bold ${d.dayDuTrongKhung >= 99.9 ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {d.dayDuTrongKhung}%
                  </td>
                  <td className="px-1.5 py-1">
                    <div className="h-1.5 w-12 rounded bg-slate-100">
                      <div className="h-1.5 rounded bg-sky-500" style={{ width: `${d.phuNgay}%` }} />
                    </div>
                    <div className="text-[9px] text-slate-500">{d.phuNgay}%</div>
                  </td>
                  <td className="px-1.5 py-1 text-slate-700">
                    {d.tMin.toFixed(1)}–{d.tMax.toFixed(1)}
                  </td>
                  <td className="px-1.5 py-1 text-indigo-700">{d.mkt.toFixed(2)}</td>
                  <td className={`px-1.5 py-1 font-bold ${d.soVuot ? 'text-rose-600' : 'text-slate-400'}`}>{d.soVuot}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
