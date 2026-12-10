"""Use case: điều phối domain + port. Không biết HTTP hay SQL."""
from __future__ import annotations

import hmac
import math
from dataclasses import dataclass, replace
from typing import Callable, Iterable

from ..domain import calculations as calc
from ..domain.models import (DAY, MONTH, DaySummary, Heartbeat, HistoryBucket, Measurement, NodeConfig, NodeStatus,
                             Step)
from .ports import MeasurementRepository

Clock = Callable[[], float]
MAX_HISTORY_ROWS = 2000


# Lỗi nghiệp vụ; tầng interfaces tự quyết định mã HTTP tương ứng
class UnknownNode(Exception): ...
class Unauthorized(Exception): ...
class InvalidMeasurement(Exception): ...


@dataclass(frozen=True)
class IngestCommand:
    ma_node: str
    measured_at: int
    temp: float
    rh: float
    api_key: str | None
    dew_point: float | None = None
    abs_humidity: float | None = None
    flags: int | None = None
    heartbeat: Heartbeat | None = None


@dataclass(frozen=True)
class IngestResult:
    id: int
    duplicate: bool


class IngestMeasurement:
    def __init__(self, repo: MeasurementRepository, nodes: dict[str, NodeConfig], clock: Clock):
        self._repo, self._nodes, self._clock = repo, nodes, clock

    def execute(self, cmd: IngestCommand) -> IngestResult:
        cfg = self._nodes.get(cmd.ma_node)
        if cfg is None:
            raise UnknownNode(cmd.ma_node)
        if cfg.api_key and not (cmd.api_key and hmac.compare_digest(cmd.api_key.encode(), cfg.api_key.encode())):
            raise Unauthorized(cmd.ma_node)
        if not all(math.isfinite(v) for v in (cmd.temp, cmd.rh)):
            raise InvalidMeasurement('nhietDo/doAm không hợp lệ')
        now = int(self._clock())
        m = calc.make_measurement(cmd.ma_node, cmd.measured_at, cmd.temp, cmd.rh, now,
                                  cmd.dew_point, cmd.abs_humidity, cmd.flags)
        id_, created = self._repo.add(m)
        if cmd.heartbeat is not None:   # tình trạng hiện tại của thiết bị, kể cả khi gói đang là gửi bù
            self._repo.save_heartbeat(cmd.ma_node, replace(cmd.heartbeat, received_at=now))
        return IngestResult(id_, duplicate=not created)


class ListNodeStatus:
    def __init__(self, repo: MeasurementRepository, nodes: dict[str, NodeConfig], clock: Clock):
        self._repo, self._nodes, self._clock = repo, nodes, clock

    def execute(self) -> list[NodeStatus]:
        now = self._clock()
        latest = self._repo.latest_per_node()
        heartbeats = self._repo.heartbeats()
        out = []
        for ma, cfg in self._nodes.items():
            m, last_seen, first_at = latest.get(ma, (None, None, None))
            mkt = None
            if m is not None:   # MKT 24 h tính lùi từ lần đo cuối (node tắt lâu vẫn xem được)
                mkt = calc.mean_kinetic_temperature(
                    self._repo.temps_between(ma, m.measured_at - calc.MKT_WINDOW_S, m.measured_at))
            out.append(NodeStatus(
                config=cfg, latest=m, first_measured_at=first_at, last_seen=last_seen,
                online=calc.is_online(last_seen, now),
                silent_seconds=max(0, int(now - last_seen)) if last_seen is not None else None,
                out_of_range=calc.is_out_of_range(cfg, m),
                mkt=mkt,
                sensor_fault=calc.has_sensor_fault(m),
                heartbeat=heartbeats.get(ma),
            ))
        return out


@dataclass(frozen=True)
class HistoryResult:
    step: Step                 # mức gộp thực tế đã dùng (khi yêu cầu 'auto' thì server tự chọn)
    buckets: list[HistoryBucket]
    truncated: bool            # chạm giới hạn số nhóm -> phần cũ bị cắt, nên chọn mức gộp thô hơn


class GetHistory:
    def __init__(self, repo: MeasurementRepository, clock: Clock):
        self._repo, self._clock = repo, clock

    def execute(self, ma_node: str | None, start: int | None, end: int | None, step: Step | None) -> HistoryResult:
        """step: số giây (1 = từng bản ghi), DAY, MONTH, hoặc None = tự chọn theo độ dài khoảng."""
        end = int(self._clock()) if end is None else end
        start = end - 3600 if start is None else start
        if step is None:
            step = calc.choose_step(end - start)
        if step in (DAY, MONTH):
            rows = self._repo.history_calendar(ma_node, start, end, str(step), MAX_HISTORY_ROWS)
        else:
            step = max(1, int(step))
            rows = self._repo.history(ma_node, start, end, step, MAX_HISTORY_ROWS)
        return HistoryResult(step, rows, truncated=len(rows) >= MAX_HISTORY_ROWS)


class GetDailySummary:
    """Bảng ngày có dữ liệu + độ đầy đủ (chứng minh 'data completeness' cho GSP)."""

    def __init__(self, repo: MeasurementRepository, nodes: dict[str, NodeConfig]):
        self._repo, self._nodes = repo, nodes

    def execute(self, ma_node: str) -> list[DaySummary]:
        cfg = self._nodes.get(ma_node)
        if cfg is None:
            raise UnknownNode(ma_node)
        return [calc.summarize_day(a) for a in self._repo.daily(cfg)]


class ImportMeasurements:
    """Nạp dữ liệu có sẵn (CSV xuất từ SQL Server...). Bỏ node chưa đăng ký và bản ghi trùng."""

    def __init__(self, repo: MeasurementRepository, nodes: dict[str, NodeConfig]):
        self._repo, self._nodes = repo, nodes

    def execute(self, ms: Iterable[Measurement]) -> tuple[int, int]:
        known, unknown = [], 0
        for m in ms:
            if m.ma_node in self._nodes:
                known.append(m)
            else:
                unknown += 1
        return self._repo.add_many(known), unknown
