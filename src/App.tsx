import React, { useEffect, useState } from 'react';
import { LayoutDashboard, Terminal } from 'lucide-react';
import { WorkbenchScene } from './components/scene/WorkbenchScene';
import { ControlSidebar } from './components/ui/ControlSidebar';
import { DashboardModal } from './components/ui/DashboardModal';
import { LiveSidebar } from './components/ui/LiveSidebar';
import { useLiveData } from './live/useLiveData';
import { useSimulationEngine } from './simulation/useSimulationEngine';
import { AuditEntry, EspNodeId, SystemLog } from './types/simulation';

export function App() {
  const sim = useSimulationEngine();
  const [selectedNodeId, setSelectedNodeId] = useState<EspNodeId>('esp-1');
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [mode, setMode] = useState<'sim' | 'live'>('sim');
  const isLive = mode === 'live';
  const live = useLiveData(isLive, sim.nodes);

  // Live: dừng mô phỏng để sim.nodes đứng yên (chỉ dùng làm khung vị trí 3D) và không tốn CPU
  const { setRunning } = sim;
  useEffect(() => setRunning(!isLive), [isLive, setRunning]);

  const nodes = isLive ? live.nodes : sim.nodes;
  const dbRecords = isLive ? live.dbRecords : sim.dbRecords;
  const piOnline = isLive ? live.online : sim.piOnline;

  const liveLog: SystemLog | undefined = isLive
    ? {
        id: 'live',
        time: live.lastOk ? new Date(live.lastOk).toLocaleTimeString('vi-VN', { hour12: false }) : '--:--:--',
        source: 'LIVE',
        level: live.error ? 'error' : 'info',
        message: live.error ?? `GET /api/nodes • ${live.apiNodes.filter((n) => n.online).length}/${live.apiNodes.length} node online`,
      }
    : undefined;
  const latestLog = isLive ? liveLog : sim.logs[0];
  // Live: audit trail = nhật ký sự kiện server ghi (tab Audit + báo cáo PDF/CSV GSP)
  const auditTrail: AuditEntry[] = isLive
    ? live.events.map((e) => ({
        id: String(e.id),
        time: e.thoiGian,
        user: 'gateway',
        action: e.loai,
        target: e.maNode,
        detail: e.chiTiet,
      }))
    : sim.auditTrail;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#FAF5EC] text-slate-900">
      {/* Left: 3D Isometric Workbench */}
      <div className="relative flex-1">
        <WorkbenchScene
          nodes={nodes}
          piOnline={piOnline}
          powerMode={isLive ? 'ac' : sim.powerMode}
          dbCount={dbRecords.length}
          packets={isLive ? [] : sim.packets}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
          onTogglePi={isLive ? () => {} : sim.togglePiOnline}
          onOpenDashboard={() => setDashboardOpen(true)}
        />

        {/* Top-Left Floating Legend & Dashboard Trigger */}
        <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap items-center gap-2">
          <button
            onClick={() => setDashboardOpen(true)}
            className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-300 bg-white/95 px-3.5 py-2 text-xs font-bold text-slate-900 shadow-md transition hover:border-orange-500 hover:bg-white"
          >
            <LayoutDashboard className="h-4 w-4 text-orange-600" />
            Mở Dashboard (iot-server.local)
          </button>

          <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-slate-300 bg-white/95 p-1 text-xs font-bold shadow-md">
            {(
              [
                ['sim', 'Mô phỏng'],
                ['live', 'Live (API)'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-lg px-2.5 py-1 ${
                  mode === m ? (m === 'live' ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white') : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              Direct LAN
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
              Mesh Relay
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              ACK (Xóa Flash)
            </span>
          </div>
        </div>

        {/* Bottom-Left Live Serial Ticker */}
        {latestLog && (
          <div className="pointer-events-none absolute bottom-4 left-4 right-4 max-w-2xl">
            <div className="flex items-center gap-2 rounded-xl border border-slate-700/60 bg-slate-900/90 px-3.5 py-2 font-mono text-[11px] text-slate-100 shadow-lg backdrop-blur">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-orange-400" />
              <span className="shrink-0 text-slate-400">[{latestLog.time}]</span>
              <span className="shrink-0 font-bold text-sky-400">[{latestLog.source}]</span>
              <span className="truncate">{latestLog.message}</span>
            </div>
          </div>
        )}
      </div>

      {/* Right: Live -> trạng thái thật; Mô phỏng -> nút tiêm lỗi/kịch bản */}
      {isLive ? (
        <LiveSidebar apiNodes={live.apiNodes} events={live.events} error={live.error} lastOk={live.lastOk} />
      ) : (
      <ControlSidebar
        nodes={sim.nodes}
        selectedNodeId={selectedNodeId}
        onSelectNode={setSelectedNodeId}
        piOnline={sim.piOnline}
        onTogglePi={sim.togglePiOnline}
        sensorProfile={sim.sensorProfile}
        onChangeSensorProfile={sim.changeSensorProfile}
        powerMode={sim.powerMode}
        onChangePowerMode={sim.changePowerMode}
        flashInterval={sim.flashInterval}
        onChangeFlashInterval={sim.changeFlashInterval}
        alertDelayMinutes={sim.alertDelayMinutes}
        onChangeAlertDelay={sim.setAlertDelayMinutes}
        backfillTimer={sim.backfillTimer}
        onSimulateMeshOutage={sim.simulateMeshOutage}
        onSimulateTotalOutage={sim.simulateTotalNetworkOutage}
        onRestoreAllNetwork={sim.restoreAllNetwork}
        onToggleNodeDoor={sim.toggleNodeDoor}
        onToggleNodePower={sim.toggleNodePower}
        onSimulateDoorPulse={sim.simulateDoorPulse}
        onSimulateBackfillOutage={sim.simulateBackfillOutage}
        onSimulatePowerCut30s={sim.simulatePowerCut30s}
        onGenerate30MinCsv={sim.generate30MinCsvDataset}
        running={sim.running}
        onToggleRunning={() => sim.setRunning((r) => !r)}
        speed={sim.speed}
        onChangeSpeed={sim.setSpeed}
        simSeconds={sim.simSeconds}
        calibrationDaysLeft={sim.calibrationDaysLeft}
        onResetCalibration={sim.resetCalibration}
        crossCheckAlert={sim.crossCheckAlert}
        onToggleDirectOnline={sim.toggleDirectOnline}
        onSetBaseTemp={sim.setNodeBaseTemp}
        onSetFault={sim.setNodeFault}
        onRunHeaterTest={sim.runHeaterTest}
      />
      )}

      {/* Fullscreen Dashboard Modal */}
      <DashboardModal
        open={dashboardOpen}
        onClose={() => setDashboardOpen(false)}
        live={isLive}
        nodes={nodes}
        piOnline={piOnline}
        flashInterval={sim.flashInterval}
        dbRecords={dbRecords}
        apiLogs={isLive ? [] : sim.apiLogs}
        logs={isLive ? [] : sim.logs}
        auditTrail={auditTrail}
        onRecordAudit={sim.pushAudit}
        crossCheckAlert={isLive ? null : sim.crossCheckAlert}
      />
    </div>
  );
}

export default App;
