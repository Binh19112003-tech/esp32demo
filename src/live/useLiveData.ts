// Chế độ Live: hỏi backend Python (server/) mỗi 5 giây, đổi sang đúng kiểu dữ liệu của bản mô phỏng
// để cảnh 3D, HIS và các tab hiện có hiển thị dữ liệu thật mà không phải sửa.
// Nguyên tắc: CHỈ HIỂN THỊ. Mọi giá trị (Td, AH, vượt ngưỡng, online, MKT, gửi bù...) do server tính.
import { useEffect, useMemo, useState } from 'react';
import { EspNodeState, PiDatabaseRecord } from '../types/simulation';

export const POLL_MS = 5000;
const CUA_SO_GIAY = 30 * 60;   // dữ liệu thô gần nhất kéo về cho bảng DB / MKT trên dashboard

export interface ApiNode {
  maNode: string;
  khuVuc: string;
  camBien: string;
  tMin: number; tMax: number; hMin: number; hMax: number;
  coApiKey: boolean;
  lastSeen: number | null;     // giây Unix lần cuối server nhận gói
  online: boolean;
  giayImLang: number | null;   // số giây từ lần nhận cuối
  vuotNguong: boolean;
  loiCamBien: boolean;         // Tầng 1a trên node: Td > T hoặc AH nhảy bất thường
  baoDong: boolean;            // firmware đang báo động thật (Eq. 5)
  cuaMo: boolean;              // firmware nhận biết cửa đang mở (dT/dt tăng vọt)
  heartbeat: ApiHeartbeat | null;
  mkt: number | null;          // MKT 24 h (°C)
  ngayDau: string | null;      // ngày (giờ VN) của bản ghi cũ nhất / mới nhất
  ngayCuoi: string | null;
  moiNhat: { thoiGian: number; t: number; h: number; td: number; ah: number; co: number | null } | null;
}

export interface ApiHeartbeat {
  uptime: number | null;       // giây từ lúc khởi động
  rssi: number | null;         // dBm
  heap: number | null;         // byte RAM trống
  ton: number | null;          // bản ghi chờ gửi trong flash
  ghiDe: number | null;        // bản ghi chưa gửi đã mất vì flash đầy
  ip: string | null;
  camBien: string | null;
  luc: number;                 // giây Unix lúc server nhận
}

export interface ApiEvent {
  id: number;
  maNode: string;
  loai: string;                // NODE_OFFLINE | NODE_ONLINE | BAO_DONG | HET_BAO_DONG | VUOT_NGUONG | ...
  luc: number;
  thoiGian: string;            // giờ VN do server định dạng
  chiTiet: string;
}

export interface ApiRow {
  maNode: string;
  ts: number;                  // đầu nhóm (giây Unix)
  nhan: string;                // nhãn ngắn cho trục biểu đồ (server định dạng theo giờ VN)
  thoiGian: string;            // nhãn đầy đủ cho bảng
  tAvg: number; tMin: number; tMax: number;
  hAvg: number; hMin: number; hMax: number;
  n: number;
  guiBu: boolean;              // nhóm có bản ghi gửi bù từ flash
}

export type Buoc = number | 'ngay' | 'thang';

export interface ApiHistory {
  buoc: Buoc;                  // mức gộp server đã dùng (buoc=auto thì server tự chọn)
  catBot: boolean;             // chạm giới hạn số nhóm, phần cũ bị cắt
  rows: ApiRow[];
}

export interface ApiDay {
  ngay: string;
  soBanGhi: number;
  gioDau: string; gioCuoi: string;
  tMin: number; tMax: number; tAvg: number;
  hMin: number; hMax: number; hAvg: number;
  mkt: number;
  soVuot: number;
  dayDuTrongKhung: number;     // % số mẫu so với kỳ vọng trong khung đo của ngày
  phuNgay: number;             // % số mẫu so với cả ngày (8640 mẫu)
}

export async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.json();
}

export function toRecord(row: ApiRow, nodeId: EspNodeState['id'], zone: string): PiDatabaseRecord {
  return {
    id: `${row.maNode}-${row.ts}`,
    apiId: 0,
    nodeId,
    maNode: row.maNode,
    zone,
    avgTemp: row.tAvg,
    minTemp: row.tMin,
    maxTemp: row.tMax,
    avgRh: row.hAvg,
    receivedAt: row.nhan,
    thoiGianApi: row.thoiGian,
    routeLabel: row.guiBu ? 'Gửi bù (Flash → Server)' : 'Trực tiếp → Server',
    ackSent: true,
  };
}

function toNode(tpl: EspNodeState, a: ApiNode | undefined): EspNodeState {
  const m = a?.moiNhat;
  const t = m ? m.t : NaN;     // chưa có dữ liệu -> NaN, giao diện hiện "--"
  const h = m ? m.h : NaN;
  const online = !!a?.online;
  const imLang = a?.giayImLang ?? 0;
  return {
    ...tpl,
    maNode: a?.maNode ?? tpl.maNode,
    name: a?.maNode ?? tpl.name,
    zone: a?.khuVuc ?? tpl.zone,
    sensorModel: (a?.camBien ?? tpl.sensorModel) as EspNodeState['sensorModel'],
    tempRange: a ? [a.tMin, a.tMax] : tpl.tempRange,
    rhRange: a ? [a.hMin, a.hMax] : tpl.rhRange,
    baseTemp: t,
    baseRh: h,
    currentTemp: t,
    currentRh: h,
    dewPoint: m ? m.td : NaN,
    absHumidity: m ? m.ah : NaN,
    mkt: a?.mkt ?? null,
    ngayDau: a?.ngayDau ?? null,
    ngayCuoi: a?.ngayCuoi ?? null,
    samples: [],
    flashQueue: [],
    directOnline: online,
    activeRoute: online ? 'direct' : 'offline',
    buzzerActive: !!a?.vuotNguong || !!a?.baoDong,   // báo cáo GSP/dashboard đọc cờ này
    faultMode: 'none',
    physicsAlert: !!a?.loiCamBien,
    tonLive: a?.heartbeat?.ton ?? undefined,
    ipLive: a?.heartbeat?.ip ?? null,
    heaterTesting: false,
    heaterTestResult: 'idle',
    heaterDelta: 0,
    lastAckTime: a?.lastSeen != null ? a.lastSeen * 1000 : null,
    doorOpen: !!a?.cuaMo,
    doorOpenedSec: 0,
    powerOn: true,
    excursionSeconds: 0,
    softWarning: !!a?.vuotNguong && !a?.baoDong,   // ngoài ngưỡng nhưng firmware chưa báo động (ân hạn τ_g)
    alarmConfirmed: !!a?.baoDong,
    offlineSeconds: online ? 0 : imLang,
    softApActive: false,
    hbMissedSec: imLang,
    hbOfflineAlert: !!m && !online,
  };
}

// Gán node của server vào 3 ô 3D: trùng mã (ESP01-03) thì vào đúng ô đó, node tên khác lấp ô còn trống theo thứ tự.
// ponytail: cảnh 3D chỉ có 3 ô, node thứ 4 trở đi không hiện ở cảnh/dashboard (LiveSidebar vẫn liệt kê đủ).
export function ganVaoO(templates: EspNodeState[], api: ApiNode[]): (ApiNode | undefined)[] {
  const o = templates.map((tpl) => api.find((a) => a.maNode === tpl.maNode));
  const conLai = api.filter((a) => !o.includes(a));
  return o.map((a) => a ?? conLai.shift());
}

// templates: 3 node của bản mô phỏng (giữ vị trí 3D); ô nào không có node thật thì hiện offline "--"
export function useLiveData(enabled: boolean, templates: EspNodeState[]) {
  const [apiNodes, setApiNodes] = useState<ApiNode[]>([]);
  const [rows, setRows] = useState<ApiRow[]>([]);
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lastOk, setLastOk] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let dung = false;
    const hoi = async () => {
      try {
        const tu = Math.floor(Date.now() / 1000) - CUA_SO_GIAY;
        const [n, r, e] = await Promise.all([
          getJson<ApiNode[]>('/api/nodes'),
          getJson<ApiHistory>(`/api/records?buoc=1&tu=${tu}`),
          getJson<ApiEvent[]>('/api/events?limit=30'),
        ]);
        if (dung) return;
        setApiNodes(n);
        setRows(r.rows);
        setEvents(e);
        setError(null);
        setLastOk(Date.now());
      } catch (e) {
        if (!dung) setError(e instanceof Error ? e.message : String(e));
      }
    };
    hoi();
    const id = setInterval(hoi, POLL_MS);
    return () => {
      dung = true;
      clearInterval(id);
    };
  }, [enabled]);

  const nodes = useMemo(
    () => {
      const o = ganVaoO(templates, apiNodes);
      return templates.map((tpl, i) => toNode(tpl, o[i]));
    },
    [templates, apiNodes]
  );

  const dbRecords = useMemo(
    () =>
      rows.flatMap((r) => {
        const n = nodes.find((x) => x.maNode === r.maNode);
        return n ? [toRecord(r, n.id, n.zone)] : [];   // node không có ô 3D (thứ 4 trở đi) bị bỏ qua
      }),
    [rows, nodes]
  );

  return { nodes, apiNodes, dbRecords, events, error, lastOk, online: lastOk !== null && error === null };
}
