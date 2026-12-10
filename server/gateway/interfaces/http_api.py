"""Adapter HTTP: đổi request <-> use case, JSON <-> thực thể. Không chứa logic nghiệp vụ.

Hợp đồng với firmware (sketch_nov29a/gui_api.ino), giữ nguyên để firmware cũ vẫn gửi được:
  POST /aiot/do-moi-truong {"maNode","nhietDo","doAm","thoiGian":"YYYY-MM-DD HH:MM:SS"} (+ td, ah, co tuỳ chọn)
  201 + success:true -> firmware coi là ACK, xoá khỏi hàng đợi (bản ghi trùng cũng trả 201)
  400/422            -> firmware BỎ bản ghi (dữ liệu hỏng, gửi lại vô ích)
  401/403/5xx        -> firmware GIỮ bản ghi, gửi lại sau (không mất dữ liệu)
"""
from __future__ import annotations

import ipaddress
import json
import math
import mimetypes
import traceback
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from ..application.use_cases import (GetDailySummary, GetEvents, GetHistory, IngestCommand, IngestMeasurement,
                                     InvalidMeasurement, ListNodeStatus, Unauthorized, UnknownNode)
from ..domain.models import DAY, MONTH, DaySummary, Event, Heartbeat, HistoryBucket, NodeStatus, Step
from ..infrastructure.time_format import day_start, format_local, parse_local

MAX_BODY = 4096


@dataclass(frozen=True)
class ApiUseCases:
    ingest: IngestMeasurement
    list_nodes: ListNodeStatus
    history: GetHistory
    daily: GetDailySummary
    events: GetEvents


def _num(v: object) -> float | None:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) else None


def _r(v: float, nd: int = 3) -> float:
    return round(v, nd)


def _int(v: object) -> int | None:
    return v if isinstance(v, int) and not isinstance(v, bool) else None


def _ip(v: object) -> str | None:
    try:
        return str(ipaddress.ip_address(v)) if isinstance(v, str) else None   # chỉ nhận IP thật, không nhận chuỗi lạ
    except ValueError:
        return None


def heartbeat_from_json(d: dict) -> Heartbeat | None:
    """Các trường heartbeat firmware gắn kèm gói dữ liệu; sai kiểu thì bỏ qua trường đó (không từ chối gói)."""
    keys = ('uptime', 'rssi', 'heap', 'ton', 'ghiDe', 'ip', 'camBien')
    if not any(k in d for k in keys):
        return None
    cam_bien = d.get('camBien')
    return Heartbeat(_int(d.get('uptime')), _int(d.get('rssi')), _int(d.get('heap')), _int(d.get('ton')),
                     _int(d.get('ghiDe')), _ip(d.get('ip')),
                     cam_bien[:16] if isinstance(cam_bien, str) else None)


def heartbeat_to_json(hb: Heartbeat | None) -> dict | None:
    if hb is None:
        return None
    return {'uptime': hb.uptime_s, 'rssi': hb.rssi_dbm, 'heap': hb.free_heap, 'ton': hb.queued,
            'ghiDe': hb.overwritten, 'ip': hb.ip, 'camBien': hb.sensor, 'luc': hb.received_at}


def _day(ts: int | None) -> str | None:
    return None if ts is None else format_local(ts, '%Y-%m-%d')


# Nhãn thời gian theo mức gộp (giờ VN) - server định dạng sẵn để web không phải xử lý múi giờ
def _labels(step: Step) -> tuple[str, str]:
    """(nhãn ngắn cho trục biểu đồ, nhãn đầy đủ cho bảng)"""
    if step == MONTH:
        return '%m/%Y', '%Y-%m'
    if step == DAY:
        return '%d/%m', '%Y-%m-%d'
    if step == 1:
        return '%H:%M:%S', '%Y-%m-%d %H:%M:%S'
    if int(step) < 3600:
        return '%d/%m %H:%M', '%Y-%m-%d %H:%M'
    return '%d/%m %Hh', '%Y-%m-%d %H:00'


def node_to_json(s: NodeStatus) -> dict:
    c, m = s.config, s.latest
    return {
        'maNode': c.ma_node, 'khuVuc': c.khu_vuc, 'camBien': c.cam_bien,
        'tMin': c.t_min, 'tMax': c.t_max, 'hMin': c.h_min, 'hMax': c.h_max,
        'coApiKey': c.api_key != '',            # không bao giờ trả key ra ngoài
        'lastSeen': s.last_seen, 'online': s.online, 'giayImLang': s.silent_seconds,
        'vuotNguong': s.out_of_range, 'mkt': s.mkt, 'loiCamBien': s.sensor_fault,
        'baoDong': s.alarm, 'cuaMo': s.door_open,
        'heartbeat': heartbeat_to_json(s.heartbeat),
        'dauTien': s.first_measured_at, 'cuoiCung': m.measured_at if m else None,
        'ngayDau': _day(s.first_measured_at), 'ngayCuoi': _day(m.measured_at if m else None),
        'moiNhat': None if m is None else {
            'thoiGian': m.measured_at, 't': m.temp, 'h': m.rh, 'td': m.dew_point, 'ah': m.abs_humidity, 'co': m.flags,
        },
    }


def bucket_to_json(b: HistoryBucket, step: Step) -> dict:
    ngan, day_du = _labels(step)
    return {
        'maNode': b.ma_node, 'ts': b.start,
        'nhan': format_local(b.start, ngan), 'thoiGian': format_local(b.start, day_du),
        'tAvg': _r(b.t_avg), 'tMin': b.t_min, 'tMax': b.t_max,
        'hAvg': _r(b.h_avg), 'hMin': b.h_min, 'hMax': b.h_max,
        'n': b.count, 'guiBu': b.backfilled,
    }


def day_to_json(d: DaySummary) -> dict:
    return {
        'ngay': d.day, 'soBanGhi': d.count,
        'dauTien': d.first, 'cuoiCung': d.last,
        'gioDau': format_local(d.first, '%H:%M:%S'), 'gioCuoi': format_local(d.last, '%H:%M:%S'),
        'tMin': d.t_min, 'tMax': d.t_max, 'tAvg': _r(d.t_avg), 'hMin': d.h_min, 'hMax': d.h_max, 'hAvg': _r(d.h_avg),
        'mkt': d.mkt, 'soVuot': d.out_of_range_count,
        'dayDuTrongKhung': d.span_completeness_pct, 'phuNgay': d.day_coverage_pct,
    }


def event_to_json(e: Event) -> dict:
    return {'id': e.id, 'maNode': e.ma_node, 'loai': e.kind, 'luc': e.at, 'thoiGian': format_local(e.at),
            'chiTiet': e.detail}


def make_handler(uc: ApiUseCases, dist_dir: Path | None):
    class Handler(BaseHTTPRequestHandler):
        server_version = 'GspGateway/1.0'

        # ---------- tiện ích ----------
        def _json(self, code: int, data: object) -> None:
            body = json.dumps(data, ensure_ascii=False).encode('utf-8')
            self.send_response(code)                       # tự thêm header Date -> firmware lấy giờ
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _error(self, code: int, message: str) -> None:
            self._json(code, {'success': False, 'statusCode': code, 'message': message})

        def _safe(self, fn) -> None:
            try:
                fn()
            except Exception:
                traceback.print_exc()
                self._error(500, 'Loi may chu')            # 5xx: firmware giữ bản ghi

        # ---------- route ----------
        def do_POST(self) -> None:
            if urlsplit(self.path).path == '/aiot/do-moi-truong':
                self._safe(self._ingest)
            else:
                self._error(404, 'Không tìm thấy')

        def do_GET(self) -> None:
            url = urlsplit(self.path)
            if url.path == '/api/nodes':
                self._safe(lambda: self._json(200, [node_to_json(s) for s in uc.list_nodes.execute()]))
            elif url.path == '/api/records':
                self._safe(lambda: self._history(parse_qs(url.query)))
            elif url.path == '/api/days':
                self._safe(lambda: self._days(parse_qs(url.query)))
            elif url.path == '/api/events':
                self._safe(lambda: self._events(parse_qs(url.query)))
            elif url.path.startswith('/api/'):
                self._error(404, 'Không tìm thấy')
            else:
                self._safe(lambda: self._static(url.path))

        # ---------- xử lý ----------
        def _ingest(self) -> None:
            try:
                length = int(self.headers.get('Content-Length') or 0)
            except ValueError:
                length = -1
            if length < 0:
                return self._error(400, 'Content-Length không hợp lệ')
            if length > MAX_BODY:
                return self._error(413, 'Gói quá lớn')
            try:
                d = json.loads(self.rfile.read(length) or b'null')
            except ValueError:
                return self._error(400, 'JSON không hợp lệ')
            if not isinstance(d, dict):
                return self._error(400, 'JSON không hợp lệ')

            temp, rh = _num(d.get('nhietDo')), _num(d.get('doAm'))
            try:
                measured_at = parse_local(d.get('thoiGian'))
            except (TypeError, ValueError):
                measured_at = None
            if not isinstance(d.get('maNode'), str) or temp is None or rh is None or measured_at is None:
                return self._error(422, 'Thieu/sai maNode, nhietDo, doAm, thoiGian')
            co = d.get('co')
            cmd = IngestCommand(d['maNode'], measured_at, temp, rh, self.headers.get('X-Api-Key'),
                                _num(d.get('td')), _num(d.get('ah')), _int(co), heartbeat_from_json(d))
            try:
                res = uc.ingest.execute(cmd)
            except UnknownNode:
                return self._error(403, f'Node chua dang ky: {cmd.ma_node}')
            except Unauthorized:
                return self._error(401, 'Sai API key')
            except InvalidMeasurement as e:
                return self._error(422, str(e))
            self._json(201, {
                'success': True, 'statusCode': 201,
                'message': 'Bản ghi đã có (trùng)' if res.duplicate else 'Đã nhận dữ liệu',
                'data': {'id': res.id, 'thoiGian': d['thoiGian']},
            })

        def _history(self, q: dict[str, list[str]]) -> None:
            """tu/den (giây Unix) hoặc tuNgay/denNgay (YYYY-MM-DD giờ VN, tính cả ngày cuối);
            buoc = auto (mặc định) | ngay | thang | số giây (1 = từng bản ghi)."""
            one = lambda k: q[k][0] if k in q else None
            try:
                start = int(one('tu')) if one('tu') else day_start(one('tuNgay')) if one('tuNgay') else None
                end = int(one('den')) if one('den') else day_start(one('denNgay')) + 86399 if one('denNgay') else None
                buoc = one('buoc') or 'auto'
                step: Step | None = None if buoc == 'auto' else buoc if buoc in (DAY, MONTH) else int(buoc)
            except ValueError:
                return self._error(400, 'Sai tham số tu/den/tuNgay/denNgay/buoc')
            res = uc.history.execute(one('maNode'), start, end, step)
            self._json(200, {'buoc': res.step, 'catBot': res.truncated,
                             'rows': [bucket_to_json(b, res.step) for b in res.buckets]})

        def _events(self, q: dict[str, list[str]]) -> None:
            one = lambda k: q[k][0] if k in q else None
            try:
                start = int(one('tu')) if one('tu') else None
                end = int(one('den')) if one('den') else None
                limit = int(one('limit') or 200)
            except ValueError:
                return self._error(400, 'Sai tham số tu/den/limit')
            self._json(200, [event_to_json(e) for e in uc.events.execute(one('maNode'), start, end, limit)])

        def _days(self, q: dict[str, list[str]]) -> None:
            ma = q.get('maNode', [''])[0]
            try:
                days = uc.daily.execute(ma)
            except UnknownNode:
                return self._error(404, f'Không có node {ma}')
            self._json(200, [day_to_json(d) for d in days])

        def _static(self, path: str) -> None:
            if dist_dir is None:
                return self._error(404, 'Chưa build web (npm run build)')
            f = (dist_dir / unquote(path).lstrip('/')).resolve()
            if not f.is_relative_to(dist_dir):
                return self._error(403, 'Cấm')
            if not f.is_file():
                f = dist_dir / 'index.html'                # SPA
            body = f.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', mimetypes.guess_type(f.name)[0] or 'application/octet-stream')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    return Handler
