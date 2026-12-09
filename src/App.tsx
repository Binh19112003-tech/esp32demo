import React, { useState } from 'react';
import { LayoutDashboard, Terminal } from 'lucide-react';
import { WorkbenchScene } from './components/scene/WorkbenchScene';
import { ControlSidebar } from './components/ui/ControlSidebar';
import { DashboardModal } from './components/ui/DashboardModal';
import { useSimulationEngine } from './simulation/useSimulationEngine';
import { EspNodeId } from './types/simulation';

export function App() {
  const sim = useSimulationEngine();
  const [selectedNodeId, setSelectedNodeId] = useState<EspNodeId>('esp-1');
  const [dashboardOpen, setDashboardOpen] = useState(false);

  const latestLog = sim.logs[0];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#FAF5EC] text-slate-900">
      {/* Left: 3D Isometric Workbench */}
      <div className="relative flex-1">
        <WorkbenchScene
          nodes={sim.nodes}
          piOnline={sim.piOnline}
          powerMode={sim.powerMode}
          dbCount={sim.dbRecords.length}
          packets={sim.packets}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
          onTogglePi={sim.togglePiOnline}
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

      {/* Right: Simulation & Fault Injection Controls */}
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

      {/* Fullscreen Dashboard Modal */}
      <DashboardModal
        open={dashboardOpen}
        onClose={() => setDashboardOpen(false)}
        nodes={sim.nodes}
        piOnline={sim.piOnline}
        flashInterval={sim.flashInterval}
        dbRecords={sim.dbRecords}
        apiLogs={sim.apiLogs}
        logs={sim.logs}
        auditTrail={sim.auditTrail}
        onRecordAudit={sim.pushAudit}
        crossCheckAlert={sim.crossCheckAlert}
      />
    </div>
  );
}

export default App;
