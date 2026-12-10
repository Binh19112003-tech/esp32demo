import React, { useMemo, useState } from 'react';
import { Bot, Search, Sparkles, TrendingUp } from 'lucide-react';
import { EspNodeId, EspNodeState, PiDatabaseRecord } from '../../types/simulation';

interface HisMonitorViewProps {
  nodes: EspNodeState[];
  dbRecords: PiDatabaseRecord[];
}

function SvgLineChart({
  values,
  labels,
  color,
  unit,
  title,
}: {
  values: number[];
  labels: string[];
  color: string;
  unit: string;
  title: string;
}) {
  const width = 560;
  const height = 115;
  const padL = 38;
  const padR = 14;
  const padT = 14;
  const padB = 22;

  const data = values.length > 0 ? values : [0];
  const minVal = Math.min(...data) - 0.5;
  const maxVal = Math.max(...data) + 0.5;
  const span = Math.max(1, maxVal - minVal);

  const pts = data.map((v, i) => {
    const x =
      data.length === 1
        ? padL + (width - padL - padR) / 2
        : padL + (i / (data.length - 1)) * (width - padL - padR);
    const y = padT + (1 - (v - minVal) / span) * (height - padT - padB);
    return { x, y, v, label: labels[i] ?? '' };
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

        {/* Line */}
        {pts.length > 1 && (
          <polyline fill="none" stroke={color} strokeWidth="2" points={polyline} />
        )}

        {/* Dots */}
        {pts.map((p, idx) => (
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

export const HisMonitorView: React.FC<HisMonitorViewProps> = ({ nodes, dbRecords }) => {
  const [selectedId, setSelectedId] = useState<EspNodeId>('esp-1');
  const [granularity, setGranularity] = useState<'Giây' | 'Phút' | 'Giờ'>('Giây');

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? nodes[0];

  const nodeRecords = useMemo(() => {
    return dbRecords.filter((r) => r.nodeId === selectedId);
  }, [dbRecords, selectedId]);

  const chartPoints = useMemo(() => {
    const ordered = [...nodeRecords].reverse().slice(-24);
    if (ordered.length === 0) {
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
  }, [nodeRecords, selectedNode]);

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
                  const latest = dbRecords.find((r) => r.nodeId === n.id);
                  const active = n.id === selectedId;
                  const outOfRange =
                    n.currentTemp < n.tempRange[0] ||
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
                            label: `Offline (Flash: ${n.flashQueue.length})`,
                            cls: 'bg-rose-50 text-rose-700 border-rose-200',
                          };

                  const healthBadge = n.physicsAlert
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
                          {n.currentTemp.toFixed(1)} °C
                        </div>
                        <div className="text-[11px] text-slate-600">{n.currentRh.toFixed(1)} %</div>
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
                        {latest ? `${todayStr} ${latest.receivedAt}` : 'Đang chờ...'}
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

            {/* Integrated Gemini AI: Alerts, Trend Prediction & CAPA */}
            <GeminiAiDashboardCard selectedNode={selectedNode} allNodes={nodes} nodeRecords={nodeRecords} />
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
                  <div className="ml-1 flex rounded border border-slate-200">
                    {(['Giây', 'Phút', 'Giờ'] as const).map((g) => (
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

              <div className="space-y-2">
                <SvgLineChart
                  values={chartPoints.temps}
                  labels={chartPoints.labels}
                  color="#2563EB"
                  unit="°C"
                  title="Nhiệt độ (°C)"
                />
                <SvgLineChart
                  values={chartPoints.rhs}
                  labels={chartPoints.labels}
                  color="#10B981"
                  unit="%"
                  title="Độ ẩm (%)"
                />
              </div>
            </div>

            {/* LỊCH SỬ ĐO */}
            <div className="flex max-h-52 flex-col rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-700">
                  LỊCH SỬ ĐO - {selectedNode.maNode}
                </span>
                <span className="text-[11px] text-slate-400">{nodeRecords.length} bản ghi</span>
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
                            {todayStr} {r.receivedAt}
                          </td>
                          <td className="px-2 py-1.5 text-slate-800">{r.avgTemp.toFixed(1)} °C</td>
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
