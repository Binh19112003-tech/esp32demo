import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Search, Sparkles, TrendingUp } from 'lucide-react';
import { EspNodeId, EspNodeState, PiDatabaseRecord, tonCua } from '../../types/simulation';
import { ApiHistory, Buoc, getJson, POLL_MS, toRecord } from '../../live/useLiveData';
import { fmt } from '../../utils/physics';
import { DaySummaryPanel } from './DaySummaryPanel';

interface HisMonitorViewProps {
  nodes: EspNodeState[];
  dbRecords: PiDatabaseRecord[];
  live?: boolean;
}

type DoMin = 'Tự động' | 'Giây' | 'Phút' | 'Giờ' | 'Ngày' | 'Tháng';
const BUOC: Record<DoMin, string> = { 'Tự động': 'auto', Giây: '1', Phút: '60', Giờ: '3600', Ngày: 'ngay', Tháng: 'thang' };
const DO_MIN_LIVE: DoMin[] = ['Tự động', 'Giây', 'Phút', 'Giờ', 'Ngày', 'Tháng'];
const DO_MIN_SIM: DoMin[] = ['Giây', 'Phút', 'Giờ'];   // mô phỏng: nút chỉ để minh hoạ
const homNay = () => new Date().toLocaleDateString('sv-SE');   // YYYY-MM-DD theo giờ máy
// Lùi n ngày trên chuỗi YYYY-MM-DD (tính theo UTC nên không lệch múi giờ)
const truNgay = (ngay: string, n: number) =>
  new Date(Date.parse(`${ngay}T00:00:00Z`) - n * 86400_000).toISOString().slice(0, 10);

function tenBuoc(b: Buoc): string {
  if (b === 'ngay') return 'ngày';
  if (b === 'thang') return 'tháng';
  if (b === 1) return 'từng bản ghi';
  return b < 3600 ? `${b / 60} phút` : `${b / 3600} giờ`;
}

// Live: lịch sử 1 node theo mức gộp + khoảng ngày (giờ VN, server quy đổi), hỏi lại mỗi 5 s (mới nhất trước)
function useLichSu(enabled: boolean, node: EspNodeState | undefined, doMin: DoMin, tuNgay: string, denNgay: string) {
  const [rows, setRows] = useState<PiDatabaseRecord[]>([]);
  const [buoc, setBuoc] = useState<Buoc | null>(null);
  const [catBot, setCatBot] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const maNode = node?.maNode;
  useEffect(() => {
    if (!enabled || !node || !maNode) return;
    let dung = false;
    const url = `/api/records?maNode=${encodeURIComponent(maNode)}&buoc=${BUOC[doMin]}&tuNgay=${tuNgay}&denNgay=${denNgay}`;
    const hoi = () =>
      getJson<ApiHistory>(url)
        .then((r) => {
          if (dung) return;
          setRows(r.rows.map((x) => toRecord(x, node.id, node.zone)));
          setBuoc(r.buoc);
          setCatBot(r.catBot);
          setLoi(null);
        })
        .catch((e) => !dung && setLoi(String(e.message ?? e)));
    hoi();
    const id = setInterval(hoi, POLL_MS);
    return () => {
      dung = true;
      clearInterval(id);
    };
  }, [enabled, maNode, doMin, tuNgay, denNgay]);   // node.id/zone đi theo maNode
  return { rows, buoc, catBot, loi };
}

function SvgLineChart({
  values,
  labels,
  color,
  unit,
  title,
  range,
}: {
  values: number[];
  labels: string[];
  color: string;
  unit: string;
  title: string;
  range?: [number, number];   // ngưỡng cảnh báo [min, max] -> 2 đường nét đứt
}) {
  const width = 560;
  const height = 115;
  const padL = 38;
  const padR = 14;
  const padT = 14;
  const padB = 22;

  if (values.length === 0) {
    return (
      <div className="rounded border border-slate-200 bg-white p-2">
        <div className="mb-1 text-[11px] font-semibold text-slate-700">{title}</div>
        <div className="flex h-[115px] items-center justify-center text-[11px] text-slate-400">Chưa có dữ liệu trong khoảng này</div>
      </div>
    );
  }
  const data = values;
  const tamNhin = range ? [...data, ...range] : data;   // trục Y luôn chứa cả 2 ngưỡng
  const minVal = Math.min(...tamNhin) - 0.5;
  const maxVal = Math.max(...tamNhin) + 0.5;
  const span = Math.max(1, maxVal - minVal);
  const yCua = (v: number) => padT + (1 - (v - minVal) / span) * (height - padT - padB);

  const pts = data.map((v, i) => {
    const x =
      data.length === 1
        ? padL + (width - padL - padR) / 2
        : padL + (i / (data.length - 1)) * (width - padL - padR);
    return { x, y: yCua(v), v, label: labels[i] ?? '' };
  });

  const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="rounded border border-slate-200 bg-white p-2">
      <div className="mb-1 text-[11px] font-semibold text-slate-700">{title}</div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[115px] w-full">
        {/* Horizontal grid lines */}
        {[0, 0.5, 1].map((ratio, idx) => {
          const y = padT + ratio * (height - padT - padB);
          const val = (maxVal - ratio * span).toFixed(1);
          return (
            <g key={idx}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
              <text x={4} y={y + 3} fontSize="9" fill="#64748B">
                {val}
              </text>
            </g>
          );
        })}

        {/* Ngưỡng cảnh báo */}
        {range?.map((v, idx) => (
          <g key={`nguong-${idx}`}>
            <line x1={padL} y1={yCua(v)} x2={width - padR} y2={yCua(v)} stroke="#DC2626" strokeWidth="1.2" strokeDasharray="5 4" />
            <text x={width - padR} y={yCua(v) - 3} fontSize="9" fill="#DC2626" textAnchor="end">
              {`${idx === 0 ? 'Min' : 'Max'} ${v}${unit}`}
            </text>
          </g>
        ))}

        {/* Line */}
        {pts.length > 1 && (
          <polyline fill="none" stroke={color} strokeWidth="2" points={polyline} />
        )}

        {/* Dots (bỏ khi nhiều điểm, SVG nặng và rối) */}
        {pts.length <= 60 && pts.map((p, idx) => (
          <g key={idx}>
            <circle cx={p.x} cy={p.y} r="3" fill="#FFFFFF" stroke={color} strokeWidth="1.8" />
            <title>{`${p.label}: ${p.v}${unit}`}</title>
          </g>
        ))}

        {/* X labels (first, mid, last) */}
        {pts.length > 0 && (
          <>
            <text x={padL} y={height - 5} fontSize="9" fill="#64748B">
              {pts[0].label}
            </text>
            {pts.length > 2 && (
              <text
                x={width - padR}
                y={height - 5}
                fontSize="9"
                fill="#64748B"
                textAnchor="end"
              >
                {pts[pts.length - 1].label}
              </text>
            )}
          </>
        )}
      </svg>
    </div>
  );
}

export const HisMonitorView: React.FC<HisMonitorViewProps> = ({ nodes, dbRecords, live = false }) => {
  const [selectedId, setSelectedId] = useState<EspNodeId>('esp-1');
  const [granularity, setGranularity] = useState<DoMin>(live ? 'Tự động' : 'Giây');
  const [tuNgay, setTuNgay] = useState(homNay);
  const [denNgay, setDenNgay] = useState(homNay);
  const [daChonNgay, setDaChonNgay] = useState(false);   // người dùng đã tự chọn khoảng ngày

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? nodes[0];
  const lichSu = useLichSu(live, selectedNode, granularity, tuNgay, denNgay);

  // Live: mở ra là thấy ngay ngày có dữ liệu gần nhất của node (server báo ngayCuoi)
  const ngayCuoi = selectedNode?.ngayCuoi ?? null;
  const ngayDau = selectedNode?.ngayDau ?? null;
  useEffect(() => setDaChonNgay(false), [selectedId]);
  useEffect(() => {
    if (live && !daChonNgay && ngayCuoi) {
      setTuNgay(ngayCuoi);
      setDenNgay(ngayCuoi);
    }
  }, [live, daChonNgay, ngayCuoi]);
  const chonKhoang = (tu: string, den: string) => {
    setDaChonNgay(true);
    setTuNgay(tu);
    setDenNgay(den);
  };
  const moc = ngayCuoi ?? homNay();   // các nút 7/30 ngày tính lùi từ ngày có dữ liệu gần nhất
  const nutNhanh: [string, string, string][] = [
    ['Mới nhất', moc, moc],
    ['Hôm nay', homNay(), homNay()],
    ['7 ngày', truNgay(moc, 6), moc],
    ['30 ngày', truNgay(moc, 29), moc],
    ...(ngayDau && ngayCuoi ? [['Toàn bộ', ngayDau, ngayCuoi] as [string, string, string]] : []),
  ];

  const nodeRecords = useMemo(() => {
    return live ? lichSu.rows : dbRecords.filter((r) => r.nodeId === selectedId);
  }, [live, lichSu.rows, dbRecords, selectedId]);

  const chartPoints = useMemo(() => {
    const ordered = live ? [...nodeRecords].reverse() : [...nodeRecords].reverse().slice(-24);
    if (ordered.length === 0) {
      if (live) return { temps: [], rhs: [], labels: [] };   // Live: không vẽ số giả
      return {
        temps: [selectedNode.currentTemp],
        rhs: [selectedNode.currentRh],
        labels: [new Date().toLocaleTimeString('vi-VN', { hour12: false })],
      };
    }
    return {
      temps: ordered.map((r) => r.avgTemp),
      rhs: ordered.map((r) => r.avgRh),
      labels: ordered.map((r) => r.receivedAt),
    };
  }, [nodeRecords, selectedNode, live]);

  const todayStr = new Date().toLocaleDateString('vi-VN');

  return (
    <div className="flex h-full overflow-hidden bg-[#F1F5F9] text-slate-800">
      {/* Left HIS Sidebar */}
      <div className="flex w-16 shrink-0 flex-col items-center border-r border-slate-200 bg-white py-3 text-[10px] font-medium text-slate-600">
        <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-xs font-extrabold text-white">
          BH
        </div>
        <div className="w-full border-r-2 border-sky-600 bg-sky-50 py-2.5 text-center font-bold text-sky-700">
          AIOT
        </div>
      </div>

      {/* Main HIS Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* HIS Browser Tab */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2">
          <div className="flex items-center gap-2">
            <span className="rounded-t border border-b-0 border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
              Nhiệt độ - Độ ẩm
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              192.168.1.212:1004/his/aiot/nhiet-do-do-am
            </span>
          </div>
        </div>

        {/* HIS Split Grid: Left NODE table (3x ESP32), Right Charts + History */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 lg:grid-cols-12">
          {/* Left: NODE Table */}
          <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-3 lg:col-span-5">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase text-slate-700">
                  TRẠNG THÁI 3 NODE ESP32
                </span>
                <div className="text-[10px] text-slate-400">
                  Chọn một node để xem biểu đồ &amp; lịch sử đo
                </div>
              </div>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {nodes.filter((n) => n.activeRoute !== 'offline').length}/{nodes.length} Online
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                <tr>
                  <th className="px-2 py-1.5">Node / Khu vực</th>
                  <th className="px-2 py-1.5">Nhiệt độ / Ẩm</th>
                  <th className="px-2 py-1.5">Trạng thái</th>
                  <th className="px-2 py-1.5">Lần gửi cuối</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {nodes.map((n) => {
                  const latest = live ? undefined : dbRecords.find((r) => r.nodeId === n.id);
                  const lanCuoi = live
                    ? n.lastAckTime
                      ? new Date(n.lastAckTime).toLocaleString('vi-VN', { hour12: false })
                      : 'Chưa có dữ liệu'
                    : latest
                      ? `${todayStr} ${latest.receivedAt}`
                      : 'Đang chờ...';
                  const active = n.id === selectedId;
                  const outOfRange = live
                    ? n.softWarning   // Live: cờ vượt ngưỡng do server tính
                    : n.currentTemp < n.tempRange[0] ||
                    n.currentTemp > n.tempRange[1] ||
                    n.currentRh < n.rhRange[0] ||
                    n.currentRh > n.rhRange[1];

                  const routeBadge =
                    n.activeRoute === 'direct'
                      ? { label: 'Online (LAN)', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                      : n.activeRoute.startsWith('mesh:')
                        ? {
                            label: `Mesh → ${n.activeRoute.replace('mesh:esp-', 'ESP0')}`,
                            cls: 'bg-amber-50 text-amber-700 border-amber-200',
                          }
                        : {
                            label: `Offline (Flash: ${tonCua(n)})`,
                            cls: 'bg-rose-50 text-rose-700 border-rose-200',
                          };

                  const healthBadge = live && n.alarmConfirmed
                    ? { label: 'BÁO ĐỘNG', cls: 'bg-red-600 font-bold text-white' }   // firmware báo động (Eq. 5)
                    : n.physicsAlert
                    ? { label: 'Lỗi vật lý', cls: 'bg-rose-100 text-rose-800' }
                    : n.faultMode === 'heater_stuck'
                      ? { label: 'Kẹt Heater', cls: 'bg-rose-100 text-rose-800' }
                      : n.faultMode === 'cross_check_drift'
                        ? { label: 'Lệch cảm biến', cls: 'bg-amber-100 text-amber-800' }
                        : n.heaterTesting
                          ? { label: 'Test Heater', cls: 'bg-sky-100 text-sky-800' }
                          : n.buzzerActive || outOfRange
                            ? { label: 'Vượt ngưỡng', cls: 'bg-orange-100 text-orange-800' }
                            : { label: 'Bình thường', cls: 'bg-slate-100 text-slate-600' };

                  return (
                    <tr
                      key={n.id}
                      onClick={() => setSelectedId(n.id)}
                      className={`cursor-pointer align-top ${
                        active ? 'bg-sky-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-2 py-2">
                        <div className="font-bold text-sky-700">{n.maNode}</div>
                        <div className="text-[10px] text-slate-500">{n.zone}</div>
                        <div className="font-mono text-[9px] text-slate-400">{n.sensorModel}</div>
                      </td>
                      <td className="px-2 py-2 font-mono">
                        <div className={outOfRange ? 'font-bold text-rose-600' : 'text-slate-800'}>
                          {fmt(n.currentTemp)} °C
                        </div>
                        <div className="text-[11px] text-slate-600">{fmt(n.currentRh)} %</div>
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-col gap-1">
                          <span
                            className={`inline-block w-fit rounded border px-1.5 py-0.5 text-[10px] font-semibold ${routeBadge.cls}`}
                          >
                            {routeBadge.label}
                          </span>
                          <span
                            className={`inline-block w-fit rounded px-1.5 py-0.5 text-[10px] font-medium ${healthBadge.cls}`}
                          >
                            {healthBadge.label}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-2 font-mono text-[10px] text-slate-500">
                        {lanCuoi}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Status Legend */}
            <div className="mt-3 rounded border border-slate-100 bg-slate-50 p-2 text-[10px] text-slate-600">
              <div className="mb-1 font-semibold text-slate-700">Chú thích trạng thái ESP32:</div>
              <ul className="space-y-0.5">
                <li>
                  <span className="font-semibold text-emerald-700">Online (LAN):</span> Gửi dữ liệu trực tiếp về Server Doanh Nghiệp (VM).
                </li>
                <li>
                  <span className="font-semibold text-amber-700">Mesh → ESP0x:</span> Mất Wi-Fi/LAN, chuyển tiếp qua node lân cận.
                </li>
                <li>
                  <span className="font-semibold text-rose-700">Offline (Flash: N):</span> Mất kết nối hoàn toàn, đang đệm N bản ghi vào Flash.
                </li>
                <li>
                  <span className="font-semibold text-orange-700">Vượt ngưỡng / Lỗi:</span> Nhiệt độ hoặc độ ẩm ngoài chuẩn GSP hoặc lỗi cảm biến.
                </li>
              </ul>
            </div>

            {/* Live: các ngày có dữ liệu + độ đầy đủ; bấm 1 ngày để xem trên biểu đồ */}
            {live && selectedNode && (
              <DaySummaryPanel
                maNode={selectedNode.maNode}
                ngayDangXem={tuNgay === denNgay ? tuNgay : null}
                onChonNgay={(ngay) => chonKhoang(ngay, ngay)}
              />
            )}

            {/* Integrated Gemini AI: Alerts, Trend Prediction & CAPA (ẩn ở Live: đang gọi Gemini cloud) */}
            {!live && (
              <GeminiAiDashboardCard selectedNode={selectedNode} allNodes={nodes} nodeRecords={nodeRecords} />
            )}
          </div>

          {/* Right: BIỂU ĐỒ + LỊCH SỬ ĐO */}
          <div className="flex flex-col gap-3 lg:col-span-7">
            {/* BIỂU ĐỒ */}
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-slate-700">
                  BIỂU ĐỒ - {selectedNode.maNode}
                </span>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {live ? (
                    <>
                      <label className="flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                        Từ ngày:
                        <input type="date" value={tuNgay} max={denNgay} onChange={(e) => e.target.value && chonKhoang(e.target.value, denNgay)} className="bg-transparent outline-none" />
                      </label>
                      <label className="flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                        Đến ngày:
                        <input type="date" value={denNgay} min={tuNgay} onChange={(e) => e.target.value && chonKhoang(tuNgay, e.target.value)} className="bg-transparent outline-none" />
                      </label>
                    </>
                  ) : (
                    <>
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                        Từ ngày: {todayStr}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                        Đến ngày: {todayStr}
                      </span>
                      <button className="flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-slate-700 hover:bg-slate-50">
                        <Search className="h-3 w-3" />
                        Tìm kiếm
                      </button>
                    </>
                  )}
                  <div className="ml-1 flex rounded border border-slate-200">
                    {(live ? DO_MIN_LIVE : DO_MIN_SIM).map((g) => (
                      <button
                        key={g}
                        onClick={() => setGranularity(g)}
                        className={`px-2 py-0.5 font-semibold ${
                          granularity === g ? 'bg-sky-600 text-white' : 'text-slate-600'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {live && (
                <div className="mb-2 flex flex-wrap items-center gap-1 text-[10px]">
                  {nutNhanh.map(([nhan, tu, den]) => (
                    <button
                      key={nhan}
                      onClick={() => chonKhoang(tu, den)}
                      className={`rounded border px-1.5 py-0.5 font-semibold ${
                        tuNgay === tu && denNgay === den
                          ? 'border-sky-600 bg-sky-50 text-sky-700'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {nhan}
                    </button>
                  ))}
                  {ngayDau && ngayCuoi && (
                    <span className="ml-1 text-slate-400">
                      Dữ liệu có từ {ngayDau} đến {ngayCuoi}
                    </span>
                  )}
                  {lichSu.buoc !== null && (
                    <span className="ml-auto text-slate-500">
                      Gộp: <b>{tenBuoc(lichSu.buoc)}</b>
                      {granularity === 'Tự động' && ' (server tự chọn)'}
                    </span>
                  )}
                  {lichSu.catBot && (
                    <span className="w-full text-amber-700">
                      Khoảng quá dài cho mức gộp này, phần cũ bị cắt. Chọn "Tự động" hoặc mức gộp lớn hơn.
                    </span>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <SvgLineChart
                  values={chartPoints.temps}
                  labels={chartPoints.labels}
                  color="#2563EB"
                  unit="°C"
                  title="Nhiệt độ (°C)"
                  range={selectedNode.tempRange}
                />
                <SvgLineChart
                  values={chartPoints.rhs}
                  labels={chartPoints.labels}
                  color="#10B981"
                  unit="%"
                  title="Độ ẩm (%)"
                  range={selectedNode.rhRange}
                />
              </div>
            </div>

            {/* LỊCH SỬ ĐO */}
            <div className="flex max-h-52 flex-col rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-700">
                  LỊCH SỬ ĐO - {selectedNode.maNode}
                </span>
                <span className={`text-[11px] ${lichSu.loi && live ? 'text-rose-600' : 'text-slate-400'}`}>
                  {live && lichSu.loi
                    ? lichSu.loi
                    : live && lichSu.buoc !== null && lichSu.buoc !== 1
                      ? `${nodeRecords.length} nhóm (TB/min/max theo ${tenBuoc(lichSu.buoc)})`
                      : `${nodeRecords.length} bản ghi`}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                    <tr>
                      <th className="px-2 py-1.5">Thời gian</th>
                      <th className="px-2 py-1.5">Nhiệt độ</th>
                      <th className="px-2 py-1.5">Độ ẩm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {nodeRecords.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-6 text-center font-sans text-slate-400">
                          Đang chờ dữ liệu từ {selectedNode.maNode}...
                        </td>
                      </tr>
                    ) : (
                      nodeRecords.map((r, idx) => (
                        <tr key={`${r.id}-his-${idx}`} className="hover:bg-slate-50">
                          <td className="px-2 py-1.5 text-slate-600">
                            {live ? r.thoiGianApi : `${todayStr} ${r.receivedAt}`}
                            {live && r.routeLabel.startsWith('Gửi bù') && (
                              <span className="ml-1 rounded bg-amber-100 px-1 font-sans text-[9px] text-amber-800">gửi bù</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-slate-800">
                            {r.avgTemp.toFixed(1)} °C
                            {live && r.maxTemp > r.minTemp && (
                              <span className="ml-1 text-[10px] text-slate-400">
                                ({r.minTemp.toFixed(1)}–{r.maxTemp.toFixed(1)})
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-slate-800">{r.avgRh.toFixed(1)} %</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

function GeminiAiDashboardCard({
  selectedNode,
  allNodes,
  nodeRecords,
}: {
  selectedNode: EspNodeState;
  allNodes: EspNodeState[];
  nodeRecords: PiDatabaseRecord[];
}) {
  const [apiKey, setApiKey] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [geminiReply, setGeminiReply] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const analysis = useMemo(() => {
    // 1. Trend calculation (dT/dt from latest records)
    const recent = nodeRecords.slice(0, 6).reverse();
    let slopePerStep = 0;
    if (recent.length >= 2) {
      const first = recent[0].avgTemp;
      const last = recent[recent.length - 1].avgTemp;
      slopePerStep = (last - first) / (recent.length - 1);
    }
    const predictedTemp = Number((selectedNode.currentTemp + slopePerStep * 3).toFixed(2));
    const upper = selectedNode.tempRange[1];
    const lower = selectedNode.tempRange[0];

    // 2. Severity & Diagnostic
    let level: 'normal' | 'warn' | 'critical' = 'normal';
    let headline = `${selectedNode.maNode} hoạt động ổn định trong ngưỡng GSP (${lower}–${upper}°C).`;
    let prediction =
      Math.abs(slopePerStep) < 0.08
        ? `Xu hướng phẳng (${slopePerStep >= 0 ? '+' : ''}${slopePerStep.toFixed(2)}°C/bước) → Dự báo 3 bước tới: ~${predictedTemp}°C (An toàn).`
        : slopePerStep > 0
          ? `Nhiệt độ đang tăng (+${slopePerStep.toFixed(2)}°C/bước) → Dự báo đạt ~${predictedTemp}°C.${
              predictedTemp > upper ? ' Có nguy cơ vượt ngưỡng trên!' : ''
            }`
          : `Nhiệt độ đang giảm (${slopePerStep.toFixed(2)}°C/bước) → Dự báo hồi về ~${predictedTemp}°C.`;

    const capa: string[] = [];

    if (!selectedNode.powerOn) {
      level = 'critical';
      headline = `${selectedNode.maNode} mất nguồn! LittleFS đang bảo toàn ${selectedNode.flashQueue.length} bản ghi (Ton).`;
      prediction = 'Không có dữ liệu đo mới cho tới khi cấp nguồn lại.';
      capa.push('Kiểm tra nguồn DC / pin dự phòng UPS của Node.');
      capa.push('Khi có điện lại, xác nhận hệ thống tự đẩy bù hết Ton về 0.');
    } else if (selectedNode.physicsAlert || selectedNode.faultMode !== 'none') {
      level = 'critical';
      headline = `Phát hiện bất thường phần cứng/cảm biến tại ${selectedNode.maNode} (${selectedNode.faultMode}).`;
      capa.push('Kiểm tra dây I2C, đầu dò SHT31/SHT4x hoặc chạy Heater Self-test.');
      capa.push('Đối chiếu chéo với Node lân cận trước khi xuất báo cáo GSP.');
    } else if (selectedNode.alarmConfirmed) {
      level = 'critical';
      headline = `CẢNH BÁO THẬT: ${selectedNode.maNode} vượt ngưỡng liên tục (${selectedNode.currentTemp.toFixed(1)}°C)!`;
      capa.push('Kiểm tra ngay cửa tủ, gioăng cao su và block làm lạnh / điều hòa.');
      capa.push('Di chuyển thuốc nhạy cảm sang tủ dự phòng nếu nhiệt không giảm sau 10 phút.');
      capa.push('Ghi nhận nguyên nhân & hành động vào biên bản CAPA GSP.');
    } else if (selectedNode.doorOpen || selectedNode.softWarning) {
      level = 'warn';
      headline = `${selectedNode.maNode} đang mở cửa / biến động tạm thời (${selectedNode.currentTemp.toFixed(1)}°C).`;
      prediction = `Bộ lọc độ trễ đang giữ (${selectedNode.excursionSeconds}s), chưa phát báo động giả.`;
      capa.push('Nhắc nhân viên đóng kín cửa tủ sau khi lấy thuốc (khuyến nghị < 2 phút).');
      capa.push('Nếu cửa đã đóng mà nhiệt vẫn tăng, kiểm tra nguồn lạnh.');
    } else if (selectedNode.activeRoute === 'offline' || selectedNode.flashQueue.length > 0) {
      level = 'warn';
      headline = `${selectedNode.maNode} đang đệm Flash (Ton = ${selectedNode.flashQueue.length} bản ghi).`;
      capa.push('Kiểm tra kết nối Wi-Fi / Router khu vực.');
      capa.push('Theo dõi tiến trình Backfill tự động khi mạng khôi phục.');
    } else {
      capa.push('Duy trì lịch hiệu chuẩn định kỳ và theo dõi MKT.');
    }

    const offlineCount = allNodes.filter((n) => n.activeRoute === 'offline').length;
    if (offlineCount > 0 && level === 'normal') {
      level = 'warn';
      capa.push(`Lưu ý: Toàn hệ thống đang có ${offlineCount}/3 node mất kết nối LAN.`);
    }

    return { level, headline, prediction, capa };
  }, [selectedNode, allNodes, nodeRecords]);

  const handleAskGemini = async () => {
    setLoading(true);
    const contextPrompt = `Bạn là trợ lý AI chuyên gia GSP Dược phẩm trên hệ thống HIS.
Hãy tóm tắt ngắn gọn tình trạng và đề xuất CAPA (3 gạch đầu dòng) bằng tiếng Việt cho:
- Node: ${selectedNode.maNode} (${selectedNode.zone})
- Nhiệt độ: ${selectedNode.currentTemp.toFixed(2)}°C (Ngưỡng ${selectedNode.tempRange[0]}–${selectedNode.tempRange[1]}°C), Độ ẩm: ${selectedNode.currentRh.toFixed(1)}%
- Cửa: ${selectedNode.doorOpen ? 'Đang mở' : 'Đóng'}, Vượt ngưỡng liên tục: ${selectedNode.excursionSeconds}s
- Mạng: ${selectedNode.activeRoute}, Hàng đợi Flash (Ton): ${selectedNode.flashQueue.length}
- Cảnh báo: ${analysis.headline}`;

    if (!apiKey.trim()) {
      setTimeout(() => {
        setGeminiReply(
          `[Gemini Simulation] ${analysis.headline} ${analysis.prediction} Khuyến nghị CAPA: ${analysis.capa.join(' ')}`
        );
        setLoading(false);
      }, 350);
      return;
    }

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          apiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: contextPrompt }] }],
          }),
        }
      );
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      setGeminiReply(text || 'Không nhận được phản hồi từ Gemini API (kiểm tra lại API Key).');
    } catch {
      setGeminiReply('Lỗi kết nối Gemini API — đã chuyển về phân tích cục bộ.');
    } finally {
      setLoading(false);
    }
  };

  const borderCls =
    analysis.level === 'critical'
      ? 'border-red-300 bg-red-50/70'
      : analysis.level === 'warn'
        ? 'border-amber-300 bg-amber-50/70'
        : 'border-indigo-200 bg-indigo-50/50';

  return (
    <div className={`mt-3 rounded-lg border p-2.5 text-[11px] ${borderCls}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-extrabold text-slate-800">
          <Bot className="h-3.5 w-3.5 text-indigo-600" />
          <span>Edge ML (EWMA) &amp; Local LLM (CAPA)</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowKeyInput((v) => !v)}
            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[9px] font-semibold text-slate-600 hover:bg-slate-50"
          >
            {showKeyInput ? 'Ẩn Key' : 'API Key'}
          </button>
          <button
            onClick={handleAskGemini}
            disabled={loading}
            className="flex items-center gap-1 rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Sparkles className="h-3 w-3" />
            {loading ? 'Đang phân tích...' : 'Tóm tắt CAPA'}
          </button>
        </div>
      </div>

      {showKeyInput && (
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Tùy chọn: Nhập Gemini API Key (để trống = chạy mô phỏng nhẹ)"
          className="mb-2 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[10px] text-slate-700 outline-none focus:border-indigo-500"
        />
      )}

      <div className="space-y-1 text-[10px] leading-relaxed text-slate-700">
        <div className="font-bold text-slate-900">{analysis.headline}</div>
        <div
          className={`inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
            selectedNode.dewPoint > selectedNode.currentTemp
              ? 'bg-red-100 text-red-700'
              : 'bg-white/80 text-slate-600'
          }`}
        >
          Td: {selectedNode.dewPoint.toFixed(1)}°C {selectedNode.dewPoint > selectedNode.currentTemp ? '>' : '≤'} T:{' '}
          {selectedNode.currentTemp.toFixed(1)}°C • AH: {selectedNode.absHumidity.toFixed(1)} g/m³
        </div>
        <div className="flex items-start gap-1 text-slate-600">
          <TrendingUp className="mt-0.5 h-3 w-3 shrink-0 text-indigo-600" />
          <span>{analysis.prediction}</span>
        </div>
        <div className="pt-0.5">
          <span className="font-semibold text-slate-800">Phương hướng &amp; CAPA:</span>
          <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-slate-600">
            {analysis.capa.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
        {geminiReply && (
          <div className="mt-1.5 rounded border border-indigo-200 bg-white p-2 text-[10px] text-slate-800">
            <span className="font-bold text-indigo-700">LLM CAPA: </span>
            {geminiReply}
          </div>
        )}
      </div>
    </div>
  );
}
