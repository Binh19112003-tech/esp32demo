import React from 'react';
import { AlertTriangle, ExternalLink, KeyRound, Server, Wifi, WifiOff } from 'lucide-react';
import { ApiNode, POLL_MS } from '../../live/useLiveData';
import { fmt } from '../../utils/physics';

interface LiveSidebarProps {
  apiNodes: ApiNode[];
  error: string | null;
  lastOk: number | null;
}

const gioCua = (giay: number) => new Date(giay * 1000).toLocaleString('vi-VN', { hour12: false });
const thoiLuong = (giay: number) =>
  giay >= 86400 ? `${Math.floor(giay / 86400)} ngày ${Math.floor((giay % 86400) / 3600)} giờ`
  : giay >= 3600 ? `${Math.floor(giay / 3600)} giờ ${Math.floor((giay % 3600) / 60)} phút`
  : `${Math.floor(giay / 60)} phút`;

// Thanh bên chế độ Live: chỉ hiển thị giá trị server trả về, không tự tính, không có nút tiêm lỗi/mô phỏng
export const LiveSidebar: React.FC<LiveSidebarProps> = ({ apiNodes, error, lastOk }) => {
  return (
    <aside className="flex h-full w-[350px] shrink-0 flex-col border-l border-slate-200 bg-[#FAF5EC]/95 backdrop-blur-md">
      <div className="border-b border-slate-200 px-3.5 py-3">
        <h1 className="text-sm font-extrabold tracking-tight text-slate-900">Theo dõi Nhiệt Ẩm — Live</h1>
        <p className="text-[11px] text-slate-500">Dữ liệu thật từ backend, cập nhật mỗi {POLL_MS / 1000}s</p>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        <div
          className={`flex items-start gap-2 rounded-xl border p-2.5 text-[11px] ${
            error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <Server className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            <div className="font-bold">{error ? 'Không kết nối được backend' : 'Backend: đang kết nối'}</div>
            <div className="font-mono text-[10px]">
              {error ?? (lastOk ? `Cập nhật lúc ${new Date(lastOk).toLocaleTimeString('vi-VN', { hour12: false })}` : 'Đang chờ...')}
            </div>
            {error && <div className="mt-1">Chạy <code className="font-mono">python server/main.py serve</code> (cổng 1100) rồi chờ vài giây.</div>}
          </div>
        </div>

        {apiNodes.map((n) => {
          const m = n.moiNhat;
          return (
            <div key={n.maNode} className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">{n.maNode}</span>
                <span
                  className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    n.online ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {n.online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  {n.online ? 'Online' : m ? 'Offline (>90s)' : 'Chưa có dữ liệu'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                {n.khuVuc} • {n.camBien}
              </div>
              <div className={`mt-1.5 font-mono text-lg font-bold ${n.vuotNguong ? 'text-rose-600' : 'text-slate-900'}`}>
                {fmt(m ? m.t : NaN)}°C <span className="text-slate-400">/</span> {fmt(m ? m.h : NaN)}%
              </div>
              <div className="font-mono text-[10px] text-slate-500">
                Td {fmt(m ? m.td : NaN)}°C • AH {fmt(m ? m.ah : NaN)} g/m³ • MKT 24h {fmt(n.mkt ?? NaN, 2)}°C
              </div>
              <div className="font-mono text-[10px] text-slate-500">
                Ngưỡng {n.tMin}–{n.tMax}°C, {n.hMin}–{n.hMax}%{n.vuotNguong && <b className="ml-1 text-rose-600">VƯỢT NGƯỠNG</b>}
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                <span>{m ? `Đo lúc ${gioCua(m.thoiGian)}` : '—'}</span>
                {n.giayImLang != null && <span>Nhận {n.giayImLang}s trước</span>}
              </div>
              {n.loiCamBien && (
                <div className="mt-1.5 flex items-center gap-1 rounded bg-rose-50 px-1.5 py-1 text-[10px] font-semibold text-rose-700">
                  <AlertTriangle className="h-3 w-3" /> Nghi lỗi cảm biến (Td &gt; T hoặc AH nhảy bất thường)
                </div>
              )}
              {n.heartbeat && (
                <div className="mt-1.5 grid grid-cols-2 gap-x-2 rounded bg-slate-50 px-1.5 py-1 font-mono text-[10px] text-slate-600">
                  <span>RSSI {n.heartbeat.rssi ?? '--'} dBm</span>
                  <span>RAM trống {n.heartbeat.heap != null ? Math.round(n.heartbeat.heap / 1024) : '--'} KB</span>
                  <span className={n.heartbeat.ton ? 'font-bold text-amber-700' : ''}>Chờ gửi {n.heartbeat.ton ?? '--'}</span>
                  <span className={n.heartbeat.ghiDe ? 'font-bold text-rose-600' : ''}>Mất do đầy {n.heartbeat.ghiDe ?? '--'}</span>
                  <span className="col-span-2">Chạy liên tục {n.heartbeat.uptime != null ? thoiLuong(n.heartbeat.uptime) : '--'}</span>
                  {n.heartbeat.ip && (
                    <a
                      href={`http://${n.heartbeat.ip}/`}
                      target="_blank"
                      rel="noreferrer"
                      className="col-span-2 flex items-center gap-1 text-sky-700 hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" /> Trang thiết bị {n.heartbeat.ip}
                    </a>
                  )}
                </div>
              )}
              {!n.coApiKey && (
                <div className="mt-1.5 flex items-center gap-1 rounded bg-amber-50 px-1.5 py-1 text-[10px] text-amber-800">
                  <KeyRound className="h-3 w-3" /> Chưa đặt API key — ai trong LAN cũng gửi giả được
                </div>
              )}
            </div>
          );
        })}

        <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-[10px] text-slate-600">
          <div className="mb-1 font-bold text-slate-700">Cấu hình ESP32 (giữ BOOT 3s):</div>
          URL API: <code className="font-mono">http://&lt;IP máy chạy server&gt;:1100/aiot/do-moi-truong</code>
        </div>
      </div>
    </aside>
  );
};
