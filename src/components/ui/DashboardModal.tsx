import React, { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Database,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Terminal,
  X,
} from 'lucide-react';
import { ApiExchangeLog, AuditEntry, EspNodeState, FLASH_CONFIG, FlashInterval, PiDatabaseRecord, SystemLog, tonCua, vuotNguongCua } from '../../types/simulation';
import { calcMKT, exportGspCsv, exportGspPdfPrint } from '../../utils/gspReport';
import { fmt } from '../../utils/physics';
import { AiCapaPanel } from './AiCapaPanel';
import { HisMonitorView } from './HisMonitorView';

interface DashboardModalProps {
  open: boolean;
  onClose: () => void;
  nodes: EspNodeState[];
  piOnline: boolean;
  flashInterval: FlashInterval;
  dbRecords: PiDatabaseRecord[];
  apiLogs: ApiExchangeLog[];
  logs: SystemLog[];
  auditTrail: AuditEntry[];
  onRecordAudit: (action: string, target: string, detail: string) => void;
  crossCheckAlert: string | null;
  live?: boolean;   // dữ liệu thật: ẩn AI (đang gọi Gemini cloud) để không đẩy dữ liệu bệnh viện ra ngoài
}

export const DashboardModal: React.FC<DashboardModalProps> = ({
  open,
  onClose,
  nodes,
  piOnline,
  flashInterval,
  dbRecords,
  apiLogs,
  logs,
  auditTrail,
  onRecordAudit,
  crossCheckAlert,
  live = false,
}) => {
  const [viewModeState, setViewMode] = useState<'his' | 'gsp' | 'ai'>('his');
  const viewMode = live && viewModeState === 'ai' ? 'his' : viewModeState;
  const coVuotNguong = nodes.some(vuotNguongCua);
  const [rightTab, setRightTab] = useState<'api' | 'serial' | 'audit'>('api');
  if (!open) return null;

  const handleExportPdf = () => {
    onRecordAudit('EXPORT_GSP_PDF', 'iot-server.local', 'Xuất báo cáo thanh tra GSP (PDF / Read-Only).');
    exportGspPdfPrint(nodes, dbRecords, auditTrail);
  };

  const handleExportCsv = () => {
    onRecordAudit('EXPORT_GSP_CSV', 'iot-server.local', 'Xuất dữ liệu SQLite + MKT + Audit Trail ra CSV (Excel).');
    exportGspCsv(nodes, dbRecords, auditTrail);
  };

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center p-4 backdrop-blur-sm ${
        coVuotNguong ? 'bg-red-950/60' : 'bg-slate-900/50'
      }`}
    >
      <div
        className={`flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-[#FAF5EC] shadow-2xl ${
          coVuotNguong ? 'animate-khung-do border-4 border-red-600' : 'border border-slate-300'
        }`}
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex rounded-lg bg-slate-100 p-0.5">
              <button
                onClick={() => setViewMode('his')}
                className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                  viewMode === 'his' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Giao diện HIS (192.168.1.212)
              </button>
              <button
                onClick={() => setViewMode('gsp')}
                className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                  viewMode === 'gsp' ? 'bg-orange-500 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                GSP, API & Audit Trail
              </button>
              {!live && <button
                onClick={() => setViewMode('ai')}
                className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                  viewMode === 'ai' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Gemini AI (CAPA)
              </button>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportPdf}
              className="flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-800 hover:bg-orange-100"
            >
              <FileText className="h-3.5 w-3.5" />
              Xuất PDF (GSP)
            </button>
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Xuất Excel (CSV)
            </button>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                piOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
              }`}
            >
              {piOnline ? '● PI ONLINE' : '● PI OFFLINE'}
            </span>
            <button
              onClick={onClose}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Thanh cảnh báo: có node vượt ngưỡng -> đỏ nhấp nháy liên tục */}
        {coVuotNguong && (
          <div role="alert" className="flex animate-nen-do items-center gap-3 bg-red-600 px-6 py-2.5 text-base font-extrabold text-white">
            <AlertTriangle className="h-6 w-6 shrink-0 animate-nhay-manh" />
            <div className="flex flex-wrap gap-x-5 gap-y-0.5">
              {nodes.filter(vuotNguongCua).map((n) => (
                <span key={n.id}>
                  {n.alarmConfirmed ? 'BÁO ĐỘNG' : 'VƯỢT NGƯỠNG'}: {n.maNode} {fmt(n.currentTemp, 1)}°C / {fmt(n.currentRh, 1)}%
                  <span className="font-medium text-red-100">
                    {' '}(ngưỡng {n.tempRange[0]}–{n.tempRange[1]}°C, {n.rhRange[0]}–{n.rhRange[1]}%)
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Content */}
        {viewMode === 'his' ? (
          <div className="flex-1 overflow-hidden">
            <HisMonitorView nodes={nodes} dbRecords={dbRecords} live={live} />
          </div>
        ) : viewMode === 'ai' ? (
          <AiCapaPanel
            nodes={nodes}
            piOnline={piOnline}
            dbRecords={dbRecords}
            logs={logs}
            crossCheckAlert={crossCheckAlert}
            onRecordAudit={onRecordAudit}
          />
        ) : (
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {crossCheckAlert && (
            <div className="flex items-center gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
              {crossCheckAlert}
            </div>
          )}

          {/* 3 ESP32 Node Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {nodes.map((node) => {
              const isMesh = node.activeRoute.startsWith('mesh:');
              const isOff = node.activeRoute === 'offline';
              const nodeTemps = dbRecords.filter((r) => r.nodeId === node.id).map((r) => r.avgTemp);
              // Live: MKT do server tính (24 h); Mô phỏng: tính từ bản ghi mô phỏng
              const mkt = node.mkt !== undefined ? node.mkt : calcMKT(nodeTemps.length > 0 ? nodeTemps : [node.currentTemp]);

              return (
                <div
                  key={node.id}
                  className={`rounded-xl border bg-white p-4 shadow-sm ${
                    node.buzzerActive ? 'border-red-400 ring-2 ring-red-200' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">{node.name}</div>
                      <div className="text-xs text-slate-500">{node.zone}</div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isOff
                          ? 'bg-red-100 text-red-700'
                          : isMesh
                            ? 'bg-orange-100 text-orange-700'
                            : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {isOff
                        ? 'OFFLINE (FLASH)'
                        : isMesh
                          ? `MESH VIA ${node.activeRoute.replace('mesh:', '').toUpperCase()}`
                          : 'DIRECT LAN'}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                    <div>
                      <div className="text-[10px] font-semibold text-slate-500">NHIỆT ĐỘ</div>
                      <div
                        className={`font-mono text-2xl font-extrabold ${
                          node.buzzerActive ? 'text-red-600' : 'text-sky-700'
                        }`}
                      >
                        {fmt(node.currentTemp)}°C
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Chuẩn: {node.tempRange[0]}–{node.tempRange[1]}°C
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold text-slate-500">ĐỘ ẨM (RH)</div>
                      <div className="font-mono text-2xl font-extrabold text-teal-700">
                        {fmt(node.currentRh)}%
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Điểm sương: {fmt(node.dewPoint)}°C
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-slate-600">
                      <span className="flex items-center gap-1">
                        <HardDrive className="h-3.5 w-3.5 text-amber-600" />
                        Flash: <strong className="font-mono text-amber-700">{tonCua(node)}</strong>
                      </span>
                      <span className="text-slate-300">|</span>
                      <span>
                        MKT:{' '}
                        <strong className="font-mono text-indigo-700">
                          {mkt ?? fmt(node.currentTemp)}°C
                        </strong>
                      </span>
                    </div>
                    {!Number.isFinite(node.currentTemp) ? (
                      <span className="font-semibold text-slate-400">Chưa có dữ liệu</span>
                    ) : node.buzzerActive ? (
                      <span className="flex items-center gap-1 font-bold text-red-600">
                        <BellRing className="h-3.5 w-3.5 animate-bounce" />
                        {live ? (node.alarmConfirmed ? 'BÁO ĐỘNG' : 'VƯỢT NGƯỠNG') : 'CÒI ĐANG KÊU'}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Đạt chuẩn GSP
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Split: Pi Database Table & Serial Event Logs */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Pi Database Table */}
            <div className="flex h-80 flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                  <Database className="h-4 w-4 text-emerald-600" />
                  <span>Server Doanh Nghiệp DB (Bản ghi 1 phút: Avg / Min / Max)</span>
                </div>
                <span className="font-mono text-[11px] font-bold text-slate-500">
                  {dbRecords.length} rows
                </span>
              </div>
              <div className="flex-1 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Giờ</th>
                      <th className="px-3 py-2">Node</th>
                      <th className="px-3 py-2">Temp (Min–Max)</th>
                      <th className="px-3 py-2">RH</th>
                      <th className="px-3 py-2">Tuyến truyền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {dbRecords.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center font-sans text-slate-400">
                          Đang chờ chu kỳ ghi 60s đầu tiên...
                        </td>
                      </tr>
                    ) : (
                      dbRecords.map((r, idx) => (
                        <tr key={`${r.id}-${idx}`} className="hover:bg-slate-50">
                          <td className="px-3 py-1.5 text-slate-500">{r.receivedAt}</td>
                          <td className="px-3 py-1.5 font-bold text-slate-800">
                            {r.nodeId.toUpperCase()}
                          </td>
                          <td className="px-3 py-1.5 text-sky-700">
                            {r.avgTemp.toFixed(1)}°C ({r.minTemp.toFixed(1)}–{r.maxTemp.toFixed(1)})
                          </td>
                          <td className="px-3 py-1.5 text-teal-700">{r.avgRh.toFixed(1)}%</td>
                          <td className="px-3 py-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-sans font-semibold ${
                                r.routeLabel.startsWith('Mesh')
                                  ? 'bg-orange-100 text-orange-800'
                                  : 'bg-sky-100 text-sky-800'
                              }`}
                            >
                              {r.routeLabel}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* System & Mesh Serial Logs / API Payload / Audit Trail */}
            <div className="flex h-80 flex-col rounded-xl border border-slate-200 bg-slate-900 text-slate-100 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-xs font-bold">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setRightTab('api')}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 ${
                      rightTab === 'api'
                        ? 'bg-slate-800 text-sky-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    HIS API (201)
                  </button>
                  <button
                    onClick={() => setRightTab('serial')}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 ${
                      rightTab === 'serial'
                        ? 'bg-slate-800 text-orange-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    Serial & Mesh
                  </button>
                  <button
                    onClick={() => setRightTab('audit')}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 ${
                      rightTab === 'audit'
                        ? 'bg-slate-800 text-emerald-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Audit ({auditTrail.length})
                  </button>
                </div>
                <span className="font-mono text-[10px] text-slate-400">/his/aiot/nhiet-do-do-am</span>
              </div>

              {rightTab === 'api' ? (
                <div className="flex-1 space-y-2 overflow-y-auto p-3 font-mono text-[10px]">
                  {apiLogs.length === 0 ? (
                    <div className="py-10 text-center font-sans text-xs text-slate-400">
                      Đang chờ chu kỳ gọi API 10s...
                    </div>
                  ) : (
                    apiLogs.map((item, idx) => (
                      <div
                        key={`${item.id}-${idx}`}
                        className="rounded border border-slate-800 bg-slate-950/70 p-2"
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <span
                            className={`font-bold ${
                              item.statusCode === 201 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            POST /his/aiot/nhiet-do-do-am → {item.statusCode}
                            {item.fromQueue ? ' (BACKFILL)' : ''}
                          </span>
                          <span className="text-slate-500">{item.time}</span>
                        </div>
                        <div className="text-sky-300">REQ: {JSON.stringify(item.request)}</div>
                        <div className="mt-0.5 text-emerald-300">
                          RES: {JSON.stringify(item.response)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : rightTab === 'serial' ? (
                <div className="flex-1 space-y-1.5 overflow-y-auto p-3 font-mono text-[11px]">
                  {logs.map((log, idx) => (
                    <div key={`${log.id}-${idx}`} className="leading-relaxed">
                      <span className="text-slate-500">[{log.time}]</span>{' '}
                      <span className="font-bold text-sky-400">[{log.source}]</span>{' '}
                      <span
                        className={
                          log.level === 'error'
                            ? 'text-red-400'
                            : log.level === 'warn'
                              ? 'text-orange-300'
                              : log.level === 'ack'
                                ? 'text-emerald-400'
                                : 'text-slate-200'
                        }
                      >
                        {log.message}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex-1 space-y-1.5 overflow-y-auto p-3 font-mono text-[11px]">
                  {auditTrail.map((a, idx) => (
                    <div
                      key={`${a.id}-${idx}`}
                      className="rounded border border-slate-800 bg-slate-950/60 px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-emerald-400">
                          [{a.action}] {a.target}
                        </span>
                        <span className="text-slate-500">
                          {a.user} • {a.time}
                        </span>
                      </div>
                      <div className="mt-0.5 text-slate-300">{a.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
