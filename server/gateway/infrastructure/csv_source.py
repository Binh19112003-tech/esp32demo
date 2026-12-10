"""Đọc CSV xuất từ SQL Server: "id","maNode","nhietDo","doAm","thoiGian" (2026-12-09 07:00:00.000)."""
from __future__ import annotations

import csv
from pathlib import Path
from typing import Iterator

from ..domain.calculations import make_measurement
from ..domain.models import Measurement
from .time_format import parse_local


def read_measurements(path: Path) -> Iterator[Measurement]:
    with path.open(encoding='utf-8-sig', newline='') as f:
        for row in csv.DictReader(f):
            ts = parse_local(row['thoiGian'][:19])   # bỏ phần mili giây
            # Dữ liệu đợt thử được ghi trực tiếp lúc đo -> nhận lúc = giờ đo (không phải gửi bù)
            yield make_measurement(row['maNode'], ts, float(row['nhietDo']), float(row['doAm']), ts)
