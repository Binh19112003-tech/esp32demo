import React, { useState } from 'react';
import {
  BatteryCharging,
  ChevronDown,
  ChevronRight,
  Database,
  DoorOpen,
  Flame,
  Pause,
  Play,
  Power,
  PowerOff,
  RefreshCw,
  Server,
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
  FlashInterval,
  PowerMode,
} from '../../types/simulation';

interface ControlSidebarProps {
  nodes: EspNodeState[];
  selectedNodeId: EspNodeId;
  onSelectNode: (id: EspNodeId) => void;
  piOnline: boolean;
  onTogglePi: () => void;
  sensorProfile: 'DHT11' | 'SHT31';
  onChangeSensorProfile: (profile: 'DHT11' | 'SHT31') => void;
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
  backfillTimer,
  onSimulateTotalOutage,
  onRestoreAllNetwork,
  onToggleNodePower,
  onSimulateDoorPulse,
  onSimulateBackfillOutage,
  onSimulatePowerCut30s,
  running,
  onToggleRunning,
  speed,
  onChangeSpeed,
  onToggleDirectOnline,
  onSetBaseTemp,
  onSetFault,
  onRunHeaterTest,
}) => {
  const [expandedId, setExpandedId] = useState<EspNodeId | null>('esp-1');

  const handleToggleAccordion = (id: EspNodeId) => {
    onSelectNode(id);
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <aside className="flex h-full w-[350px] shrink-0 flex-col border-l border-slate-200 bg-[#FAF5EC]/95 backdrop-blur-md">
      {/* 1. Header gọn gàng */}
      <div className="border-b border-slate-200 px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-extrabold tracking-tight text-slate-900">
              Theo dõi Nhiệt Ẩm Tập trung
            </h1>
            <p className="text-[11px] text-slate-500">
              3x ESP32 ({sensorProfile}) • Node.js + SQL Server
            </p>
          </div>
          <button
            onClick={onToggleRunning}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? 'Dừng' : 'Chạy'}
          </button>
        </div>

        {/* Tốc độ + Cảm biến */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-0.5 rounded-lg bg-white p-0.5 ring-1 ring-slate-200">
            {([1, 5, 20] as const).map((s) => (
              <button
                key={s}
                onClick={() => onChangeSpeed(s)}
                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                  speed === s ? 'bg-orange-500 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-0.5 rounded-lg bg-white p-0.5 ring-1 ring-slate-200">
            {(['DHT11', 'SHT31'] as const).map((model) => (
              <button
                key={model}
                onClick={() => onChangeSensorProfile(model)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                  sensorProfile === model
                    ? model === 'DHT11'
                      ? 'bg-sky-600 text-white'
                      : 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {model}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {/* 2. Điều khiển chung toàn hệ thống */}
        <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
              Hệ thống chung
            </span>
            <button
              onClick={onTogglePi}
              className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-bold transition ${
                piOnline
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                  : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100'
              }`}
            >
              <Server className="h-3 w-3" />
              {piOnline ? 'Server: Đang bật' : 'Server: Đang tắt'}
            </button>
          </div>

          {/* Nguồn điện */}
          <div className="mb-2 grid grid-cols-3 gap-1">
            {[
              { id: 'ac' as PowerMode, label: 'Điện lưới', icon: Zap },
              { id: 'ups' as PowerMode, label: 'Pin sạc', icon: BatteryCharging },
              { id: 'blackout' as PowerMode, label: 'Mất điện', icon: PowerOff },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => onChangePowerMode(id)}
                className={`flex items-center justify-center gap-1 rounded-lg border py-1 text-[11px] font-semibold transition ${
                  powerMode === id
                    ? id === 'blackout'
                      ? 'border-rose-500 bg-rose-50 text-rose-700'
                      : 'border-sky-600 bg-sky-50 text-sky-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            ))}
          </div>

          {/* Tắt / Mở mạng cả 3 máy */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={onSimulateTotalOutage}
              className="flex items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
            >
              <WifiOff className="h-3 w-3" />
              Ngắt mạng tất cả
            </button>
            <button
              onClick={onRestoreAllNetwork}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <RefreshCw className="h-3 w-3" />
              Khôi phục mạng
            </button>
          </div>

          {backfillTimer.active && (
            <div className="mt-2 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-200">
              Đang tự động đẩy bù dữ liệu đã lưu về Server...
            </div>
          )}
        </div>

        {/* 3. Dropdown thao tác cho từng con ESP (Con 1, Con 2, Con 3) */}
        <div className="space-y-2">
          <div className="px-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Chọn thiết bị để thao tác (3 Node)
          </div>

          {nodes.map((node, index) => {
            const isOpen = expandedId === node.id;
            const isSelected = selectedNodeId === node.id;

            const statusBadge = !node.powerOn
              ? { text: 'Tắt nguồn', cls: 'bg-slate-200 text-slate-700' }
              : node.activeRoute === 'direct'
                ? { text: 'Online', cls: 'bg-emerald-100 text-emerald-800' }
                : node.activeRoute.startsWith('mesh:')
                  ? { text: 'Chuyển tiếp', cls: 'bg-amber-100 text-amber-800' }
                  : { text: 'Mất mạng', cls: 'bg-rose-100 text-rose-800' };

            return (
              <div
                key={node.id}
                className={`overflow-hidden rounded-xl border bg-white shadow-sm transition ${
                  isSelected ? 'border-sky-500 ring-1 ring-sky-200' : 'border-slate-200'
                }`}
              >
                {/* Dropdown Header */}
                <button
                  type="button"
                  onClick={() => handleToggleAccordion(node.id)}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-slate-900">
                        {index + 1}. {node.maNode}
                      </span>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}>
                        {statusBadge.text}
                      </span>
                      {node.flashQueue.length > 0 && (
                        <span className="rounded bg-orange-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-800">
                          Lưu tạm: {node.flashQueue.length}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">
                      {node.zone} • <span className="font-mono font-semibold text-slate-700">{node.currentTemp.toFixed(1)}°C</span> /{' '}
                      <span className="font-mono font-semibold text-slate-700">{node.currentRh.toFixed(1)}%</span>
                      <span
                        className={`ml-1.5 font-mono text-[10px] ${
                          node.dewPoint > node.currentTemp ? 'font-bold text-red-600' : 'text-slate-400'
                        }`}
                      >
                        (Td:{node.dewPoint.toFixed(1)}°C | AH:{node.absHumidity.toFixed(1)}g)
                      </span>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {/* Dropdown Body */}
                {isOpen && (
                  <div className="space-y-2.5 border-t border-slate-100 bg-slate-50/60 p-3">
                    {/* Bật/tắt Wi-Fi & Nguồn */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => onToggleDirectOnline(node.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-semibold ${
                          node.directOnline
                            ? 'border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50'
                            : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                        }`}
                      >
                        {node.directOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                        {node.directOnline ? 'Wi-Fi: Bật' : 'Wi-Fi: Tắt'}
                      </button>

                      <button
                        onClick={() => onToggleNodePower(node.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-semibold ${
                          node.powerOn
                            ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                            : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        {node.powerOn ? 'Nguồn: Bật' : 'Nguồn: Tắt'}
                      </button>
                    </div>

                    {/* Thanh kéo chỉnh nhiệt độ */}
                    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-600">Chỉnh nhiệt độ thử nghiệm</span>
                        <span className="font-mono font-bold text-sky-700">{node.baseTemp.toFixed(1)} °C</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={35}
                        step={0.5}
                        value={node.baseTemp}
                        onChange={(e) => onSetBaseTemp(node.id, parseFloat(e.target.value))}
                        className="h-1.5 w-full cursor-pointer accent-sky-600"
                      />
                    </div>

                    {/* Các nút thử nghiệm dễ hiểu */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => onSimulateBackfillOutage(node.id, 90)}
                        className="flex items-center justify-center gap-1 rounded-lg border border-orange-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-orange-700 hover:bg-orange-50"
                      >
                        <Database className="h-3 w-3" />
                        Thử mất mạng 15p (90 mẫu)
                      </button>

                      <button
                        onClick={() => onSimulatePowerCut30s(node.id)}
                        className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <PowerOff className="h-3 w-3" />
                        Thử rút nguồn 30s
                      </button>

                      <button
                        onClick={() => onSimulateDoorPulse(node.id)}
                        className="col-span-2 flex items-center justify-center gap-1 rounded-lg border border-amber-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-50"
                      >
                        <DoorOpen className="h-3.5 w-3.5" />
                        Thử mở cửa tủ 90s (nhiệt tăng tạm thời)
                      </button>
                    </div>

                    {/* Chỉ hiện nút kiểm tra cảm biến nếu đang chọn SHT31 */}
                    {node.sensorModel === 'SHT31' && (
                      <button
                        onClick={() => onRunHeaterTest(node.id)}
                        disabled={node.heaterTesting}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <Flame className="h-3.5 w-3.5" />
                        {node.heaterTesting ? 'Đang kiểm tra cảm biến...' : 'Kiểm tra cảm biến (SHT31)'}
                      </button>
                    )}

                    {/* Heartbeat 30s/90s + Giả lập lỗi cảm biến (gọn) */}
                    <div className="space-y-1.5 border-t border-slate-200 pt-2">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-semibold text-slate-600">Heartbeat (30s):</span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono font-bold ${
                            node.hbOfflineAlert
                              ? 'bg-red-100 text-red-700'
                              : node.hbMissedSec > 0
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {node.hbOfflineAlert
                            ? 'NODE_OFFLINE (≥90s)'
                            : node.hbMissedSec > 0
                              ? `Miss ${node.hbMissedSec}/90s`
                              : 'OK (30s)'}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { id: 'none', label: 'Bình thường' },
                            { id: 'physics_error', label: 'Lỗi Td>T' },
                            { id: 'heater_stuck', label: 'Kẹt SHT31' },
                            { id: 'cross_check_drift', label: 'Trôi chéo' },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            onClick={() => onSetFault(node.id, f.id)}
                            className={`rounded border px-1 py-1 text-[10px] font-semibold transition ${
                              node.faultMode === f.id
                                ? f.id === 'none'
                                  ? 'border-slate-700 bg-slate-800 text-white'
                                  : 'border-red-600 bg-red-600 text-white'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
