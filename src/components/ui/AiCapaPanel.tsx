/// <reference types="vite/client" />
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  KeyRound,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  EspNodeState,
  PiDatabaseRecord,
  SystemLog,
} from '../../types/simulation';
import { calcMKT } from '../../utils/gspReport';

interface AiCapaPanelProps {
  nodes: EspNodeState[];
  piOnline: boolean;
  dbRecords: PiDatabaseRecord[];
  logs: SystemLog[];
  crossCheckAlert: string | null;
  onRecordAudit: (action: string, target: string, detail: string) => void;
}

interface CapaResult {
  mode: 'gemini' | 'offline';
  latencyMs: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
  rootCause: string;
  predictiveWarning: string;
  capaActions: string[];
}

export const AiCapaPanel: React.FC<AiCapaPanelProps> = ({
  nodes,
  piOnline,
  dbRecords,
  logs,
  crossCheckAlert,
  onRecordAudit,
}) => {
  const envKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) ?? '';
  const [apiKey, setApiKey] = useState<string>(
    () => localStorage.getItem('gemini_api_key') || envKey
  );
  const [loading, setLoading] = useState(false);
  const [capa, setCapa] = useState<CapaResult | null>(null);
  const [question, setQuestion] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const telemetryContext = useMemo(() => {
    const nodeSummaries = nodes.map((n) => {
      const nodeTemps = dbRecords.filter((r) => r.nodeId === n.id).map((r) => r.avgTemp);
      const mkt = calcMKT(nodeTemps.length > 0 ? nodeTemps : [n.currentTemp]);
      return {
        id: n.maNode,
        zone: n.zone,
        sensorModel: n.sensorModel,
        tempC: Number(n.currentTemp.toFixed(2)),
        rhPct: Number(n.currentRh.toFixed(1)),
        dewPointC: Number(n.dewPoint.toFixed(2)),
        mktC: mkt !== null ? Number(mkt.toFixed(2)) : Number(n.currentTemp.toFixed(2)),
        gspRange: `${n.tempRange[0]}-${n.tempRange[1]} C`,
        alarmConfirmed: n.alarmConfirmed,
        softWarning: n.softWarning,
        buzzerActive: n.buzzerActive,
        doorOpen: n.doorOpen,
        doorOpenedSec: n.doorOpenedSec,
        faultMode: n.faultMode,
        physicsAlert: n.physicsAlert,
        heaterTestResult: n.heaterTestResult,
        flashQueueTon: n.flashQueue.length,
        activeRoute: n.activeRoute,
        powerOn: n.powerOn,
      };
    });

    return {
      timestamp: new Date().toISOString(),
      piGatewayOnline: piOnline,
      totalDbRecords: dbRecords.length,
      crossCheckAlert,
      nodes: nodeSummaries,
      recentEvents: logs.slice(0, 8).map((l) => `[${l.time}] [${l.source}] ${l.message}`),
    };
  }, [nodes, piOnline, dbRecords, crossCheckAlert, logs]);

  const handleSaveKey = (val: string) => {
    setApiKey(val);
    localStorage.setItem('gemini_api_key', val.trim());
  };

  const runOfflineFallback = (startMs: number): CapaResult => {
    const faultNodes = nodes.filter((n) => n.faultMode !== 'none' || n.physicsAlert);
    const alarmNodes = nodes.filter((n) => n.alarmConfirmed || n.buzzerActive);
    const doorNodes = nodes.filter((n) => n.doorOpen);
    const offlineNodes = nodes.filter((n) => n.activeRoute === 'offline' || !n.powerOn);

    let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
    if (faultNodes.length > 0 || alarmNodes.length > 0) riskLevel = 'HIGH';
    else if (!piOnline || offlineNodes.length > 0 || crossCheckAlert || doorNodes.length > 0) {
      riskLevel = 'MEDIUM';
    }

    const summary =
      riskLevel === 'LOW'
        ? `Hệ thống ổn định (${nodes.length}/3 node online, ${dbRecords.length} bản ghi trên Gateway, chưa ghi nhận vượt ngưỡng WHO TRS 961).`
        : `Phát hiện ${alarmNodes.length} node cảnh báo vượt ngưỡng GSP, ${faultNodes.length} node lỗi cảm biến, ${doorNodes.length} tủ đang mở cửa, và ${offlineNodes.length} node đang lưu đệm LittleFS.`;

    const rootCause =
      faultNodes.length > 0
        ? `Cảm biến tại ${faultNodes.map((f) => `${f.maNode} (${f.faultMode})`).join(', ')} vi phạm ràng buộc điểm sương hoặc không phản ứng Heater Self-Test.`
        : doorNodes.length > 0 && alarmNodes.length === 0
        ? `Cửa tủ tại ${doorNodes.map((d) => d.maNode).join(', ')} đang mở (${doorNodes[0].doorOpenedSec}s); bộ lọc chống báo giả đang theo dõi hồi phục nhiệt.`
        : alarmNodes.length > 0
        ? `Nhiệt độ tại ${alarmNodes.map((a) => `${a.maNode}: ${a.currentTemp.toFixed(1)}°C`).join(', ')} vượt ngưỡng cho phép.`
        : !piOnline
        ? 'Raspberry Pi Gateway đang mất kết nối; các node đã tự động kích hoạt Store-and-Forward 12-byte trên LittleFS.'
        : 'Không phát hiện lỗi phần cứng; hệ thống hoạt động trong dải an toàn.';

    const predictiveWarning =
      alarmNodes.length > 0
        ? 'Cảnh báo: Xu hướng nhiệt độ có thể làm tăng MKT nếu không đóng cửa hoặc kiểm tra máy nén trong 15 phút tới.'
        : 'Dự báo 15–30 phút tới: Nhiệt độ ổn định, chưa có dấu hiệu trôi ngưỡng.';

    const capaActions = [
      faultNodes.length > 0
        ? `Chạy lại Heater Self-Test và kiểm tra dây I2C/thay cảm biến tại ${faultNodes.map((f) => f.maNode).join(', ')}.`
        : 'Duy trì chu kỳ lấy mẫu 10s và kiểm tra log định kỳ.',
      alarmNodes.length > 0 || doorNodes.length > 0
        ? 'Kiểm tra đóng kín cửa tủ thuốc, gioăng cao su và theo dõi độ dốc hồi phục dT/dt.'
        : 'Tiếp tục theo dõi MKT theo chuẩn WHO TRS 961 Annex 9.',
      !piOnline || offlineNodes.length > 0
        ? 'Kiểm tra nguồn/LAN tại Gateway và xác nhận đồng bộ bù (Backfill) đạt 100% khi có mạng lại.'
        : 'Xác nhận Heartbeat tất cả các node đều ở trạng thái bình thường.',
    ];

    return {
      mode: 'offline',
      latencyMs: Math.max(12, Math.round(performance.now() - startMs)),
      riskLevel,
      summary,
      rootCause,
      predictiveWarning,
      capaActions,
    };
  };

  const handleAnalyzeCapa = async () => {
    setLoading(true);
    setErrorMsg(null);
    const t0 = performance.now();

    const key = apiKey.trim();
    if (!key) {
      const res = runOfflineFallback(t0);
      setCapa(res);
      onRecordAudit('AI_CAPA_OFFLINE', 'local-analyzer', `Phân tích CAPA (Offline fallback): Risk=${res.riskLevel}`);
      setLoading(false);
      return;
    }

    try {
      const prompt = `Bạn là chuyên gia kiểm định GSP / WHO TRS 961 Annex 9 cho kho dược phẩm bệnh viện.
Hãy phân tích JSON telemetry thực tế dưới đây và trả về DUY NHẤT một JSON object hợp lệ (không bọc markdown) theo schema:
{
  "riskLevel": "LOW" | "MEDIUM" | "HIGH",
  "summary": "Tóm tắt ngắn gọn tình trạng 3 node & Gateway (tiếng Việt, 1-2 câu)",
  "rootCause": "Phân tích nguyên nhân gốc dựa trên lỗi cảm biến, vượt ngưỡng, mất mạng hoặc mở cửa (tiếng Việt)",
  "predictiveWarning": "Dự báo xu hướng 15-30 phút tới (tiếng Việt)",
  "capaActions": ["Hành động 1", "Hành động 2", "Hành động 3"]
}

Telemetry JSON:
${JSON.stringify(telemetryContext)}`;

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Gemini HTTP ${resp.status}: ${errText.slice(0, 140)}`);
      }

      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      const parsed = JSON.parse(rawText);

      const result: CapaResult = {
        mode: 'gemini',
        latencyMs: Math.round(performance.now() - t0),
        riskLevel: parsed.riskLevel ?? 'MEDIUM',
        summary: parsed.summary ?? '',
        rootCause: parsed.rootCause ?? '',
        predictiveWarning: parsed.predictiveWarning ?? '',
        capaActions: Array.isArray(parsed.capaActions) ? parsed.capaActions : [],
      };
      setCapa(result);
      onRecordAudit(
        'AI_CAPA_GEMINI',
        'gemini-2.5-flash',
        `Sinh báo cáo CAPA (${result.latencyMs} ms, Risk=${result.riskLevel}).`
      );
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Lỗi gọi Gemini API';
      setErrorMsg(`${msg} — Đã tự động chuyển sang bộ phân tích dự phòng nội bộ.`);
      setCapa(runOfflineFallback(t0));
    } finally {
      setLoading(false);
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;
    setQaLoading(true);
    setErrorMsg(null);

    const key = apiKey.trim();
    if (!key) {
      setQaAnswer(
        `[Chế độ mô phỏng nội bộ - chưa nhập Gemini API Key]\n` +
          `• Gateway: ${piOnline ? 'ONLINE' : 'OFFLINE'} | Tổng bản ghi DB: ${dbRecords.length}\n` +
          nodes
            .map(
              (n) =>
                `• ${n.maNode} (${n.zone}): ${n.currentTemp.toFixed(1)}°C, ${n.currentRh.toFixed(0)}% RH, Flash=${n.flashQueue.length}, Fault=${n.faultMode}, Door=${n.doorOpen ? 'OPEN' : 'CLOSED'}`
            )
            .join('\n')
      );
      setQaLoading(false);
      return;
    }

    try {
      const prompt = `Bạn là trợ lý AI của hệ thống giám sát nhiệt ẩm y tế HIS/GSP. Chỉ trả lời dựa trên JSON dữ liệu thực tế bên dưới, ngắn gọn, chính xác bằng tiếng Việt, không bịa số liệu.\n\nDữ liệu:\n${JSON.stringify(
        telemetryContext
      )}\n\nCâu hỏi: ${q}`;

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2 },
          }),
        }
      );

      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'Không có phản hồi.';
      setQaAnswer(text);
      onRecordAudit('AI_QA_GEMINI', 'gemini-2.5-flash', `Hỏi AI: "${q.slice(0, 60)}"`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi gọi Gemini API');
    } finally {
      setQaLoading(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-[#FAF5EC] p-5">
      {/* Header + API Key */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Trợ lý AI Phân tích Sự cố GSP & CAPA (Gemini 2.5 Flash)
            </h3>
            <p className="text-[11px] text-slate-500">
              Chỉ gửi bản tóm tắt telemetry ẩn danh (không PII); có chế độ dự phòng offline khi không có Key.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5">
            <KeyRound className="h-3.5 w-3.5 text-slate-500" />
            <input
              type="password"
              value={apiKey}
              onChange={(e) => handleSaveKey(e.target.value)}
              placeholder="Dán Gemini API Key (tùy chọn)..."
              className="w-56 bg-transparent text-xs text-slate-800 outline-none"
            />
          </div>
          <button
            onClick={handleAnalyzeCapa}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            <Bot className="h-4 w-4" />
            {loading ? 'Đang phân tích...' : 'Phân tích CAPA ngay'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Telemetry snapshot */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {telemetryContext.nodes.map((n) => (
          <div key={n.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">{n.id} • {n.zone}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  n.faultMode !== 'none' || n.alarmConfirmed
                    ? 'bg-red-100 text-red-700'
                    : n.doorOpen || n.softWarning
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {n.faultMode !== 'none'
                  ? n.faultMode
                  : n.alarmConfirmed
                  ? 'VƯỢT NGƯỠNG'
                  : n.doorOpen
                  ? 'MỞ CỬA'
                  : 'ĐẠT CHUẨN'}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 text-[11px] text-slate-600">
              <div>Temp: <b className="text-slate-900">{n.tempC}°C</b></div>
              <div>RH: <b className="text-slate-900">{n.rhPct}%</b></div>
              <div>MKT: <b className="text-slate-900">{n.mktC}°C</b></div>
            </div>
            <div className="mt-1 text-[10px] text-slate-500">
              Flash (Ton): <b>{n.flashQueueTon}</b> | Route: <b>{n.activeRoute}</b>
            </div>
          </div>
        ))}
      </div>

      {/* CAPA Output */}
      {capa && (
        <div className="rounded-xl border border-indigo-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              {capa.riskLevel === 'HIGH' ? (
                <ShieldAlert className="h-5 w-5 text-red-600" />
              ) : capa.riskLevel === 'MEDIUM' ? (
                <AlertTriangle className="h-5 w-5 text-amber-600" />
              ) : (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              )}
              <span className="text-sm font-bold text-slate-900">
                Báo cáo Phân tích Sự cố CAPA (WHO TRS 961)
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                {capa.mode === 'gemini' ? 'Live Gemini 2.5 Flash' : 'Offline Rule Fallback'} • {capa.latencyMs} ms
              </span>
              <span
                className={`rounded px-2 py-0.5 font-bold ${
                  capa.riskLevel === 'HIGH'
                    ? 'bg-red-100 text-red-700'
                    : capa.riskLevel === 'MEDIUM'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                RỦI RO: {capa.riskLevel}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 text-xs text-slate-700">
            <div>
              <span className="font-bold text-slate-900">1. Tóm tắt sự cố: </span>
              {capa.summary}
            </div>
            <div>
              <span className="font-bold text-slate-900">2. Nguyên nhân gốc (Root Cause): </span>
              {capa.rootCause}
            </div>
            <div>
              <span className="font-bold text-slate-900">3. Dự báo xu hướng: </span>
              {capa.predictiveWarning}
            </div>
            <div>
              <span className="font-bold text-slate-900">4. Hành động khắc phục & phòng ngừa (CAPA):</span>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {capa.capaActions.map((act, idx) => (
                  <li key={idx}>{act}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Q&A */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 text-xs font-bold text-slate-800">
          Hỏi – Đáp nhanh dữ liệu kho (AI Q&A)
        </div>
        <form onSubmit={handleAskQuestion} className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="VD: Node nào đang có nguy cơ vượt ngưỡng GSP? Flash đang lưu bao nhiêu bản ghi?"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={qaLoading}
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {qaLoading ? 'Đang hỏi...' : 'Hỏi AI'}
          </button>
        </form>
        {qaAnswer && (
          <div className="mt-3 whitespace-pre-line rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
            {qaAnswer}
          </div>
        )}
      </div>
    </div>
  );
};
