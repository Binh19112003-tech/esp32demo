"""Composition root: lắp ráp domain / application / infrastructure / interfaces.

  python server/main.py serve                  # gateway cổng 1100 (ESP32 + web)
  python server/main.py import-csv data/x.csv  # nạp dữ liệu có sẵn (CSV xuất từ SQL Server)

Biến môi trường: PORT (1100), DB_PATH (server/data.db), NODES_FILE (server/nodes.json).
"""
from __future__ import annotations

import argparse
import os
import sys
import threading
import time
import traceback
from http.server import ThreadingHTTPServer
from pathlib import Path

from gateway.application.use_cases import (GetDailySummary, GetEvents, GetHistory, ImportMeasurements,
                                          IngestMeasurement, ListNodeStatus, SuperviseNodes)
from gateway.infrastructure.csv_source import read_measurements
from gateway.infrastructure.node_config import load_nodes
from gateway.infrastructure.sqlite_repository import SqliteMeasurementRepository
from gateway.interfaces.http_api import ApiUseCases, make_handler

ROOT = Path(__file__).resolve().parent


def _nodes():
    path = Path(os.environ.get('NODES_FILE', ROOT / 'nodes.json'))
    if not path.exists():
        print(f'Chưa có {path} -> dùng nodes.example.json (copy ra nodes.json rồi đặt apiKey)', file=sys.stderr)
        path = ROOT / 'nodes.example.json'
    nodes = load_nodes(path)
    for ma, c in nodes.items():
        if not c.api_key:
            print(f'CẢNH BÁO: {ma} chưa có apiKey -> ai trong LAN cũng gửi giả được dữ liệu node này', file=sys.stderr)
    return nodes


def _repo():
    return SqliteMeasurementRepository(os.environ.get('DB_PATH', str(ROOT / 'data.db')))


def serve() -> None:
    nodes, repo, clock = _nodes(), _repo(), time.time
    uc = ApiUseCases(IngestMeasurement(repo, nodes, clock), ListNodeStatus(repo, nodes, clock),
                     GetHistory(repo, clock), GetDailySummary(repo, nodes), GetEvents(repo))
    giam_sat = SuperviseNodes(repo, nodes, clock)

    def vong_giam_sat() -> None:   # NODE_OFFLINE/ONLINE vẫn được ghi kể cả khi không ai mở web
        while True:
            try:
                for e in giam_sat.execute():
                    print(f'[{e.kind}] {e.ma_node}: {e.detail}')
            except Exception:
                traceback.print_exc()
            time.sleep(10)

    threading.Thread(target=vong_giam_sat, daemon=True).start()
    dist = (ROOT.parent / 'dist').resolve()
    port = int(os.environ.get('PORT', 1100))
    httpd = ThreadingHTTPServer(('0.0.0.0', port), make_handler(uc, dist if dist.is_dir() else None))
    print(f'Gateway chạy cổng {port}. ESP32 gửi tới http://<IP máy này>:{port}/aiot/do-moi-truong')
    httpd.serve_forever()


def import_csv(path: Path) -> None:
    added, unknown = ImportMeasurements(_repo(), _nodes()).execute(read_measurements(path))
    print(f'Đã nạp {added} bản ghi mới từ {path.name} (bỏ {unknown} bản ghi của node chưa đăng ký; trùng tự bỏ qua)')


if __name__ == '__main__':
    p = argparse.ArgumentParser(description='Gateway nhiệt ẩm GSP')
    sub = p.add_subparsers(dest='cmd', required=True)
    sub.add_parser('serve')
    sub.add_parser('import-csv').add_argument('csv', type=Path)
    a = p.parse_args()
    serve() if a.cmd == 'serve' else import_csv(a.csv)
