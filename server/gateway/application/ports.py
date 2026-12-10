"""Cổng (port) mà use case cần. Hạ tầng (SQLite...) hiện thực các Protocol này."""
from __future__ import annotations

from typing import Iterable, Protocol

from ..domain.models import DayAggregate, Event, Heartbeat, HistoryBucket, Measurement, NodeConfig


class MeasurementRepository(Protocol):
    def add(self, m: Measurement) -> tuple[int, bool]:
        """Lưu 1 bản ghi. Trả (id, mới_thêm). Trùng (ma_node, measured_at) -> (id cũ, False)."""
        ...

    def add_many(self, ms: Iterable[Measurement]) -> int:
        """Lưu nhiều bản ghi, bỏ qua trùng. Trả số bản ghi thêm mới."""
        ...

    def latest_per_node(self) -> dict[str, tuple[Measurement, int, int]]:
        """ma_node -> (bản ghi đo gần nhất, lần cuối server nhận gói, giờ đo của bản ghi cũ nhất)."""
        ...

    def temps_between(self, ma_node: str, start: int, end: int) -> list[float]:
        ...

    def history(self, ma_node: str | None, start: int, end: int, step_s: int, limit: int) -> list[HistoryBucket]:
        """Gộp theo nhóm step_s giây (TB/min/max), mới nhất trước."""
        ...

    def history_calendar(self, ma_node: str | None, start: int, end: int, unit: str, limit: int) -> list[HistoryBucket]:
        """Gộp theo ngày/tháng lịch giờ VN (unit = DAY | MONTH), mới nhất trước."""
        ...

    def daily(self, cfg: NodeConfig) -> list[DayAggregate]:
        """Tổng hợp từng ngày (giờ VN) của 1 node, mới nhất trước."""
        ...

    def save_heartbeat(self, ma_node: str, hb: Heartbeat) -> None:
        """Ghi đè tình trạng thiết bị mới nhất của node."""
        ...

    def heartbeats(self) -> dict[str, Heartbeat]:
        ...

    def previous(self, ma_node: str, measured_at: int) -> Measurement | None:
        """Bản ghi ngay trước measured_at (theo giờ đo) của node."""
        ...

    def add_events(self, events: Iterable[Event]) -> None:
        ...

    def last_event(self, ma_node: str, kinds: tuple[str, ...]) -> Event | None:
        """Sự kiện mới nhất của node thuộc các loại cho trước."""
        ...

    def events(self, ma_node: str | None, start: int | None, end: int | None, limit: int) -> list[Event]:
        """Nhật ký sự kiện, mới nhất trước."""
        ...
