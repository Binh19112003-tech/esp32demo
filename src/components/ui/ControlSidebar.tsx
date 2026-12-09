import React from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Clock,
  DoorOpen,
  FileSpreadsheet,
  Flame,
  HardDrive,
  Pause,
  Play,
  PowerOff,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  AlertDelayMinutes,
  BackfillTimerState,
  EspNodeId,
  EspNodeState,
  FaultMode,
  FLASH_CONFIG,
  FlashInterval,
  PowerMode,
} from '../../types/simulation';

interface ControlSidebarProps {
  nodes: EspNodeState[];
  selectedNodeId: EspNodeId;
  onSelectNode: (id: EspNodeId) => void;
  piOnline: boolean;
  onTogglePi: () => void;
  sensorProfile: 'DHT11' | 'SHT45';
  onChangeSensorProfile: (profile: 'DHT11' | 'SHT45') => void;
  powerMode: PowerMode;
  onChangePowerMode: (mode: PowerMode) => void;
  flashInterval: FlashInterval;
  onChangeFlashInterval: (interval: FlashInterval) => void;
  alertDelayMinutes: AlertDelayMinutes;
  onChangeAlertDelay: (m: AlertDelayMinutes) => void;
  backfillTimer: BackfillTimerState;
  onSimulateMeshOutage: () => void;
  onSimulateTotalOutage: () => void;
  onRestoreAllNetwork: () => void;
  onToggleNodeDoor: (id: EspNodeId) => void;
  onToggleNodePower: (id: EspNodeId) => void;
  onSimulateDoorPulse: (id: EspNodeId) => void;
  onSimulateBackfillOutage: (id: EspNodeId, count?: number) => void;
  onSimulatePowerCut30s: (id: EspNodeId) => void;
  onGenerate30MinCsv: () => void;
  running: boolean;
  onToggleRunning: () => void;
  speed: 1 | 5 | 20;
  onChangeSpeed: (s: 1 | 5 | 20) => void;
  simSeconds: number;
  calibrationDaysLeft: number;
  onResetCalibration: () => void;
  crossCheckAlert: string | null;
  onToggleDirectOnline: (id: EspNodeId) => void;
  onSetBaseTemp: (id: EspNodeId, temp: number) => void;
  onSetFault: (id: EspNodeId, fault: FaultMode) => void;
  onRunHeaterTest: (id: EspNodeId) => void;
}

export const ControlSidebar: React.FC<ControlSidebarProps> = ({
  nodes,
  selectedNodeId,
  onSelectNode,
  piOnline,
  onTogglePi,
  sensorProfile,
  onChangeSensorProfile,
  powerMode,
  onChangePowerMode,
  flashInterval,
  onChangeFlashInterval,
  alertDelayMinutes,
  onChangeAlertDelay,
  backfillTimer,
  onSimulateMeshOutage,
  onSimulateTotalOutage,
  onRestoreAllNetwork,
  onToggleNodeDoor,
  onToggleNodePower,
  onSimulateDoorPulse,
  onSimulateBackfillOutage,
  onSimulatePowerCut30s,
  onGenerate30MinCsv,
  running,
  onToggleRunning,
  speed,
  onChangeSpeed,
  simSeconds,
  calibrationDaysLeft,
  onResetCalibration,
  crossCheckAlert,
  onToggleDirectOnline,
  onSetBaseTemp,
  onSetFault,
  onRunHeaterTest,
}) => {
  const selected = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
  const sampleProgress = (simSeconds % 10) * 10;
  const flushCycle = flashInterval === '10s' ? 10 : 60;
  const flushProgress = Math.round(((simSeconds % flushCycle) / flushCycle) * 100);
  const flashUsedKb = ((selected.flashQueue.length * FLASH_CONFIG.structBytes) / 1024).toFixed(2);
  const maxOfflineDays =
    flashInterval === '10s' ? FLASH_CONFIG.daysAt10s : FLASH_CONFIG.daysAt60s;

  return (
    <aside className="flex h-full w-[360px] flex-col border-l border-slate-200 bg-[#FAF5EC]/95 backdrop-blur-md">
      {/* Header */}
      <div className="border-b border-slate-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-sm font-extrabold tracking-tight text-slate-900">
              Theo dõi Nhiệt Ẩm Tập trung
            </h1>
            <p className="text-[11px] text-slate-500">
              3x ESP32 ({sensorProfile}) • Node.js + SQL Server 2019
            </p>
          </div>
          <button
            onClick={onToggleRunning}
            className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Tạm dừng' : 'Chạy'}
          </button>
        </div>

        {/* Sensor Profile Switcher: DHT11 (Thực tế) vs SHT45 (Nâng cấp) */}
        <div className="mt-2.5 flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-slate-200">
          <span className="text-[11px] font-semibold text-slate-600">Cảm biến:</span>
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
            {(['DHT11', 'SHT45'] as const).map((model) => (
              <button
                key={model}
                onClick={() => onChangeSensorProfile(model)}
                className={`rounded px-2 py-0.5 text-[11px] font-bold transition ${
                  sensorProfile === model
                    ? model === 'DHT11'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {model === 'DHT11' ? 'DHT11 (Thực tế)' : 'SHT45 (Nâng cấp)'}
              </button>
            ))}
          </div>
        </div>

        {/* Speed & Cycle Bars */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-white p-0.5 ring-1 ring-slate-200">
            {([1, 5, 20] as const).map((s) => (
              <button
                key={s}
                onClick={() => onChangeSpeed(s)}
                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  speed === s ? 'bg-orange-500 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          <div className="font-mono text-[11px] text-slate-600">
            Sim: <span className="font-bold text-slate-900">{simSeconds}s</span>
          </div>
        </div>

        {/* Paper & GSP Test Scenarios */}
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              Kịch bản Test Đề tài (GSP &amp; Flash)
            </span>
            <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
              {selected.maNode}
            </span>
          </div>

          {/* Alert Delay (Anti False-Alarm) Selector */}
          <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-slate-200">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Độ trễ báo động:
            </span>
            <div className="flex gap-1">
              {([1, 5, 10, 15] as AlertDelayMinutes[]).map((m) => (
                <button
                  key={m}
                  onClick={() => onChangeAlertDelay(m)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    alertDelayMinutes === m
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}p
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onSimulateDoorPulse(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-[10px] font-bold text-amber-800 hover:bg-amber-50"
              title="Mở cửa 1–2 phút làm nhiệt tăng vọt 10-12°C rồi đóng lại, kiểm tra không báo giả"
            >
              <DoorOpen className="h-3.5 w-3.5 shrink-0" />
              Mở cửa 90s (Chống giả)
            </button>
            <button
              onClick={() => onSimulateBackfillOutage(selected.id, 60)}
              className="flex items-center justify-center gap-1 rounded-lg border border-red-300 bg-white px-2 py-1.5 text-[10px] font-bold text-red-700 hover:bg-red-50"
              title="Ngắt mạng nạp Ton = 60 bản ghi vào LittleFS rồi bật Server để bấm giờ Backfill"
            >
              <HardDrive className="h-3.5 w-3.5 shrink-0" />
              Nạp mất mạng (Ton=60)
            </button>
            <button
              onClick={() => onSimulatePowerCut30s(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
              title="Rút nguồn Node 30s mô phỏng khi đang có Queue để kiểm tra LittleFS giữ nguyên Ton"
            >
              <PowerOff className="h-3.5 w-3.5 shrink-0" />
              Rút nguồn 30s (LittleFS)
            </button>
            <button
              onClick={onGenerate30MinCsv}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50"
              title="Tạo ngay 30 phút dữ liệu cả 3 Node (ESP01-03) để xuất CSV Paper/Poster"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              Tạo data 3 Node (30p)
            </button>
          </div>

          {/* Backfill Timer Status */}
          {(backfillTimer.active || backfillTimer.lastDurationSec !== null) && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[10px] text-emerald-900">
              {backfillTimer.active ? (
                <span className="font-bold text-amber-700">
                  ⏱ Đang đẩy bù Backfill... (Queue ban đầu: {backfillTimer.initialCount})
                </span>
              ) : (
                <span className="font-bold text-emerald-800">
                  ✓ Backfill {backfillTimer.lastRecordsSynced} bản ghi → Ton=0 trong{' '}
                  {backfillTimer.lastDurationSec}s (0% trùng lặp)
                </span>
              )}
            </div>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2 text-[10px]">
          <div className="rounded-lg bg-white px-2 py-1.5 ring-1 ring-slate-200">
            <div className="flex justify-between text-slate-500">
              <span>Đọc cảm biến (10s)</span>
              <span className="font-mono font-bold text-sky-700">{simSeconds % 10}s</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-sky-500 transition-all"
                style={{ width: `${sampleProgress}%` }}
              />
            </div>
          </div>
          <div className="rounded-lg bg-white px-2 py-1.5 ring-1 ring-slate-200">
            <div className="flex justify-between text-slate-500">
              <span>Ghi Flash ({flashInterval})</span>
              <span className="font-mono font-bold text-orange-600">
                {simSeconds % flushCycle}s
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-orange-500 transition-all"
                style={{ width: `${flushProgress}%` }}
              />
            </div>
          </div>
        </div>

        {/* Paper & GSP Test Scenarios */}
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              Kịch bản Test Đề tài (GSP &amp; Flash)
            </span>
            <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
              {selected.maNode}
            </span>
          </div>

          {/* Alert Delay (Anti False-Alarm) Selector */}
          <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-slate-200">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Độ trễ báo động:
            </span>
            <div className="flex gap-1">
              {([1, 5, 10, 15] as AlertDelayMinutes[]).map((m) => (
                <button
                  key={m}
                  onClick={() => onChangeAlertDelay(m)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    alertDelayMinutes === m
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}p
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onSimulateDoorPulse(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-[10px] font-bold text-amber-800 hover:bg-amber-50"
              title="Mở cửa 1–2 phút làm nhiệt tăng vọt 10-12°C rồi đóng lại, kiểm tra không báo giả"
            >
              <DoorOpen className="h-3.5 w-3.5 shrink-0" />
              Mở cửa 90s (Chống giả)
            </button>
            <button
              onClick={() => onSimulateBackfillOutage(selected.id, 60)}
              className="flex items-center justify-center gap-1 rounded-lg border border-red-300 bg-white px-2 py-1.5 text-[10px] font-bold text-red-700 hover:bg-red-50"
              title="Ngắt mạng nạp Ton = 60 bản ghi vào LittleFS rồi bật Server để bấm giờ Backfill"
            >
              <HardDrive className="h-3.5 w-3.5 shrink-0" />
              Nạp mất mạng (Ton=60)
            </button>
            <button
              onClick={() => onSimulatePowerCut30s(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
              title="Rút nguồn Node 30s mô phỏng khi đang có Queue để kiểm tra LittleFS giữ nguyên Ton"
            >
              <PowerOff className="h-3.5 w-3.5 shrink-0" />
              Rút nguồn 30s (LittleFS)
            </button>
            <button
              onClick={onGenerate30MinCsv}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50"
              title="Tạo ngay 30 phút dữ liệu cả 3 Node (ESP01-03) để xuất CSV Paper/Poster"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              Tạo data 3 Node (30p)
            </button>
          </div>

          {/* Backfill Timer Status */}
          {(backfillTimer.active || backfillTimer.lastDurationSec !== null) && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[10px] text-emerald-900">
              {backfillTimer.active ? (
                <span className="font-bold text-amber-700">
                  ⏱ Đang đẩy bù Backfill... (Queue ban đầu: {backfillTimer.initialCount})
                </span>
              ) : (
                <span className="font-bold text-emerald-800">
                  ✓ Backfill {backfillTimer.lastRecordsSynced} bản ghi → Ton=0 trong{' '}
                  {backfillTimer.lastDurationSec}s (0% trùng lặp)
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {/* Quick Outage & Power Simulation Scenarios */}
        <div className="space-y-2 rounded-xl border border-orange-200 bg-white p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              Mô phỏng Sập mạng & Mất điện
            </span>
            <button
              onClick={onRestoreAllNetwork}
              className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
            >
              Khôi phục tất cả
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={onSimulateMeshOutage}
              className="flex items-center justify-center gap-1 rounded-lg border border-orange-300 bg-orange-50 px-2 py-1.5 text-[11px] font-bold text-orange-800 hover:bg-orange-100"
            >
              <Radio className="h-3.5 w-3.5" />
              Sập Wi-Fi (Chạy Mesh)
            </button>
            <button
              onClick={onSimulateTotalOutage}
              className="flex items-center justify-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100"
            >
              <WifiOff className="h-3.5 w-3.5" />
              Sập Mạng Toàn Bộ
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            <button
              onClick={() => onChangePowerMode('ac')}
              className={`flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-bold ${
                powerMode === 'ac'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Zap className="h-3 w-3" />
              Điện lưới
            </button>
            <button
              onClick={() => onChangePowerMode('ups')}
              className={`flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-bold ${
                powerMode === 'ups'
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <BatteryCharging className="h-3 w-3" />
              Pin UPS
            </button>
            <button
              onClick={() => onChangePowerMode('blackout')}
              className={`flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-bold ${
                powerMode === 'blackout'
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <PowerOff className="h-3 w-3" />
              Sập nguồn
            </button>
          </div>
        </div>

        {/* Paper & GSP Test Scenarios */}
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              Kịch bản Test Đề tài (GSP &amp; Flash)
            </span>
            <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
              {selected.maNode}
            </span>
          </div>

          {/* Alert Delay (Anti False-Alarm) Selector */}
          <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-slate-200">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Độ trễ báo động:
            </span>
            <div className="flex gap-1">
              {([1, 5, 10, 15] as AlertDelayMinutes[]).map((m) => (
                <button
                  key={m}
                  onClick={() => onChangeAlertDelay(m)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    alertDelayMinutes === m
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}p
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onSimulateDoorPulse(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-[10px] font-bold text-amber-800 hover:bg-amber-50"
              title="Mở cửa 1–2 phút làm nhiệt tăng vọt 10-12°C rồi đóng lại, kiểm tra không báo giả"
            >
              <DoorOpen className="h-3.5 w-3.5 shrink-0" />
              Mở cửa 90s (Chống giả)
            </button>
            <button
              onClick={() => onSimulateBackfillOutage(selected.id, 60)}
              className="flex items-center justify-center gap-1 rounded-lg border border-red-300 bg-white px-2 py-1.5 text-[10px] font-bold text-red-700 hover:bg-red-50"
              title="Ngắt mạng nạp Ton = 60 bản ghi vào LittleFS rồi bật Server để bấm giờ Backfill"
            >
              <HardDrive className="h-3.5 w-3.5 shrink-0" />
              Nạp mất mạng (Ton=60)
            </button>
            <button
              onClick={() => onSimulatePowerCut30s(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
              title="Rút nguồn Node 30s mô phỏng khi đang có Queue để kiểm tra LittleFS giữ nguyên Ton"
            >
              <PowerOff className="h-3.5 w-3.5 shrink-0" />
              Rút nguồn 30s (LittleFS)
            </button>
            <button
              onClick={onGenerate30MinCsv}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50"
              title="Tạo ngay 30 phút dữ liệu cả 3 Node (ESP01-03) để xuất CSV Paper/Poster"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              Tạo data 3 Node (30p)
            </button>
          </div>

          {/* Backfill Timer Status */}
          {(backfillTimer.active || backfillTimer.lastDurationSec !== null) && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[10px] text-emerald-900">
              {backfillTimer.active ? (
                <span className="font-bold text-amber-700">
                  ⏱ Đang đẩy bù Backfill... (Queue ban đầu: {backfillTimer.initialCount})
                </span>
              ) : (
                <span className="font-bold text-emerald-800">
                  ✓ Backfill {backfillTimer.lastRecordsSynced} bản ghi → Ton=0 trong{' '}
                  {backfillTimer.lastDurationSec}s (0% trùng lặp)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Global Enterprise Server VM Switch */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server
                className={`h-4 w-4 ${piOnline ? 'text-emerald-600' : 'text-red-500'}`}
              />
              <div>
                <div className="text-xs font-bold text-slate-800">Server Doanh Nghiệp (VM)</div>
                <div className="text-[10px] text-slate-500">
                  {piOnline ? 'LAN Online • Nhận DB & trả ACK' : 'Mất mạng toàn cục • Lưu Flash'}
                </div>
              </div>
            </div>
            <button
              onClick={onTogglePi}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                piOnline
                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                  : 'bg-red-100 text-red-700 hover:bg-red-200'
              }`}
            >
              {piOnline ? 'ONLINE' : 'OFFLINE'}
            </button>
          </div>
        </div>

        {/* Paper & GSP Test Scenarios */}
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              Kịch bản Test Đề tài (GSP &amp; Flash)
            </span>
            <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
              {selected.maNode}
            </span>
          </div>

          {/* Alert Delay (Anti False-Alarm) Selector */}
          <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-slate-200">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Độ trễ báo động:
            </span>
            <div className="flex gap-1">
              {([1, 5, 10, 15] as AlertDelayMinutes[]).map((m) => (
                <button
                  key={m}
                  onClick={() => onChangeAlertDelay(m)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    alertDelayMinutes === m
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}p
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onSimulateDoorPulse(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-[10px] font-bold text-amber-800 hover:bg-amber-50"
              title="Mở cửa 1–2 phút làm nhiệt tăng vọt 10-12°C rồi đóng lại, kiểm tra không báo giả"
            >
              <DoorOpen className="h-3.5 w-3.5 shrink-0" />
              Mở cửa 90s (Chống giả)
            </button>
            <button
              onClick={() => onSimulateBackfillOutage(selected.id, 60)}
              className="flex items-center justify-center gap-1 rounded-lg border border-red-300 bg-white px-2 py-1.5 text-[10px] font-bold text-red-700 hover:bg-red-50"
              title="Ngắt mạng nạp Ton = 60 bản ghi vào LittleFS rồi bật Server để bấm giờ Backfill"
            >
              <HardDrive className="h-3.5 w-3.5 shrink-0" />
              Nạp mất mạng (Ton=60)
            </button>
            <button
              onClick={() => onSimulatePowerCut30s(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
              title="Rút nguồn Node 30s mô phỏng khi đang có Queue để kiểm tra LittleFS giữ nguyên Ton"
            >
              <PowerOff className="h-3.5 w-3.5 shrink-0" />
              Rút nguồn 30s (LittleFS)
            </button>
            <button
              onClick={onGenerate30MinCsv}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50"
              title="Tạo ngay 30 phút dữ liệu cả 3 Node (ESP01-03) để xuất CSV Paper/Poster"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              Tạo data 3 Node (30p)
            </button>
          </div>

          {/* Backfill Timer Status */}
          {(backfillTimer.active || backfillTimer.lastDurationSec !== null) && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[10px] text-emerald-900">
              {backfillTimer.active ? (
                <span className="font-bold text-amber-700">
                  ⏱ Đang đẩy bù Backfill... (Queue ban đầu: {backfillTimer.initialCount})
                </span>
              ) : (
                <span className="font-bold text-emerald-800">
                  ✓ Backfill {backfillTimer.lastRecordsSynced} bản ghi → Ton=0 trong{' '}
                  {backfillTimer.lastDurationSec}s (0% trùng lặp)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Cross-Check Banner */}
        {crossCheckAlert && (
          <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-2.5 text-[11px] text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <div className="font-bold">Cảnh báo Tầng 2 (Kiểm tra chéo)</div>
              <div>{crossCheckAlert}</div>
            </div>
          </div>
        )}

        {/* Node Selector Tabs */}
        <div>
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Chọn Node ESP32 (Nhiệt ẩm kế)
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {nodes.map((n) => {
              const active = n.id === selectedNodeId;
              const isMesh = n.activeRoute.startsWith('mesh:');
              const isOff = n.activeRoute === 'offline';
              return (
                <button
                  key={n.id}
                  onClick={() => onSelectNode(n.id)}
                  className={`rounded-lg border p-2 text-left transition ${
                    active
                      ? 'border-orange-500 bg-white ring-2 ring-orange-400/40'
                      : 'border-slate-200 bg-white/70 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-800">
                      {n.id.toUpperCase()}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isOff ? 'bg-red-500' : isMesh ? 'bg-orange-500' : 'bg-emerald-500'
                      }`}
                    />
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] font-semibold text-sky-700">
                    {n.currentTemp.toFixed(1)}°C
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Paper & GSP Test Scenarios */}
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              Kịch bản Test Đề tài (GSP &amp; Flash)
            </span>
            <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
              {selected.maNode}
            </span>
          </div>

          {/* Alert Delay (Anti False-Alarm) Selector */}
          <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-slate-200">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Độ trễ báo động:
            </span>
            <div className="flex gap-1">
              {([1, 5, 10, 15] as AlertDelayMinutes[]).map((m) => (
                <button
                  key={m}
                  onClick={() => onChangeAlertDelay(m)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    alertDelayMinutes === m
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}p
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onSimulateDoorPulse(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-[10px] font-bold text-amber-800 hover:bg-amber-50"
              title="Mở cửa 1–2 phút làm nhiệt tăng vọt 10-12°C rồi đóng lại, kiểm tra không báo giả"
            >
              <DoorOpen className="h-3.5 w-3.5 shrink-0" />
              Mở cửa 90s (Chống giả)
            </button>
            <button
              onClick={() => onSimulateBackfillOutage(selected.id, 60)}
              className="flex items-center justify-center gap-1 rounded-lg border border-red-300 bg-white px-2 py-1.5 text-[10px] font-bold text-red-700 hover:bg-red-50"
              title="Ngắt mạng nạp Ton = 60 bản ghi vào LittleFS rồi bật Server để bấm giờ Backfill"
            >
              <HardDrive className="h-3.5 w-3.5 shrink-0" />
              Nạp mất mạng (Ton=60)
            </button>
            <button
              onClick={() => onSimulatePowerCut30s(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
              title="Rút nguồn Node 30s mô phỏng khi đang có Queue để kiểm tra LittleFS giữ nguyên Ton"
            >
              <PowerOff className="h-3.5 w-3.5 shrink-0" />
              Rút nguồn 30s (LittleFS)
            </button>
            <button
              onClick={onGenerate30MinCsv}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50"
              title="Tạo ngay 30 phút dữ liệu cả 3 Node (ESP01-03) để xuất CSV Paper/Poster"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              Tạo data 3 Node (30p)
            </button>
          </div>

          {/* Backfill Timer Status */}
          {(backfillTimer.active || backfillTimer.lastDurationSec !== null) && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[10px] text-emerald-900">
              {backfillTimer.active ? (
                <span className="font-bold text-amber-700">
                  ⏱ Đang đẩy bù Backfill... (Queue ban đầu: {backfillTimer.initialCount})
                </span>
              ) : (
                <span className="font-bold text-emerald-800">
                  ✓ Backfill {backfillTimer.lastRecordsSynced} bản ghi → Ton=0 trong{' '}
                  {backfillTimer.lastDurationSec}s (0% trùng lặp)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Selected Node Details & Mesh Controls */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-extrabold text-slate-900">
                {selected.name} — {selected.zone}
              </div>
              <div className="text-[10px] text-slate-500">
                Cảm biến: {selected.sensorModel} • Ngưỡng: {selected.tempRange[0]}–
                {selected.tempRange[1]}°C
              </div>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                selected.activeRoute === 'direct'
                  ? 'bg-sky-100 text-sky-800'
                  : selected.activeRoute.startsWith('mesh:')
                    ? 'bg-orange-100 text-orange-800'
                    : 'bg-red-100 text-red-800'
              }`}
            >
              {selected.activeRoute === 'direct'
                ? 'Direct → Server'
                : selected.activeRoute.startsWith('mesh:')
                  ? `Mesh → ${selected.activeRoute.replace('mesh:', '').toUpperCase()}`
                  : 'Offline (Flash)'}
            </span>
          </div>

          {/* Door & Power Quick Controls + Alert Delay Progress */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onToggleNodeDoor(selected.id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                selected.doorOpen
                  ? 'border-amber-400 bg-amber-100 text-amber-900'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <DoorOpen className="h-3.5 w-3.5" />
              {selected.doorOpen ? 'Đóng cửa tủ' : 'Mở cửa tủ'}
            </button>
            <button
              onClick={() => onToggleNodePower(selected.id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                selected.powerOn
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-red-400 bg-red-100 text-red-800'
              }`}
            >
              <PowerOff className="h-3.5 w-3.5" />
              {selected.powerOn ? 'Nguồn: BẬT' : 'Nguồn: TẮT'}
            </button>
          </div>

          {selected.excursionSeconds > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px]">
              <div className="flex justify-between font-bold text-amber-800">
                <span>
                  {selected.alarmConfirmed
                    ? '🚨 Đã vượt quá độ trễ → Báo động thật!'
                    : '⏳ Đang đếm độ trễ chống báo giả:'}
                </span>
                <span className="font-mono">
                  {selected.excursionSeconds}s / {alertDelayMinutes * 60}s
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-amber-200">
                <div
                  className={`h-full transition-all ${
                    selected.alarmConfirmed ? 'bg-red-600' : 'bg-amber-500'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((selected.excursionSeconds / (alertDelayMinutes * 60)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Live Metrics */}
          <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center font-mono">
            <div>
              <div className="text-[9px] text-slate-500">NHIỆT ĐỘ</div>
              <div
                className={`text-xs font-bold ${
                  selected.buzzerActive ? 'text-red-600' : 'text-sky-700'
                }`}
              >
                {selected.currentTemp.toFixed(2)}°C
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500">ĐỘ ẨM</div>
              <div className="text-xs font-bold text-teal-700">
                {selected.currentRh.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500">ĐIỂM SƯƠNG</div>
              <div
                className={`text-xs font-bold ${
                  selected.physicsAlert ? 'text-red-600' : 'text-slate-700'
                }`}
              >
                {selected.dewPoint.toFixed(1)}°C
              </div>
            </div>
          </div>

          {/* Flash Queue & LittleFS Config */}
          <div className="space-y-1.5 rounded-lg border border-amber-200/80 bg-amber-50/50 p-2.5 text-[11px]">
            <div className="flex items-center justify-between text-slate-800">
              <div className="flex items-center gap-1.5 font-bold">
                <HardDrive className="h-3.5 w-3.5 text-amber-600" />
                <span>LittleFS ({FLASH_CONFIG.littleFsFreeKb} KB trống)</span>
              </div>
              <span className="font-mono text-[10px] font-bold text-amber-800">
                {selected.flashQueue.length.toLocaleString()} /{' '}
                {FLASH_CONFIG.maxRecords.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-600">
              <span>Struct nhị phân: {FLASH_CONFIG.structBytes} byte</span>
              <span className="font-mono">
                {flashUsedKb} KB / {FLASH_CONFIG.littleFsFreeKb} KB
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 pt-0.5">
              <button
                onClick={() => onChangeFlashInterval('10s')}
                className={`rounded px-2 py-1 text-[10px] font-bold transition ${
                  flashInterval === '10s'
                    ? 'bg-amber-600 text-white'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                10s/lần (13.8 ngày)
              </button>
              <button
                onClick={() => onChangeFlashInterval('60s')}
                className={`rounded px-2 py-1 text-[10px] font-bold transition ${
                  flashInterval === '60s'
                    ? 'bg-amber-600 text-white'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                1p/lần (83.0 ngày)
              </button>
            </div>
            <div className="text-[10px] font-semibold text-amber-900">
              ✓ Lưu tối đa {maxOfflineDays} ngày khi mất kết nối trung tâm
            </div>
          </div>

          <button
            onClick={() => onToggleDirectOnline(selected.id)}
            className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition ${
              selected.directOnline
                ? 'border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100'
                : 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'
            }`}
          >
            {selected.directOnline ? (
              <>
                <WifiOff className="h-3.5 w-3.5" />
                Ngắt Wi-Fi trực tiếp (Ép phát Mesh)
              </>
            ) : (
              <>
                <Wifi className="h-3.5 w-3.5" />
                Khôi phục Wi-Fi trực tiếp tới Pi
              </>
            )}
          </button>

          {/* Temperature Simulation Slider */}
          <div>
            <div className="mb-1 flex justify-between text-[11px]">
              <span className="font-semibold text-slate-700">Giả lập nhiệt độ môi trường</span>
              <span className="font-mono font-bold text-slate-900">
                {selected.baseTemp.toFixed(1)}°C
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              step={0.5}
              value={selected.baseTemp}
              onChange={(e) => onSetBaseTemp(selected.id, parseFloat(e.target.value))}
              className="w-full accent-orange-500"
            />
          </div>
        </div>

        {/* Paper & GSP Test Scenarios */}
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              Kịch bản Test Đề tài (GSP &amp; Flash)
            </span>
            <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
              {selected.maNode}
            </span>
          </div>

          {/* Alert Delay (Anti False-Alarm) Selector */}
          <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-slate-200">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Độ trễ báo động:
            </span>
            <div className="flex gap-1">
              {([1, 5, 10, 15] as AlertDelayMinutes[]).map((m) => (
                <button
                  key={m}
                  onClick={() => onChangeAlertDelay(m)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    alertDelayMinutes === m
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}p
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onSimulateDoorPulse(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-[10px] font-bold text-amber-800 hover:bg-amber-50"
              title="Mở cửa 1–2 phút làm nhiệt tăng vọt 10-12°C rồi đóng lại, kiểm tra không báo giả"
            >
              <DoorOpen className="h-3.5 w-3.5 shrink-0" />
              Mở cửa 90s (Chống giả)
            </button>
            <button
              onClick={() => onSimulateBackfillOutage(selected.id, 60)}
              className="flex items-center justify-center gap-1 rounded-lg border border-red-300 bg-white px-2 py-1.5 text-[10px] font-bold text-red-700 hover:bg-red-50"
              title="Ngắt mạng nạp Ton = 60 bản ghi vào LittleFS rồi bật Server để bấm giờ Backfill"
            >
              <HardDrive className="h-3.5 w-3.5 shrink-0" />
              Nạp mất mạng (Ton=60)
            </button>
            <button
              onClick={() => onSimulatePowerCut30s(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
              title="Rút nguồn Node 30s mô phỏng khi đang có Queue để kiểm tra LittleFS giữ nguyên Ton"
            >
              <PowerOff className="h-3.5 w-3.5 shrink-0" />
              Rút nguồn 30s (LittleFS)
            </button>
            <button
              onClick={onGenerate30MinCsv}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50"
              title="Tạo ngay 30 phút dữ liệu cả 3 Node (ESP01-03) để xuất CSV Paper/Poster"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              Tạo data 3 Node (30p)
            </button>
          </div>

          {/* Backfill Timer Status */}
          {(backfillTimer.active || backfillTimer.lastDurationSec !== null) && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[10px] text-emerald-900">
              {backfillTimer.active ? (
                <span className="font-bold text-amber-700">
                  ⏱ Đang đẩy bù Backfill... (Queue ban đầu: {backfillTimer.initialCount})
                </span>
              ) : (
                <span className="font-bold text-emerald-800">
                  ✓ Backfill {backfillTimer.lastRecordsSynced} bản ghi → Ton=0 trong{' '}
                  {backfillTimer.lastDurationSec}s (0% trùng lặp)
                </span>
              )}
            </div>
          )}
        </div>

        {/* 3-Layer Fault Detection Controls */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-orange-600" />
            <span>Tự phát hiện cảm biến lỗi (3 Tầng)</span>
          </div>

          {/* Tầng 1: Physics & Heater */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Tầng 1: Vật lý &amp; {selected.sensorModel === 'DHT11' ? 'SHT45 Heater (Cần nâng cấp)' : 'SHT45 Heater'}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() =>
                  onSetFault(
                    selected.id,
                    selected.faultMode === 'physics_error' ? 'none' : 'physics_error'
                  )
                }
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                  selected.faultMode === 'physics_error'
                    ? 'border-red-500 bg-red-50 text-red-700'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Lỗi Điểm Sương
              </button>
              <button
                onClick={() =>
                  onSetFault(
                    selected.id,
                    selected.faultMode === 'heater_stuck' ? 'none' : 'heater_stuck'
                  )
                }
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                  selected.faultMode === 'heater_stuck'
                    ? 'border-red-500 bg-red-50 text-red-700'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Giả lập Kẹt Sensor
              </button>
            </div>
            <button
              onClick={() => onRunHeaterTest(selected.id)}
              disabled={selected.heaterTesting || selected.sensorModel === 'DHT11'}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              {selected.sensorModel === 'DHT11'
                ? 'Heater Self-Test (Chỉ hỗ trợ SHT45)'
                : selected.heaterTesting
                  ? 'Đang bật Heater (3s)...'
                  : 'Chạy Heater Self-Test (SHT45)'}
            </button>
            {selected.heaterTestResult !== 'idle' && (
              <div
                className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                  selected.heaterTestResult === 'pass'
                    ? 'bg-emerald-50 text-emerald-700'
                    : selected.heaterTestResult === 'fail'
                      ? 'bg-red-50 text-red-700'
                      : 'bg-orange-50 text-orange-700'
                }`}
              >
                {selected.heaterTestResult === 'pass' && '✓ Heater Test PASS: Cảm biến khỏe'}
                {selected.heaterTestResult === 'fail' && '✕ Heater Test FAIL: Cảm biến không phản hồi!'}
                {selected.heaterTestResult === 'running' && '⏳ Đang kiểm tra đáp ứng nhiệt...'}
              </div>
            )}
          </div>

          {/* Tầng 2: Cross Check */}
          <div className="border-t border-slate-100 pt-2">
            <div className="mb-1 text-[10px] font-bold uppercase text-slate-500">
              Tầng 2: Kiểm tra chéo (Node 1 vs Node 2)
            </div>
            <button
              onClick={() =>
                onSetFault(
                  'esp-2',
                  nodes.find((n) => n.id === 'esp-2')?.faultMode === 'cross_check_drift'
                    ? 'none'
                    : 'cross_check_drift'
                )
              }
              className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                nodes.find((n) => n.id === 'esp-2')?.faultMode === 'cross_check_drift'
                  ? 'border-red-500 bg-red-50 text-red-700'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              Giả lập lệch Node 2 (+2.4°C)
            </button>
          </div>

          {/* Tầng 3: Calibration */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
            <div className="flex items-center gap-1.5 text-slate-600">
              <Activity className="h-3.5 w-3.5 text-sky-600" />
              <span>Hiệu chuẩn (Tầng 3):</span>
              <span className="font-bold text-slate-900">{calibrationDaysLeft} ngày</span>
            </div>
            <button
              onClick={onResetCalibration}
              className="flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200"
            >
              <RefreshCw className="h-3 w-3" />
              Hiệu chuẩn
            </button>
          </div>
        </div>

        {/* Paper & GSP Test Scenarios */}
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              Kịch bản Test Đề tài (GSP &amp; Flash)
            </span>
            <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
              {selected.maNode}
            </span>
          </div>

          {/* Alert Delay (Anti False-Alarm) Selector */}
          <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-slate-200">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Độ trễ báo động:
            </span>
            <div className="flex gap-1">
              {([1, 5, 10, 15] as AlertDelayMinutes[]).map((m) => (
                <button
                  key={m}
                  onClick={() => onChangeAlertDelay(m)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    alertDelayMinutes === m
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}p
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onSimulateDoorPulse(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-[10px] font-bold text-amber-800 hover:bg-amber-50"
              title="Mở cửa 1–2 phút làm nhiệt tăng vọt 10-12°C rồi đóng lại, kiểm tra không báo giả"
            >
              <DoorOpen className="h-3.5 w-3.5 shrink-0" />
              Mở cửa 90s (Chống giả)
            </button>
            <button
              onClick={() => onSimulateBackfillOutage(selected.id, 60)}
              className="flex items-center justify-center gap-1 rounded-lg border border-red-300 bg-white px-2 py-1.5 text-[10px] font-bold text-red-700 hover:bg-red-50"
              title="Ngắt mạng nạp Ton = 60 bản ghi vào LittleFS rồi bật Server để bấm giờ Backfill"
            >
              <HardDrive className="h-3.5 w-3.5 shrink-0" />
              Nạp mất mạng (Ton=60)
            </button>
            <button
              onClick={() => onSimulatePowerCut30s(selected.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
              title="Rút nguồn Node 30s mô phỏng khi đang có Queue để kiểm tra LittleFS giữ nguyên Ton"
            >
              <PowerOff className="h-3.5 w-3.5 shrink-0" />
              Rút nguồn 30s (LittleFS)
            </button>
            <button
              onClick={onGenerate30MinCsv}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50"
              title="Tạo ngay 30 phút dữ liệu cả 3 Node (ESP01-03) để xuất CSV Paper/Poster"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              Tạo data 3 Node (30p)
            </button>
          </div>

          {/* Backfill Timer Status */}
          {(backfillTimer.active || backfillTimer.lastDurationSec !== null) && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[10px] text-emerald-900">
              {backfillTimer.active ? (
                <span className="font-bold text-amber-700">
                  ⏱ Đang đẩy bù Backfill... (Queue ban đầu: {backfillTimer.initialCount})
                </span>
              ) : (
                <span className="font-bold text-emerald-800">
                  ✓ Backfill {backfillTimer.lastRecordsSynced} bản ghi → Ton=0 trong{' '}
                  {backfillTimer.lastDurationSec}s (0% trùng lặp)
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
