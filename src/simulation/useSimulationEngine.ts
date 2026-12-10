import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertDelayMinutes,
  ApiExchangeLog,
  AuditEntry,
  BackfillTimerState,
  EspNodeId,
  EspNodeState,
  FaultMode,
  FLASH_CONFIG,
  FlashInterval,
  FlashRecord,
  PacketVisual,
  PiDatabaseRecord,
  PowerMode,
  RouteStatus,
  SystemLog,
} from '../types/simulation';

const LITTLEFS_STORAGE_KEY = 'esp32_littlefs_v1';

function loadLittleFsQueues(): Partial<Record<EspNodeId, FlashRecord[]>> {
  try {
    const raw = localStorage.getItem(LITTLEFS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<EspNodeId, FlashRecord[]>>;
  } catch {
    return {};
  }
}

function saveLittleFsQueues(nodes: EspNodeState[]) {
  try {
    const payload: Record<string, FlashRecord[]> = {};
    for (const n of nodes) {
      payload[n.id] = n.flashQueue;
    }
    localStorage.setItem(LITTLEFS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export const PI_POSITION: [number, number, number] = [2.9, 0, -1.6];
export const MONITOR_POSITION: [number, number, number] = [3.1, 0, 1.8];

function calcDewPoint(temp: number, rh: number): number {
  const safeRh = Math.max(1, Math.min(100, rh));
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(safeRh / 100) + (a * temp) / (b + temp);
  return Number(((b * alpha) / (a - alpha)).toFixed(2));
}

function calcAbsHumidity(temp: number, rh: number): number {
  const safeRh = Math.max(1, Math.min(100, rh));
  return Number(
    ((6.112 * Math.exp((17.67 * temp) / (temp + 243.5)) * safeRh * 2.1674) / (273.15 + temp)).toFixed(2)
  );
}

function dist3D(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function nowTimeStr(): string {
  return new Date().toLocaleTimeString('vi-VN', { hour12: false });
}

function formatApiTimestamp(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const INITIAL_NODES: EspNodeState[] = [
  {
    id: 'esp-1',
    maNode: 'ESP01',
    name: 'ESP01 (Node 1)',
    zone: 'Tủ Kit Xét Nghiệm (A)',
    sensorModel: 'DHT11',
    position: [-3.2, 0, -1.9],
    baseTemp: 6.1,
    baseRh: 32.5,
    tempRange: [2.0, 8.0],
    rhRange: [25.0, 60.0],
    currentTemp: 6.1,
    currentRh: 32.5,
    dewPoint: calcDewPoint(6.1, 32.5),
    absHumidity: calcAbsHumidity(6.1, 32.5),
    samples: [],
    flashQueue: [],
    directOnline: true,
    activeRoute: 'direct',
    buzzerActive: false,
    faultMode: 'none',
    physicsAlert: false,
    heaterTesting: false,
    heaterTestResult: 'idle',
    heaterDelta: 0,
    heartbeatCount: 1,
    lastAckTime: null,
    doorOpen: false,
    doorOpenedSec: 0,
    powerOn: true,
    excursionSeconds: 0,
    softWarning: false,
    alarmConfirmed: false,
    offlineSeconds: 0,
    softApActive: false,
    hbMissedSec: 0,
    hbOfflineAlert: false,
  },
  {
    id: 'esp-2',
    maNode: 'ESP02',
    name: 'ESP02 (Node 2)',
    zone: 'Tủ Bảo Quản (B)',
    sensorModel: 'DHT11',
    position: [-1.1, 0, 1.4],
    baseTemp: 6.0,
    baseRh: 33.0,
    tempRange: [2.0, 8.0],
    rhRange: [25.0, 60.0],
    currentTemp: 6.0,
    currentRh: 33.0,
    dewPoint: calcDewPoint(6.0, 33.0),
    absHumidity: calcAbsHumidity(6.0, 33.0),
    samples: [],
    flashQueue: [],
    directOnline: true,
    activeRoute: 'direct',
    buzzerActive: false,
    faultMode: 'none',
    physicsAlert: false,
    heaterTesting: false,
    heaterTestResult: 'idle',
    heaterDelta: 0,
    heartbeatCount: 1,
    lastAckTime: null,
    doorOpen: false,
    doorOpenedSec: 0,
    powerOn: true,
    excursionSeconds: 0,
    softWarning: false,
    alarmConfirmed: false,
    offlineSeconds: 0,
    softApActive: false,
    hbMissedSec: 0,
    hbOfflineAlert: false,
  },
  {
    id: 'esp-3',
    maNode: 'ESP03',
    name: 'ESP03 (Node 3)',
    zone: 'Phòng Hóa Chất (C)',
    sensorModel: 'DHT11',
    position: [-3.3, 0, 2.1],
    baseTemp: 21.4,
    baseRh: 48.0,
    tempRange: [18.0, 24.0],
    rhRange: [30.0, 60.0],
    currentTemp: 21.4,
    currentRh: 48.0,
    dewPoint: calcDewPoint(21.4, 48.0),
    absHumidity: calcAbsHumidity(21.4, 48.0),
    samples: [],
    flashQueue: [],
    directOnline: true,
    activeRoute: 'direct',
    buzzerActive: false,
    faultMode: 'none',
    physicsAlert: false,
    heaterTesting: false,
    heaterTestResult: 'idle',
    heaterDelta: 0,
    heartbeatCount: 1,
    lastAckTime: null,
    doorOpen: false,
    doorOpenedSec: 0,
    powerOn: true,
    excursionSeconds: 0,
    softWarning: false,
    alarmConfirmed: false,
    offlineSeconds: 0,
    softApActive: false,
    hbMissedSec: 0,
    hbOfflineAlert: false,
  },
];

export function resolveRoute(
  node: EspNodeState,
  allNodes: EspNodeState[],
  piOnline: boolean
): RouteStatus {
  if (!piOnline || !node.powerOn) return 'offline';
  if (node.directOnline) return 'direct';

  // Mesh fallback: find nearest online sibling node connected to Server
  let bestSibling: EspNodeState | null = null;
  let bestDist = Infinity;
  for (const candidate of allNodes) {
    if (candidate.id === node.id) continue;
    if (!candidate.directOnline || !candidate.powerOn) continue;
    const d = dist3D(node.position, candidate.position);
    if (d < bestDist) {
      bestDist = d;
      bestSibling = candidate;
    }
  }

  if (bestSibling) {
    return `mesh:${bestSibling.id}` as RouteStatus;
  }
  return 'offline';
}

export function useSimulationEngine() {
  const [nodes, setNodes] = useState<EspNodeState[]>(() => {
    const saved = loadLittleFsQueues();
    return INITIAL_NODES.map((n) => ({
      ...n,
      flashQueue: saved[n.id] ?? [],
    }));
  });
  const [piOnline, setPiOnline] = useState(true);
  const [sensorProfile, setSensorProfile] = useState<'DHT11' | 'SHT31'>('DHT11');
  const [powerMode, setPowerMode] = useState<PowerMode>('ac');
  const [flashInterval, setFlashInterval] = useState<FlashInterval>('10s');
  const [alertDelayMinutes, setAlertDelayMinutes] = useState<AlertDelayMinutes>(5);
  const [backfillTimer, setBackfillTimer] = useState<BackfillTimerState>({
    active: false,
    startTimeMs: null,
    initialCount: 0,
    lastDurationSec: null,
    lastRecordsSynced: 0,
  });
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState<1 | 5 | 20>(5);
  const [simSeconds, setSimSeconds] = useState(0);
  const [dbRecords, setDbRecords] = useState<PiDatabaseRecord[]>([]);
  const [apiLogs, setApiLogs] = useState<ApiExchangeLog[]>([]);
  const [packets, setPackets] = useState<PacketVisual[]>([]);
  const apiSeqRef = useRef(1);
  const [logs, setLogs] = useState<SystemLog[]>([
    {
      id: 'init-1',
      time: nowTimeStr(),
      source: 'ENTERPRISE-VM',
      level: 'info',
      message: 'Khởi động Container IoT-GSP trên Server Doanh Nghiệp (DB + LAN API). Đang lắng nghe 3 node ESP32...',
    },
  ]);
  const [calibrationDaysLeft, setCalibrationDaysLeft] = useState(24);
  const [crossCheckAlert, setCrossCheckAlert] = useState<string | null>(null);
  const [auditTrail, setAuditTrail] = useState<AuditEntry[]>([
    {
      id: 'audit-init',
      time: nowTimeStr(),
      user: 'admin@hospital.local',
      action: 'LOGIN',
      target: 'iot-server.local',
      detail: 'Đăng nhập phiên giám sát GSP & kiểm tra 3 Node ESP32.',
    },
  ]);

  const pushAudit = useCallback((action: string, target: string, detail: string) => {
    setAuditTrail((prev) => [
      {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        time: nowTimeStr(),
        user: 'admin@hospital.local',
        action,
        target,
        detail,
      },
      ...prev.slice(0, 79),
    ]);
  }, []);

  const piOnlineRef = useRef(piOnline);
  piOnlineRef.current = piOnline;

  const powerModeRef = useRef(powerMode);
  powerModeRef.current = powerMode;

  const flashIntervalRef = useRef(flashInterval);
  flashIntervalRef.current = flashInterval;

  const alertDelayRef = useRef(alertDelayMinutes);
  alertDelayRef.current = alertDelayMinutes;

  const backfillRef = useRef(backfillTimer);
  backfillRef.current = backfillTimer;

  const autoHeaterTriggeredRef = useRef(false);
  const runHeaterTestRef = useRef<(id: EspNodeId) => void>(() => {});

  // Persist LittleFS queues across power cuts & browser reloads
  useEffect(() => {
    saveLittleFsQueues(nodes);
  }, [nodes]);

  const pushLog = useCallback(
    (source: string, level: SystemLog['level'], message: string) => {
      setLogs((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          time: nowTimeStr(),
          source,
          level,
          message,
        },
        ...prev.slice(0, 59),
      ]);
    },
    []
  );

  const spawnPacket = useCallback(
    (points: [number, number, number][], kind: PacketVisual['kind'], durationMs = 950) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setPackets((prev) => [
        ...prev.filter((p) => Date.now() - p.createdAt < p.durationMs + 200),
        { id, points, kind, createdAt: Date.now(), durationMs },
      ]);
    },
    []
  );

  // Recompute routes whenever piOnline or directOnline changes
  useEffect(() => {
    setNodes((prev) =>
      prev.map((n) => ({
        ...n,
        activeRoute: resolveRoute(n, prev, piOnline),
      }))
    );
  }, [piOnline]);

  // Main simulation heartbeat (1 simulated second per tick interval)
  useEffect(() => {
    if (!running) return;
    const intervalMs = Math.max(50, Math.round(1000 / speed));

    const timer = setInterval(() => {
      setSimSeconds((s) => s + 1);
    }, intervalMs);

    return () => clearInterval(timer);
  }, [running, speed]);

  // Execute 10s sampling & 60s Flash write + Store-and-Forward ACK
  useEffect(() => {
    if (simSeconds === 0) return;
    if (powerModeRef.current === 'blackout') return;

    const isSampleTick = simSeconds % 10 === 0;
    const isFlushTick =
      flashIntervalRef.current === '10s' ? simSeconds % 10 === 0 : simSeconds % 60 === 0;

    setNodes((prevNodes) => {
      let anyCrossCheckError: string | null = null;

      const updated = prevNodes.map((node) => {
        if (!node.powerOn) {
          const nextHbMiss = isSampleTick ? node.hbMissedSec + 10 : node.hbMissedSec;
          const nextHbAlert = nextHbMiss >= 90;
          if (nextHbAlert && !node.hbOfflineAlert) {
            pushLog(node.maNode, 'error', `HEARTBEAT TIMEOUT (90s): Miss 3 gói Heartbeat liên tiếp → NODE_OFFLINE!`);
            pushAudit('NODE_OFFLINE', node.maNode, 'Mất 3 gói Heartbeat liên tiếp (90s timeout).');
          }
          return {
            ...node,
            activeRoute: 'offline' as RouteStatus,
            buzzerActive: false,
            softWarning: false,
            alarmConfirmed: false,
            samples: [],
            hbMissedSec: nextHbMiss,
            hbOfflineAlert: nextHbAlert,
          };
        }

        const route = resolveRoute(node, prevNodes, piOnlineRef.current);

        if (!isSampleTick) {
          return { ...node, activeRoute: route };
        }

        // Simulate door thermodynamics: open door -> warm air rushes in (+5..7°C), closed -> cooling returns to baseTemp
        const targetTemp = node.doorOpen
          ? Math.min(node.baseTemp + 6.8, node.tempRange[1] + 4.5)
          : node.baseTemp;
        const stepDelta = node.doorOpen ? 0.95 : -0.85;
        let driftedTemp = node.currentTemp;
        if (node.doorOpen) {
          driftedTemp = Math.min(targetTemp, node.currentTemp + stepDelta);
        } else {
          driftedTemp =
            node.currentTemp > node.baseTemp + 0.35
              ? Math.max(node.baseTemp, node.currentTemp + stepDelta)
              : node.baseTemp;
        }

        let noiseT = (Math.random() - 0.5) * 0.25;
        let noiseRh = (Math.random() - 0.5) * 0.8;
        let nextTemp = Number((driftedTemp + noiseT + node.heaterDelta).toFixed(2));
        const doorRhBump = node.doorOpen ? 6.0 : 0;
        let nextRh = Number(
          Math.max(10, Math.min(99, node.baseRh + doorRhBump + noiseRh - node.heaterDelta * 2.5)).toFixed(2)
        );

        if (node.faultMode === 'cross_check_drift' && node.id === 'esp-2') {
          nextTemp = Number((nextTemp + 2.4).toFixed(2));
          nextRh = Number((nextRh + 9.5).toFixed(2));
        }

        let dew = calcDewPoint(nextTemp, nextRh);
        const nextAh = calcAbsHumidity(nextTemp, nextRh);
        let physicsAlert = false;

        if (node.faultMode === 'physics_error') {
          // Physically impossible: Dew point higher than ambient temperature or |ΔAH| jump
          dew = Number((nextTemp + 3.8).toFixed(2));
          physicsAlert = true;
        } else if (Math.abs(nextAh - node.absHumidity) > 5.0 && !node.doorOpen && !node.heaterTesting) {
          physicsAlert = true;
        }

        const outOfThreshold =
          nextTemp < node.tempRange[0] ||
          nextTemp > node.tempRange[1] ||
          nextRh < node.rhRange[0] ||
          nextRh > node.rhRange[1];

        // Alert Delay (Debounce) + Cooling-Recovery Slope (Eq. 5: door=CLOSED && dT/dt >= 0)
        const delayThresholdSec = alertDelayRef.current * 60;
        const nextExcursionSec = outOfThreshold ? node.excursionSeconds + 10 : 0;
        const closedAndNotCooling =
          !node.doorOpen && node.excursionSeconds > 0 && nextTemp >= node.currentTemp + 0.05;
        let nextSoftWarning = false;
        let nextAlarmConfirmed = false;

        if (outOfThreshold) {
          if (nextExcursionSec >= delayThresholdSec || closedAndNotCooling) {
            nextAlarmConfirmed = true;
            if (!node.alarmConfirmed) {
              pushLog(
                node.maNode,
                'error',
                closedAndNotCooling
                  ? `CẢNH BÁO THẬT (dT/dt ≥ 0): Cửa đã đóng nhưng nhiệt không giảm (${nextTemp}°C)!`
                  : `CẢNH BÁO THẬT: Vượt ngưỡng liên tục ≥ ${alertDelayRef.current} phút (${nextTemp}°C)! Kích hoạt còi & báo động.`
              );
              pushAudit(
                'ALARM_CONFIRMED',
                node.maNode,
                closedAndNotCooling
                  ? `Đóng cửa nhưng dT/dt ≥ 0 (${nextTemp}°C).`
                  : `Vượt ngưỡng liên tục ${alertDelayRef.current} phút (${nextTemp}°C).`
              );
            }
          } else {
            nextSoftWarning = true;
          }
        } else if (node.softWarning) {
          pushLog(
            node.maNode,
            'ack',
            `Nhiệt độ về ngưỡng an toàn (${nextTemp}°C) trước độ trễ ${alertDelayRef.current}p → Đã chặn báo giả (False Alarm).`
          );
        }

        // Auto-Fallback SoftAP after >30s offline + Heartbeat 30s/90s timeout
        const nextOfflineSec = route === 'offline' ? node.offlineSeconds + 10 : 0;
        const nextSoftAp = nextOfflineSec >= 30;
        if (nextSoftAp && !node.softApActive) {
          pushLog(
            node.maNode,
            'warn',
            `Mất mạng > 30s → Tự bật Auto-Fallback SoftAP (${node.maNode}_RESCUE_AP) phục vụ xem tại chỗ!`
          );
        }
        const nextHbMiss = route === 'offline' ? node.hbMissedSec + 10 : 0;
        const nextHbAlert = nextHbMiss >= 90;
        if (nextHbAlert && !node.hbOfflineAlert) {
          pushLog(node.maNode, 'error', `HEARTBEAT TIMEOUT (90s): Miss 3 gói Heartbeat → NODE_OFFLINE!`);
          pushAudit('NODE_OFFLINE', node.maNode, 'Mất 3 gói Heartbeat liên tiếp (90s timeout).');
        }

        const nextSamples = [
          ...node.samples,
          { temp: nextTemp, rh: nextRh, ts: Date.now() },
        ].slice(-6);

        let nextQueue = [...node.flashQueue];

        // Write 12-byte binary struct to LittleFS Flash Queue (10s or 60s mode)
        if (isFlushTick && nextSamples.length > 0 && nextQueue.length < FLASH_CONFIG.maxRecords) {
          const sourceSamples =
            flashIntervalRef.current === '10s' ? [nextSamples[nextSamples.length - 1]] : nextSamples;
          const temps = sourceSamples.map((s) => s.temp);
          const rhs = sourceSamples.map((s) => s.rh);
          const record = {
            id: `${node.id}-${simSeconds}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            nodeId: node.id,
            zone: node.zone,
            avgTemp: Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(2)),
            minTemp: Math.min(...temps),
            maxTemp: Math.max(...temps),
            avgRh: Number((rhs.reduce((a, b) => a + b, 0) / rhs.length).toFixed(2)),
            minRh: Math.min(...rhs),
            maxRh: Math.max(...rhs),
            ts: Date.now(),
            samplesCount: sourceSamples.length,
            heartbeat: node.heartbeatCount + 1,
          };
          nextQueue.push(record);
        }

        return {
          ...node,
          currentTemp: nextTemp,
          currentRh: nextRh,
          dewPoint: dew,
          absHumidity: nextAh,
          samples: isFlushTick ? [] : nextSamples,
          flashQueue: nextQueue,
          activeRoute: route,
          doorOpenedSec: node.doorOpen ? node.doorOpenedSec + 10 : 0,
          excursionSeconds: nextExcursionSec,
          softWarning: nextSoftWarning,
          alarmConfirmed: nextAlarmConfirmed,
          offlineSeconds: nextOfflineSec,
          softApActive: nextSoftAp,
          hbMissedSec: nextHbMiss,
          hbOfflineAlert: nextHbAlert,
          buzzerActive: nextAlarmConfirmed || physicsAlert,
          physicsAlert,
          heartbeatCount: isFlushTick ? node.heartbeatCount + 1 : node.heartbeatCount,
        };
      });

      // Tầng 2: Cross-check Node 1 & Node 2 in Kho Thuốc Lạnh -> Auto trigger Heater Test
      const n1 = updated.find((n) => n.id === 'esp-1');
      const n2 = updated.find((n) => n.id === 'esp-2');
      if (n1 && n2) {
        const diffT = Math.abs(n1.currentTemp - n2.currentTemp);
        const diffRh = Math.abs(n1.currentRh - n2.currentRh);
        if (diffT > 1.0 || diffRh > 4.5) {
          anyCrossCheckError = `Kiểm tra chéo Kho Thuốc: ΔT = ${diffT.toFixed(2)}°C, ΔRH = ${diffRh.toFixed(1)}% (Vượt > 2x sai số → Tự kích hoạt Heater Test!)`;
          if (!autoHeaterTriggeredRef.current && !n1.heaterTesting && !n2.heaterTesting) {
            autoHeaterTriggeredRef.current = true;
            setTimeout(() => {
              runHeaterTestRef.current('esp-1');
              runHeaterTestRef.current('esp-2');
            }, 200);
          }
        } else {
          autoHeaterTriggeredRef.current = false;
        }
      }
      setCrossCheckAlert(anyCrossCheckError);

      // Store-and-Forward Transmission & ACK when Pi is reachable (directly or via Mesh)
      if (piOnlineRef.current) {
        const nodesAfterAck = updated.map((node) => {
          if (node.flashQueue.length === 0 || node.activeRoute === 'offline') {
            return node;
          }

          // Send oldest queued record (Backfill!)
          const recordToSend = node.flashQueue[0];
          const remainingQueue = node.flashQueue.slice(1);

          let routePoints: [number, number, number][] = [node.position, PI_POSITION];
          let routeLabel = 'Direct → Pi';
          let packetKind: PacketVisual['kind'] = 'data';

          if (node.activeRoute.startsWith('mesh:')) {
            const relayId = node.activeRoute.split(':')[1] as EspNodeId;
            const relayNode = updated.find((r) => r.id === relayId);
            if (relayNode) {
              routePoints = [node.position, relayNode.position, PI_POSITION];
              routeLabel = `Mesh via ${relayNode.name} → Pi`;
              packetKind = 'mesh';
            }
          }

          spawnPacket(routePoints, packetKind, 750);
          setTimeout(() => {
            spawnPacket([...routePoints].reverse(), 'ack', 650);
          }, 350);

          setDbRecords((prevDb) => {
            const nextApiId = apiSeqRef.current++;
            const apiTs = formatApiTimestamp(new Date(recordToSend.ts));
            const reqPayload = {
              maNode: node.maNode,
              nhietDo: recordToSend.avgTemp,
              doAm: recordToSend.avgRh,
              thoiGian: apiTs,
            };
            const resPayload = {
              success: true,
              statusCode: 201,
              message: 'Đã nhận dữ liệu',
              data: { id: nextApiId, thoiGian: apiTs },
            };

            setApiLogs((prevApi) => [
              {
                id: `api-${nextApiId}-${Date.now()}`,
                time: nowTimeStr(),
                maNode: node.maNode,
                statusCode: 201,
                request: reqPayload,
                response: resPayload,
                fromQueue: remainingQueue.length > 0,
              },
              ...prevApi.slice(0, 29),
            ]);

            return prevDb.some((r) => r.nodeId === recordToSend.nodeId && r.thoiGianApi === apiTs)
              ? prevDb
              : [
                  {
                    id: recordToSend.id,
                    apiId: nextApiId,
                    nodeId: recordToSend.nodeId,
                    maNode: node.maNode,
                    zone: recordToSend.zone,
                    avgTemp: recordToSend.avgTemp,
                    minTemp: recordToSend.minTemp,
                    maxTemp: recordToSend.maxTemp,
                    avgRh: recordToSend.avgRh,
                    receivedAt: nowTimeStr(),
                    thoiGianApi: apiTs,
                    routeLabel,
                    ackSent: true,
                  },
                  ...prevDb.slice(0, 299),
                ];
          });

          pushLog(
            node.maNode,
            packetKind === 'mesh' ? 'warn' : 'ack',
            `[${routeLabel}] POST API → 201 "Đã nhận dữ liệu" (${recordToSend.avgTemp}°C / ${recordToSend.avgRh}%) • Flash còn: ${remainingQueue.length}.`
          );

          return {
            ...node,
            flashQueue: remainingQueue,
            lastAckTime: Date.now(),
          };
        });

        const totalRemaining = nodesAfterAck.reduce((acc, n) => acc + n.flashQueue.length, 0);
        if (totalRemaining > 1 && !backfillRef.current.active) {
          setBackfillTimer({
            active: true,
            startTimeMs: Date.now(),
            initialCount: totalRemaining + 1,
            lastDurationSec: backfillRef.current.lastDurationSec,
            lastRecordsSynced: backfillRef.current.lastRecordsSynced,
          });
        } else if (totalRemaining === 0 && backfillRef.current.active && backfillRef.current.startTimeMs) {
          const elapsedSec = Number(((Date.now() - backfillRef.current.startTimeMs) / 1000).toFixed(1));
          const syncedCount = backfillRef.current.initialCount;
          setBackfillTimer({
            active: false,
            startTimeMs: null,
            initialCount: 0,
            lastDurationSec: elapsedSec,
            lastRecordsSynced: syncedCount,
          });
          pushLog(
            'BACKFILL',
            'ack',
            `Hoàn tất Backfill ${syncedCount} bản ghi về Ton = 0 trong ${elapsedSec}s (0% trùng lặp)!`
          );
        }

        return nodesAfterAck;
      } else if (isFlushTick) {
        const modeLabel =
          flashIntervalRef.current === '10s'
            ? '10s/lần (12B struct • tối đa 13.8 ngày)'
            : '1 phút/lần (12B struct • tối đa 83.0 ngày)';
        const apiTs = formatApiTimestamp();
        setApiLogs((prevApi) => [
          {
            id: `api-err-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            time: nowTimeStr(),
            maNode: 'ALL',
            statusCode: 503,
            request: {
              maNode: 'ESP01',
              nhietDo: updated[0].currentTemp,
              doAm: updated[0].currentRh,
              thoiGian: apiTs,
            },
            response: {
              success: false,
              statusCode: 503,
              message: 'API thất bại (Mất kết nối) → Đã lưu vào LittleFS Flash Queue',
            },
            fromQueue: false,
          },
          ...prevApi.slice(0, 29),
        ]);
        pushLog(
          'LITTLEFS-FLASH',
          'error',
          `Gọi API doanh nghiệp thất bại! Đã lưu vào LittleFS [${modeLabel}].`
        );
      }

      return updated;
    });
  }, [simSeconds, pushLog, spawnPacket]);

  // Actions
  const toggleDirectOnline = useCallback(
    (id: EspNodeId) => {
      setNodes((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, directOnline: !n.directOnline } : n));
        const target = next.find((n) => n.id === id)!;
        const resolved = resolveRoute(target, next, piOnlineRef.current);
        if (!target.directOnline && resolved.startsWith('mesh:')) {
          pushLog(
            target.name,
            'warn',
            `Mất Wi-Fi/LAN trực tiếp! Tự động phát Mesh sang node gần nhất (${resolved.replace('mesh:', '').toUpperCase()}) để chuyển tiếp về Pi.`
          );
          pushAudit('NETWORK_CHANGE', target.name, 'Ngắt Wi-Fi trực tiếp → Chuyển sang Mesh Relay.');
        } else if (target.directOnline) {
          pushLog(target.name, 'info', 'Đã khôi phục kết nối trực tiếp tới Server Doanh Nghiệp.');
          pushAudit('NETWORK_CHANGE', target.name, 'Khôi phục Wi-Fi trực tiếp tới Server VM.');
        }
        return next.map((n) => ({
          ...n,
          activeRoute: resolveRoute(n, next, piOnlineRef.current),
        }));
      });
    },
    [pushLog]
  );

  const togglePiOnline = useCallback(() => {
    setPiOnline((prev) => {
      const next = !prev;
      pushLog(
        'ENTERPRISE-VM',
        next ? 'ack' : 'error',
        next
          ? 'Server Doanh Nghiệp (VM) ONLINE! Bắt đầu nhận dữ liệu gửi bù (Backfill) từ Flash các ESP32.'
          : 'Server Doanh Nghiệp (VM) OFFLINE! Toàn bộ ESP32 chuyển sang chế độ Store-and-Forward (lưu Flash + còi tại chỗ).'
      );
      pushAudit('GATEWAY_STATE', 'ENTERPRISE-VM', next ? 'Bật Server VM Online' : 'Ngắt kết nối Server VM');
      return next;
    });
  }, [pushLog]);

  const setNodeBaseTemp = useCallback(
    (id: EspNodeId, temp: number) => {
      setNodes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, baseTemp: temp, currentTemp: temp } : n))
      );
      pushAudit('SET_ENV_TEMP', id.toUpperCase(), `Điều chỉnh nhiệt độ giả lập thành ${temp.toFixed(1)}°C`);
    },
    [pushAudit]
  );

  const setNodeFault = useCallback(
    (id: EspNodeId, faultMode: FaultMode) => {
      setNodes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, faultMode } : n))
      );
      if (faultMode !== 'none') {
        pushLog(id.toUpperCase(), 'error', `Kích hoạt mô phỏng lỗi cảm biến: ${faultMode}`);
        pushAudit('FAULT_INJECT', id.toUpperCase(), `Kích hoạt lỗi cảm biến: ${faultMode}`);
      } else {
        pushLog(id.toUpperCase(), 'info', 'Đã đặt lại trạng thái cảm biến bình thường.');
        pushAudit('FAULT_CLEAR', id.toUpperCase(), 'Đặt lại trạng thái cảm biến bình thường.');
      }
    },
    [pushLog, pushAudit]
  );

  const runHeaterTest = useCallback(
    (id: EspNodeId) => {
      setNodes((prev) =>
        prev.map((n) =>
          n.id === id
            ? { ...n, heaterTesting: true, heaterTestResult: 'running', heaterDelta: n.faultMode === 'heater_stuck' ? 0 : 2.8 }
            : n
        )
      );
      pushLog(id.toUpperCase(), 'info', 'Bật SHT31 Internal Heater (3s) để tự kiểm tra sức khỏe cảm biến...');

      setTimeout(() => {
        setNodes((prev) =>
          prev.map((n) => {
            if (n.id !== id) return n;
            const passed = n.faultMode !== 'heater_stuck';
            pushLog(
              n.name,
              passed ? 'ack' : 'error',
              passed
                ? 'Heater Self-Test PASS: Nhiệt độ tăng +2.8°C & độ ẩm giảm đúng đặc tính vật lý.'
                : 'Heater Self-Test FAIL: Cảm biến không phản ứng khi bật sưởi — Nghi ngờ cảm biến chết/kẹt!'
            );
            return {
              ...n,
              heaterTesting: false,
              heaterTestResult: passed ? 'pass' : 'fail',
              heaterDelta: 0,
            };
          })
        );
      }, 2800);
    },
    [pushLog]
  );

  runHeaterTestRef.current = runHeaterTest;

  const changePowerMode = useCallback(
    (mode: PowerMode) => {
      setPowerMode(mode);
      if (mode === 'ac') {
        setPiOnline(true);
        pushLog(
          'POWER',
          'ack',
          'Đã khôi phục điện lưới (AC/PoE). Toàn bộ 3 ESP32 & Pi khởi động lại, tự động gửi bù dữ liệu còn trong Flash!'
        );
      } else if (mode === 'ups') {
        pushLog(
          'POWER',
          'warn',
          'MẤT ĐIỆN LƯỚI! Hệ thống tự chuyển sang Pin dự phòng / UPS: vẫn đo 10s, lưu Flash và kêu còi tại chỗ.'
        );
      } else {
        setPiOnline(false);
        pushLog(
          'POWER',
          'error',
          'SẬP NGUỒN HOÀN TOÀN (Không UPS)! Các Node ngừng đo nhưng toàn bộ bản ghi đã lưu trong Flash & DB được bảo toàn 100%.'
        );
      }
    },
    [pushLog]
  );

  const simulateMeshOutage = useCallback(() => {
    setPowerMode('ac');
    setPiOnline(true);
    setNodes((prev) => {
      const next = prev.map((n) =>
        n.id === 'esp-1' ? { ...n, directOnline: false } : { ...n, directOnline: true }
      );
      return next.map((n) => ({ ...n, activeRoute: resolveRoute(n, next, true) }));
    });
    pushLog(
      'SCENARIO',
      'warn',
      'Kịch bản: Mất Wi-Fi tại ESP32-Node 1 → Tự phát sóng Mesh (ESP-NOW) sang Node gần nhất (ESP32-Node 2) để về Pi!'
    );
  }, [pushLog]);

  const simulateTotalNetworkOutage = useCallback(() => {
    setPowerMode('ac');
    setPiOnline(false);
    pushLog(
      'SCENARIO',
      'error',
      'Kịch bản: Sập mạng toàn bộ / Mất kết nối Pi → Các ESP32 phát sóng dò tìm (Beacon) & lưu toàn bộ bản ghi vào Flash!'
    );
  }, [pushLog]);

  const restoreAllNetwork = useCallback(() => {
    setPowerMode('ac');
    setPiOnline(true);
    setNodes((prev) => {
      const next = prev.map((n) => ({ ...n, directOnline: true }));
      return next.map((n) => ({ ...n, activeRoute: resolveRoute(n, next, true) }));
    });
    pushLog(
      'SCENARIO',
      'ack',
      'Khôi phục toàn bộ mạng & nguồn điện! Các ESP32 đang gửi bù dữ liệu từ Flash về Server Doanh Nghiệp.'
    );
  }, [pushLog]);

  const changeFlashInterval = useCallback(
    (interval: FlashInterval) => {
      setFlashInterval(interval);
      const desc =
        interval === '10s'
          ? '10s ghi 1 lần (12B struct → 119,466 bản ghi = 13.8 ngày offline)'
          : '1 phút ghi 1 lần (12B struct → 119,466 bản ghi = 83.0 ngày offline)';
      pushLog('LITTLEFS', 'info', `Cấu hình chu kỳ ghi Flash: ${desc}`);
      pushAudit('FLASH_CONFIG', 'ESP32-LITTLEFS', desc);
    },
    [pushLog, pushAudit]
  );

  const toggleNodeDoor = useCallback(
    (id: EspNodeId) => {
      setNodes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const nextDoor = !n.doorOpen;
          pushLog(
            n.maNode,
            nextDoor ? 'warn' : 'info',
            nextDoor
              ? `Mở cửa ${n.zone} — Khí nóng tràn vào, nhiệt độ bắt đầu tăng (độ trễ báo động: ${alertDelayRef.current}p).`
              : `Đóng cửa ${n.zone} — Hệ thống làm lạnh kéo nhiệt độ về ngưỡng chuẩn.`
          );
          pushAudit('DOOR_STATE', n.maNode, nextDoor ? 'Mở cửa tủ/phòng' : 'Đóng cửa tủ/phòng');
          return { ...n, doorOpen: nextDoor, doorOpenedSec: 0 };
        })
      );
    },
    [pushLog, pushAudit]
  );

  const toggleNodePower = useCallback(
    (id: EspNodeId) => {
      setNodes((prev) => {
        const next = prev.map((n) => {
          if (n.id !== id) return n;
          const nextPower = !n.powerOn;
          pushLog(
            n.maNode,
            nextPower ? 'ack' : 'error',
            nextPower
              ? `Cấp nguồn lại! Boot từ LittleFS: khôi phục nguyên vẹn Ton = ${n.flashQueue.length} bản ghi.`
              : `Ngắt nguồn đột ngột! RAM tắt nhưng LittleFS vẫn giữ nguyên Ton = ${n.flashQueue.length} bản ghi.`
          );
          pushAudit(
            'NODE_POWER',
            n.maNode,
            nextPower ? `Cắm nguồn lại (LittleFS Ton=${n.flashQueue.length})` : `Rút nguồn (LittleFS Ton=${n.flashQueue.length})`
          );
          return {
            ...n,
            powerOn: nextPower,
            buzzerActive: false,
            softWarning: false,
            alarmConfirmed: false,
          };
        });
        return next.map((n) => ({ ...n, activeRoute: resolveRoute(n, next, piOnlineRef.current) }));
      });
    },
    [pushLog, pushAudit]
  );

  const simulateDoorPulse = useCallback(
    (id: EspNodeId) => {
      setNodes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, doorOpen: true, doorOpenedSec: 0 } : n))
      );
      pushLog('SCENARIO', 'warn', `Bắt đầu test Mở cửa 90s (${id.toUpperCase()}): nhiệt độ tăng vọt rồi tự đóng để kiểm tra chống báo giả.`);
      setTimeout(() => {
        setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, doorOpen: false } : n)));
        pushLog('SCENARIO', 'info', `Đã tự đóng cửa (${id.toUpperCase()}) sau 90s mô phỏng — nhiệt độ đang hồi về ngưỡng chuẩn.`);
      }, 4500);
    },
    [pushLog]
  );

  const simulateBackfillOutage = useCallback(
    (id: EspNodeId, count = 60) => {
      const nowMs = Date.now();
      setNodes((prev) => {
        const next = prev.map((n) => {
          if (n.id !== id) return n;
          const generated: FlashRecord[] = Array.from({ length: count }, (_, idx) => {
            const ts = nowMs - (count - idx) * 10000;
            const jitter = (Math.random() - 0.5) * 0.3;
            const tVal = Number((n.baseTemp + jitter).toFixed(2));
            const rhVal = Number((n.baseRh + jitter * 2).toFixed(2));
            return {
              id: `outage-${n.id}-${ts}-${idx}`,
              nodeId: n.id,
              zone: n.zone,
              avgTemp: tVal,
              minTemp: Number((tVal - 0.1).toFixed(2)),
              maxTemp: Number((tVal + 0.1).toFixed(2)),
              avgRh: rhVal,
              minRh: Number((rhVal - 0.3).toFixed(2)),
              maxRh: Number((rhVal + 0.3).toFixed(2)),
              ts,
              samplesCount: 1,
              heartbeat: n.heartbeatCount + idx + 1,
            };
          });
          return {
            ...n,
            directOnline: false,
            flashQueue: [...n.flashQueue, ...generated],
          };
        });
        return next.map((n) => ({ ...n, activeRoute: resolveRoute(n, next, piOnlineRef.current) }));
      });
      setPiOnline(false);
      pushLog(
        'SCENARIO',
        'error',
        `Test Store-and-Forward: Ngắt Server/Wi-Fi 10–15p → LittleFS đang giữ Ton = ${count} bản ghi! Bật lại Server để bấm giờ Backfill.`
      );
      pushAudit('TEST_BACKFILL', id.toUpperCase(), `Nạp giả lập mất mạng ${count} bản ghi (Ton=${count}).`);
    },
    [pushLog, pushAudit]
  );

  const simulatePowerCut30s = useCallback(
    (id: EspNodeId) => {
      toggleNodePower(id);
      pushLog('SCENARIO', 'warn', `Đang test mất điện đột ngột 30s (${id.toUpperCase()})... Tự cấp điện lại sau 4 giây.`);
      setTimeout(() => {
        toggleNodePower(id);
      }, 4000);
    },
    [toggleNodePower, pushLog]
  );

  const generate30MinCsvDataset = useCallback(() => {
    const nowMs = Date.now();
    const totalSteps = 30; // 30 minutes @ 1 min interval for clean Paper/Poster CSV
    const generatedRows: PiDatabaseRecord[] = [];

    nodes.forEach((n) => {
      for (let m = totalSteps; m >= 1; m--) {
        const ts = new Date(nowMs - m * 60000);
        const apiTs = formatApiTimestamp(ts);
        // Include a realistic 2-minute door spike around minute 18-19
        const isDoorSpike = m === 18 || m === 17;
        const isBackfillSegment = m >= 10 && m <= 14;
        const tempSpike = isDoorSpike ? 5.2 : 0;
        const tAvg = Number((n.baseTemp + tempSpike + (Math.random() - 0.5) * 0.4).toFixed(2));
        const rhAvg = Number((n.baseRh + (isDoorSpike ? 6 : 0) + (Math.random() - 0.5) * 1.2).toFixed(2));
        const nextId = apiSeqRef.current++;
        generatedRows.push({
          id: `paper-${n.id}-${m}-${nextId}`,
          apiId: nextId,
          nodeId: n.id,
          maNode: n.maNode,
          zone: n.zone,
          avgTemp: tAvg,
          minTemp: Number((tAvg - 0.15).toFixed(2)),
          maxTemp: Number((tAvg + 0.15).toFixed(2)),
          avgRh: rhAvg,
          receivedAt: nowTimeStr(),
          thoiGianApi: apiTs,
          routeLabel: isBackfillSegment ? 'Backfill (Flash → Server)' : 'Direct → Server VM',
          ackSent: true,
        });
      }
    });

    setDbRecords((prev) => {
      const existingKeys = new Set(prev.map((r) => `${r.nodeId}-${r.thoiGianApi}`));
      const uniqueNew = generatedRows.filter((r) => !existingKeys.has(`${r.nodeId}-${r.thoiGianApi}`));
      return [...uniqueNew, ...prev].slice(0, 300);
    });

    pushLog(
      'PAPER-CSV',
      'ack',
      `Đã tạo bộ dữ liệu 30 phút đồng thời cho cả 3 Node (ESP01, ESP02, ESP03) gồm cả đoạn mở cửa & Backfill. Sẵn sàng xuất CSV!`
    );
    pushAudit('DATASET_30M', 'ALL-NODES', 'Tạo bộ dữ liệu 30 phút 3 Node (ESP01-03) phục vụ xuất CSV Paper/Poster.');
  }, [nodes, pushLog, pushAudit]);

  return {
    nodes,
    piOnline,
    powerMode,
    changePowerMode,
    flashInterval,
    changeFlashInterval,
    alertDelayMinutes,
    setAlertDelayMinutes,
    backfillTimer,
    simulateMeshOutage,
    simulateTotalNetworkOutage,
    restoreAllNetwork,
    toggleNodeDoor,
    toggleNodePower,
    simulateDoorPulse,
    simulateBackfillOutage,
    simulatePowerCut30s,
    generate30MinCsvDataset,
    running,
    setRunning,
    speed,
    setSpeed,
    simSeconds,
    dbRecords,
    apiLogs,
    packets,
    logs,
    calibrationDaysLeft,
    resetCalibration: () => {
      setCalibrationDaysLeft(30);
      pushAudit('CALIBRATION', 'ALL-NODES', 'Xác nhận hiệu chuẩn định kỳ Tầng 3 (đặt lại chu kỳ 30 ngày).');
    },
    crossCheckAlert,
    auditTrail,
    pushAudit,
    toggleDirectOnline,
    togglePiOnline,
    sensorProfile,
    changeSensorProfile: (profile: 'DHT11' | 'SHT31') => {
      setSensorProfile(profile);
      setNodes((prev) =>
        prev.map((n) => ({
          ...n,
          sensorModel: profile,
          heaterTesting: false,
          heaterTestResult: 'idle',
          heaterDelta: 0,
        }))
      );
      const detail =
        profile === 'DHT11'
          ? 'Chuyển sang cảm biến DHT11 (±2.0°C, ±5% RH — cấu hình chạy thực tế).'
          : 'Chuyển sang cảm biến SHT31 (±0.2°C, ±2% RH — hỗ trợ Heater Self-Test).';
      pushLog('SYSTEM', 'info', detail);
      pushAudit('SENSOR_PROFILE', 'ALL-NODES', detail);
    },
    setNodeBaseTemp,
    setNodeFault,
    runHeaterTest,
  };
}
