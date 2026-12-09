import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiExchangeLog,
  AuditEntry,
  EspNodeId,
  EspNodeState,
  FaultMode,
  FLASH_CONFIG,
  FlashInterval,
  PacketVisual,
  PiDatabaseRecord,
  PowerMode,
  RouteStatus,
  SystemLog,
} from '../types/simulation';

export const PI_POSITION: [number, number, number] = [2.9, 0, -1.6];
export const MONITOR_POSITION: [number, number, number] = [3.1, 0, 1.8];

function calcDewPoint(temp: number, rh: number): number {
  const safeRh = Math.max(1, Math.min(100, rh));
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(safeRh / 100) + (a * temp) / (b + temp);
  return Number(((b * alpha) / (a - alpha)).toFixed(2));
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
    zone: 'Kho Thuốc Lạnh (A)',
    sensorModel: 'SHT4x',
    position: [-3.2, 0, -1.9],
    baseTemp: 4.8,
    baseRh: 52.0,
    tempRange: [2.0, 8.0],
    rhRange: [35.0, 65.0],
    currentTemp: 4.8,
    currentRh: 52.0,
    dewPoint: calcDewPoint(4.8, 52.0),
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
  },
  {
    id: 'esp-2',
    maNode: 'ESP02',
    name: 'ESP02 (Node 2)',
    zone: 'Kho Thuốc Lạnh (B - Chéo)',
    sensorModel: 'SHT31-D',
    position: [-1.1, 0, 1.4],
    baseTemp: 4.9,
    baseRh: 51.5,
    tempRange: [2.0, 8.0],
    rhRange: [35.0, 65.0],
    currentTemp: 4.9,
    currentRh: 51.5,
    dewPoint: calcDewPoint(4.9, 51.5),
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
  },
  {
    id: 'esp-3',
    maNode: 'ESP03',
    name: 'ESP03 (Node 3)',
    zone: 'Phòng CT & Hóa Chất',
    sensorModel: 'SHT4x',
    position: [-3.3, 0, 2.1],
    baseTemp: 21.4,
    baseRh: 48.0,
    tempRange: [18.0, 24.0],
    rhRange: [35.0, 60.0],
    currentTemp: 21.4,
    currentRh: 48.0,
    dewPoint: calcDewPoint(21.4, 48.0),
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
  },
];

export function resolveRoute(
  node: EspNodeState,
  allNodes: EspNodeState[],
  piOnline: boolean
): RouteStatus {
  if (!piOnline) return 'offline';
  if (node.directOnline) return 'direct';

  // Mesh fallback: find nearest online sibling node connected to Pi
  let bestSibling: EspNodeState | null = null;
  let bestDist = Infinity;
  for (const candidate of allNodes) {
    if (candidate.id === node.id) continue;
    if (!candidate.directOnline) continue;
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
  const [nodes, setNodes] = useState<EspNodeState[]>(INITIAL_NODES);
  const [piOnline, setPiOnline] = useState(true);
  const [powerMode, setPowerMode] = useState<PowerMode>('ac');
  const [flashInterval, setFlashInterval] = useState<FlashInterval>('10s');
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
        const route = resolveRoute(node, prevNodes, piOnlineRef.current);

        if (!isSampleTick) {
          return { ...node, activeRoute: route };
        }

        // Simulate 10s SHT31-D / SHT4x reading
        let noiseT = (Math.random() - 0.5) * 0.25;
        let noiseRh = (Math.random() - 0.5) * 0.8;
        let nextTemp = Number((node.baseTemp + noiseT + node.heaterDelta).toFixed(2));
        let nextRh = Number(
          Math.max(10, Math.min(99, node.baseRh + noiseRh - node.heaterDelta * 2.5)).toFixed(2)
        );

        if (node.faultMode === 'cross_check_drift' && node.id === 'esp-2') {
          nextTemp = Number((nextTemp + 2.4).toFixed(2));
          nextRh = Number((nextRh + 9.5).toFixed(2));
        }

        let dew = calcDewPoint(nextTemp, nextRh);
        let physicsAlert = false;

        if (node.faultMode === 'physics_error') {
          // Physically impossible: Dew point higher than ambient temperature
          dew = Number((nextTemp + 3.8).toFixed(2));
          physicsAlert = true;
        }

        const outOfThreshold =
          nextTemp < node.tempRange[0] ||
          nextTemp > node.tempRange[1] ||
          nextRh < node.rhRange[0] ||
          nextRh > node.rhRange[1];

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
          samples: isFlushTick ? [] : nextSamples,
          flashQueue: nextQueue,
          activeRoute: route,
          buzzerActive: outOfThreshold || physicsAlert,
          physicsAlert,
          heartbeatCount: isFlushTick ? node.heartbeatCount + 1 : node.heartbeatCount,
        };
      });

      // Tầng 2: Cross-check Node 1 & Node 2 in Kho Thuốc Lạnh
      const n1 = updated.find((n) => n.id === 'esp-1');
      const n2 = updated.find((n) => n.id === 'esp-2');
      if (n1 && n2) {
        const diffT = Math.abs(n1.currentTemp - n2.currentTemp);
        const diffRh = Math.abs(n1.currentRh - n2.currentRh);
        if (diffT > 1.0 || diffRh > 4.5) {
          anyCrossCheckError = `Kiểm tra chéo Kho Thuốc: ΔT = ${diffT.toFixed(2)}°C, ΔRH = ${diffRh.toFixed(1)}% (Vượt > 2x sai số cho phép!)`;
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

            return [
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
              ...prevDb.slice(0, 39),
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
      pushLog(id.toUpperCase(), 'info', 'Bật SHT4x Internal Heater (3s) để tự kiểm tra sức khỏe cảm biến...');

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

  return {
    nodes,
    piOnline,
    powerMode,
    changePowerMode,
    flashInterval,
    changeFlashInterval,
    simulateMeshOutage,
    simulateTotalNetworkOutage,
    restoreAllNetwork,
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
    setNodeBaseTemp,
    setNodeFault,
    runHeaterTest,
  };
}
