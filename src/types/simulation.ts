export type EspNodeId = 'esp-1' | 'esp-2' | 'esp-3';

export type FaultMode = 'none' | 'physics_error' | 'heater_stuck' | 'cross_check_drift';

export type PowerMode = 'ac' | 'ups' | 'blackout';

export type FlashInterval = '10s' | '60s';

export type SimSpeed = 1 | 10 | 60;

export type AlertDelayMinutes = 1 | 5 | 10 | 15;

export interface BackfillTimerState {
  active: boolean;
  startTimeMs: number | null;
  initialCount: number;
  lastDurationSec: number | null;
  lastRecordsSynced: number;
}

export const FLASH_CONFIG = {
  chipTotalKb: 4096,
  codeUsedKb: 327,
  littleFsTotalKb: 1408,
  littleFsFreeKb: 1400,
  structBytes: 12,
  maxRecords: 119466,
  daysAt10s: 13.8,
  daysAt60s: 83.0,
} as const;

export type RouteStatus =
  | 'direct'
  | 'mesh:esp-1'
  | 'mesh:esp-2'
  | 'mesh:esp-3'
  | 'offline';

export interface SensorSample {
  temp: number;
  rh: number;
  ts: number;
}

export interface FlashRecord {
  id: string;
  nodeId: EspNodeId;
  zone: string;
  avgTemp: number;
  minTemp: number;
  maxTemp: number;
  avgRh: number;
  minRh: number;
  maxRh: number;
  ts: number;
  samplesCount: number;
  heartbeat: number;
}

export interface EspNodeState {
  id: EspNodeId;
  maNode: string;   // Mô phỏng: ESP01-03; Live: mã node thật trong server/nodes.json
  name: string;
  zone: string;
  sensorModel: 'DHT11' | 'SHT31' | 'SHT45' | 'SHT31-D' | 'SHT4x';
  position: [number, number, number];
  baseTemp: number;
  baseRh: number;
  tempRange: [number, number];
  rhRange: [number, number];
  currentTemp: number;
  currentRh: number;
  dewPoint: number;
  absHumidity: number;
  samples: SensorSample[];
  flashQueue: FlashRecord[];
  directOnline: boolean;
  activeRoute: RouteStatus;
  buzzerActive: boolean;
  faultMode: FaultMode;
  physicsAlert: boolean;
  heaterTesting: boolean;
  heaterTestResult: 'idle' | 'running' | 'pass' | 'fail';
  heaterDelta: number;
  heartbeatCount: number;
  lastAckTime: number | null;
  doorOpen: boolean;
  doorOpenedSec: number;
  powerOn: boolean;
  excursionSeconds: number;
  softWarning: boolean;
  alarmConfirmed: boolean;
  offlineSeconds: number;
  softApActive: boolean;
  hbMissedSec: number;
  hbOfflineAlert: boolean;
  mkt?: number | null;   // chỉ có ở chế độ Live: MKT do server tính
  ngayDau?: string | null;   // chỉ có ở Live: ngày (giờ VN) có dữ liệu đầu tiên / gần nhất
  ngayCuoi?: string | null;
  tonLive?: number;   // chỉ có ở Live: số bản ghi chờ gửi trong flash do thiết bị báo (heartbeat)
  ipLive?: string | null;   // chỉ có ở Live: IP thiết bị báo trong heartbeat
}

// Số bản ghi chờ gửi để hiển thị: Live lấy theo heartbeat, Mô phỏng lấy theo hàng đợi mô phỏng
export const tonCua = (n: EspNodeState): number => n.tonLive ?? n.flashQueue.length;

// Đang ngoài ngưỡng (đang ân hạn τ_g hoặc đã báo động). Live: theo cờ server; Mô phỏng: theo bản mô phỏng.
export const vuotNguongCua = (n: EspNodeState): boolean => n.softWarning || n.alarmConfirmed;

export interface PiDatabaseRecord {
  id: string;
  apiId: number;
  nodeId: EspNodeId;
  maNode: string;
  zone: string;
  avgTemp: number;
  minTemp: number;
  maxTemp: number;
  avgRh: number;
  receivedAt: string;
  thoiGianApi: string;
  routeLabel: string;
  ackSent: boolean;
}

export interface ApiExchangeLog {
  id: string;
  time: string;
  maNode: string;
  statusCode: number;
  request: {
    maNode: string;
    nhietDo: number;
    doAm: number;
    thoiGian: string;
  };
  response: {
    success: boolean;
    statusCode: number;
    message: string;
    data?: { id: number; thoiGian: string };
  };
  fromQueue: boolean;
}

export interface PacketVisual {
  id: string;
  points: [number, number, number][];
  kind: 'data' | 'ack' | 'mesh';
  createdAt: number;
  durationMs: number;
}

export interface SystemLog {
  id: string;
  time: string;
  source: string;
  level: 'info' | 'warn' | 'error' | 'ack';
  message: string;
}

export interface AuditEntry {
  id: string;
  time: string;
  user: string;
  action: string;
  target: string;
  detail: string;
}
