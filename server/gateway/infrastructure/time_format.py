"""Giờ "YYYY-MM-DD HH:MM:SS" theo giờ VN (firmware đặt TZ ICT-7, SQL Server lưu giờ địa phương)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

UTC_OFFSET_S = 7 * 3600          # VN không đổi giờ mùa hè -> cộng cố định được
VN = timezone(timedelta(seconds=UTC_OFFSET_S))


def parse_local(s: str) -> int:
    """ValueError nếu sai định dạng."""
    return int(datetime.strptime(s, '%Y-%m-%d %H:%M:%S').replace(tzinfo=VN).timestamp())


def day_start(day: str) -> int:
    """'YYYY-MM-DD' -> giây Unix lúc 00:00:00 giờ VN. ValueError nếu sai định dạng."""
    return int(datetime.strptime(day, '%Y-%m-%d').replace(tzinfo=VN).timestamp())


def format_local(ts: int, fmt: str = '%Y-%m-%d %H:%M:%S') -> str:
    return datetime.fromtimestamp(ts, VN).strftime(fmt)
