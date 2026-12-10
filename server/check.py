"""Self-check backend: python server/check.py  (DB trong RAM, cổng ngẫu nhiên, không đụng data.db)"""
from __future__ import annotations

import json
import math
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from gateway.application.use_cases import (GetDailySummary, GetHistory, ImportMeasurements, IngestMeasurement,
                                          ListNodeStatus)
from gateway.domain import calculations as calc
from gateway.domain.models import NodeConfig
from gateway.infrastructure.csv_source import read_measurements
from gateway.infrastructure.sqlite_repository import SqliteMeasurementRepository
from gateway.infrastructure.time_format import parse_local
from gateway.interfaces.http_api import ApiUseCases, make_handler

# --- domain: so với giá trị tính tay ---
assert calc.dew_point(6.1, 32.5) == -9.19   # tay: γ=ln(0.325)+17.625·6.1/249.14=-0.6924 -> Td=-9.19
assert abs(calc.abs_humidity(25, 50) - 11.5) < 0.1
assert calc.mean_kinetic_temperature([6.0, 6.0]) == 6.0
assert calc.mean_kinetic_temperature([2.0, 8.0]) > 5.0          # MKT luôn >= trung bình cộng
assert calc.mean_kinetic_temperature([]) is None
# Mức gộp tự động: <= 500 điểm, mịn nhất có thể
assert calc.choose_step(5 * 3600) == 60          # 5 h: 1800 bản ghi > 500 -> theo phút (300 điểm)
assert calc.choose_step(3600) == 1               # 1 h: 360 bản ghi -> từng bản ghi
assert calc.choose_step(7 * 86400) == 3600       # 7 ngày -> theo giờ (168 điểm)
assert calc.choose_step(30 * 86400) == 'ngay'    # 30 ngày: 720 giờ > 500 -> theo ngày

# --- dựng server thật với DB trong RAM; đồng hồ giả để kiểm tra online/offline ---
now = [parse_local('2026-12-09 07:01:05')]
nodes = {
    'ESP01': NodeConfig('ESP01', 'k1', 'A', 'DHT11', 2, 8, 25, 60),
    'ESP02': NodeConfig('ESP02', '', 'B', 'DHT11', 2, 8, 25, 60),
}
repo = SqliteMeasurementRepository(':memory:')
clock = lambda: now[0]
uc = ApiUseCases(IngestMeasurement(repo, nodes, clock), ListNodeStatus(repo, nodes, clock),
                 GetHistory(repo, clock), GetDailySummary(repo, nodes))
srv = ThreadingHTTPServer(('127.0.0.1', 0), make_handler(uc, None))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_address[1]}'


def req(method: str, path: str, body: object = None, key: str | None = None) -> tuple[int, dict, object]:
    data = body.encode() if isinstance(body, str) else None if body is None else json.dumps(body).encode()
    r = urllib.request.Request(base + path, data=data, method=method, headers={'Content-Type': 'application/json'})
    if key:
        r.add_header('X-Api-Key', key)
    try:
        with urllib.request.urlopen(r) as res:
            return res.status, dict(res.headers), json.loads(res.read())
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), json.loads(e.read())


def mau(tg: str, t: float = 6.1, ma: str = 'ESP01') -> dict:
    return {'maNode': ma, 'nhietDo': t, 'doAm': 32, 'thoiGian': tg}


try:
    # Nhận + header Date (firmware sẽ lấy giờ từ đây)
    st, hd, j = req('POST', '/aiot/do-moi-truong', mau('2026-12-09 07:00:00'), 'k1')
    assert st == 201 and j['success'] is True and 'Date' in hd, (st, j)

    # Trùng: vẫn 201 để firmware xoá khỏi hàng đợi, cùng id
    st, _, j2 = req('POST', '/aiot/do-moi-truong', mau('2026-12-09 07:00:00'), 'k1')
    assert st == 201 and j2['data']['id'] == j['data']['id']

    # Sai/thiếu key, node lạ -> 401/403 (firmware giữ lại)
    assert req('POST', '/aiot/do-moi-truong', mau('2026-12-09 07:00:10'), 'sai')[0] == 401
    assert req('POST', '/aiot/do-moi-truong', mau('2026-12-09 07:00:10'))[0] == 401
    assert req('POST', '/aiot/do-moi-truong', mau('2026-12-09 07:00:10', ma='ESP99'))[0] == 403

    # Dữ liệu hỏng -> 400/422 (firmware bỏ)
    assert req('POST', '/aiot/do-moi-truong', '{khong phai json')[0] == 400
    assert req('POST', '/aiot/do-moi-truong', mau('09/12/2026 07:00', ma='ESP02'))[0] == 422
    assert req('POST', '/aiot/do-moi-truong', {**mau('2026-12-09 07:00:00', ma='ESP02'), 'nhietDo': 'abc'})[0] == 422
    assert req('POST', '/aiot/do-moi-truong', {**mau('2026-12-09 07:00:00', ma='ESP02'), 'nhietDo': True})[0] == 422

    # Node không đặt key (firmware cũ) vẫn gửi được
    assert req('POST', '/aiot/do-moi-truong', mau('2026-12-09 07:00:00', ma='ESP02'))[0] == 201

    # Gộp theo phút ở server: 07:00:00 (6.1) + 07:00:30 (6.5) cùng 1 nhóm
    req('POST', '/aiot/do-moi-truong', mau('2026-12-09 07:00:30', 6.5), 'k1')
    req('POST', '/aiot/do-moi-truong', mau('2026-12-09 07:01:00', 9.0), 'k1')   # vượt ngưỡng 8°C
    tu = parse_local('2026-12-09 07:00:00')
    _, _, res = req('GET', f'/api/records?maNode=ESP01&buoc=60&tu={tu}&den={tu + 3600}')
    rows = res['rows']
    assert res['buoc'] == 60 and len(rows) == 2, res
    p0 = next(r for r in rows if r['ts'] == tu)
    assert p0['n'] == 2 and p0['tMin'] == 6.1 and p0['tMax'] == 6.5 and math.isclose(p0['tAvg'], 6.3)

    # Trạng thái node: server tự tính Td/AH, vượt ngưỡng, im lặng, MKT; không lộ key
    _, _, ns = req('GET', '/api/nodes')
    e1 = next(n for n in ns if n['maNode'] == 'ESP01')
    assert 'apiKey' not in e1 and e1['coApiKey'] is True
    assert e1['moiNhat']['t'] == 9.0 and e1['moiNhat']['td'] == calc.dew_point(9.0, 32)
    assert e1['vuotNguong'] is True and e1['online'] is True and e1['giayImLang'] is not None
    assert e1['mkt'] == calc.mean_kinetic_temperature([6.1, 6.5, 9.0])
    now[0] += 3600                                                    # 1 giờ không nhận gì -> offline
    _, _, ns = req('GET', '/api/nodes')
    assert next(n for n in ns if n['maNode'] == 'ESP01')['online'] is False

    # Nạp CSV (định dạng xuất từ SQL Server): bỏ node lạ, chạy lại không nhân đôi, không đánh dấu gửi bù
    with tempfile.TemporaryDirectory() as d:
        f = Path(d) / 'mau.csv'
        f.write_text('"id","maNode","nhietDo","doAm","thoiGian"\n'
                     '1,ESP01,6.20,32.00,2026-12-09 08:00:00.000\n'
                     '2,ESP01,6.10,33.00,2026-12-09 08:00:10.000\n'
                     '3,ESP77,6.10,33.00,2026-12-09 08:00:10.000\n', encoding='utf-8')
        imp = ImportMeasurements(repo, nodes)
        assert imp.execute(read_measurements(f)) == (2, 1)
        assert imp.execute(read_measurements(f)) == (0, 1)
    t8 = parse_local('2026-12-09 08:00:00')
    _, _, res = req('GET', f'/api/records?maNode=ESP01&buoc=1&tu={t8}&den={t8 + 60}')
    assert len(res['rows']) == 2 and not any(r['guiBu'] for r in res['rows'])
    assert res['rows'][0]['thoiGian'] == '2026-12-09 08:00:10' and res['rows'][0]['nhan'] == '08:00:10'

    # Gộp theo NGÀY giờ VN: 23:30 ngày 09 và 00:30 ngày 10 phải ra 2 ngày (gộp theo UTC sẽ ra 1)
    req('POST', '/aiot/do-moi-truong', mau('2026-12-09 23:30:00', 5.0, 'ESP02'))
    req('POST', '/aiot/do-moi-truong', mau('2026-12-10 00:30:00', 7.0, 'ESP02'))
    _, _, res = req('GET', '/api/records?maNode=ESP02&buoc=ngay&tuNgay=2026-12-09&denNgay=2026-12-10')
    by_day = {r['thoiGian']: r for r in res['rows']}
    assert res['buoc'] == 'ngay' and set(by_day) == {'2026-12-09', '2026-12-10'}, res
    assert by_day['2026-12-10']['ts'] == parse_local('2026-12-10 00:00:00') and by_day['2026-12-10']['tMax'] == 7.0
    _, _, res = req('GET', '/api/records?maNode=ESP02&buoc=thang&tuNgay=2026-12-01&denNgay=2026-12-31')
    assert res['buoc'] == 'thang' and [r['thoiGian'] for r in res['rows']] == ['2026-12'] and res['rows'][0]['n'] == 3

    # buoc=auto (mặc định): server tự chọn theo độ dài khoảng
    _, _, res = req('GET', '/api/records?maNode=ESP01&tuNgay=2026-12-09&denNgay=2026-12-09')
    assert res['buoc'] == 300, res['buoc']                         # 1 ngày -> 5 phút (288 điểm)
    assert req('GET', '/api/records?buoc=abc')[0] == 400

    # Danh sách ngày + độ đầy đủ: 08:00:00 & 08:00:10 -> đủ 100% trong khung, phủ 3/8640 ngày
    _, _, days = req('GET', '/api/days?maNode=ESP01')
    d9 = next(d for d in days if d['ngay'] == '2026-12-09')
    assert d9['soBanGhi'] == 5 and d9['gioDau'] == '07:00:00' and d9['gioCuoi'] == '08:00:10', d9
    assert d9['soVuot'] == 1 and d9['tMax'] == 9.0                 # bản ghi 9.0°C > 8°C
    assert d9['mkt'] == calc.mean_kinetic_temperature([6.1, 6.5, 9.0, 6.2, 6.1])
    assert d9['phuNgay'] == round(5 / 8640 * 100, 2)
    assert req('GET', '/api/days?maNode=ESP99')[0] == 404

    # Node: ngày đầu/cuối có dữ liệu (để web mặc định mở đúng ngày)
    _, _, ns = req('GET', '/api/nodes')
    e1 = next(n for n in ns if n['maNode'] == 'ESP01')
    assert e1['ngayDau'] == '2026-12-09' and e1['ngayCuoi'] == '2026-12-09' and e1['dauTien'] == tu

    # Heartbeat (M3) gắn kèm gói + cờ lỗi cảm biến; trường sai kiểu bị bỏ qua, không làm hỏng gói
    hb = {**mau('2026-12-09 09:00:00'), 'td': -9.0, 'ah': 2.4, 'co': 0x08, 'uptime': 3600, 'rssi': -61,
          'heap': 182000, 'ton': 3, 'ghiDe': 0, 'ip': '192.168.1.50', 'camBien': 'DHT11'}
    now[0] = parse_local('2026-12-09 09:00:02')
    assert req('POST', '/aiot/do-moi-truong', hb, 'k1')[0] == 201
    _, _, ns = req('GET', '/api/nodes')
    e1 = next(n for n in ns if n['maNode'] == 'ESP01')
    assert e1['loiCamBien'] is True and e1['moiNhat']['co'] == 8 and e1['moiNhat']['td'] == -9.0
    assert e1['heartbeat'] == {'uptime': 3600, 'rssi': -61, 'heap': 182000, 'ton': 3, 'ghiDe': 0,
                               'ip': '192.168.1.50', 'camBien': 'DHT11', 'luc': now[0]}, e1['heartbeat']
    bad = {**mau('2026-12-09 09:00:10'), 'rssi': 'cao', 'ip': 'javascript:alert(1)', 'uptime': True}
    assert req('POST', '/aiot/do-moi-truong', bad, 'k1')[0] == 201
    _, _, ns = req('GET', '/api/nodes')
    h2 = next(n for n in ns if n['maNode'] == 'ESP01')['heartbeat']
    assert h2['rssi'] is None and h2['ip'] is None and h2['uptime'] is None
    assert next(n for n in ns if n['maNode'] == 'ESP01')['loiCamBien'] is False   # bản ghi mới nhất không có cờ
    assert next(n for n in ns if n['maNode'] == 'ESP02')['heartbeat'] is None

    assert req('GET', '/api/khong-co')[0] == 404
    print('server check: OK')
finally:
    srv.shutdown()
