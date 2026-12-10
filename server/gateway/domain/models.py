"""Thực thể nghiệp vụ. Không phụ thuộc DB, HTTP hay framework nào."""
from __future__ import annotations

from dataclasses import dataclass


# Cờ trạng thái trong mỗi bản ghi (khớp CO_... trong sketch_nov29a.ino)
FLAG_DOOR_OPEN = 0x01
FLAG_ALARM = 0x02
FLAG_HEATER = 0x04
FLAG_SENSOR_FAULT = 0x08      # Tầng 1a trên node: Td > T hoặc AH nhảy bất thường
FLAG_TIME_ADJUSTED = 0x80

# Loại sự kiện trong nhật ký (audit trail GSP)
EV_NODE_OFFLINE = 'NODE_OFFLINE'      # 90 s không nhận gói nào
EV_NODE_ONLINE = 'NODE_ONLINE'
EV_ALARM_ON = 'BAO_DONG'              # firmware báo động thật theo Eq. 5
EV_ALARM_OFF = 'HET_BAO_DONG'
EV_OUT_OF_RANGE = 'VUOT_NGUONG'       # số đo ra ngoài ngưỡng (kể cả lúc còn trong ân hạn τ_g)
EV_BACK_IN_RANGE = 'TRO_LAI_NGUONG'
EV_SENSOR_FAULT = 'LOI_CAM_BIEN'      # Tầng 1a
EV_DOOR_OPEN = 'MO_CUA'               # firmware nhận biết mở cửa (dT/dt tăng vọt)


@dataclass(frozen=True)
class NodeConfig:
    ma_node: str
    api_key: str          # rỗng = chấp nhận không có key (chỉ để firmware cũ chạy tạm)
    khu_vuc: str
    cam_bien: str
    t_min: float
    t_max: float
    h_min: float
    h_max: float


@dataclass(frozen=True)
class Measurement:
    ma_node: str
    measured_at: int      # giờ đo, giây Unix
    temp: float
    rh: float
    dew_point: float      # Td (°C) - Eq. 1
    abs_humidity: float   # AH (g/m³) - Eq. 2
    flags: int | None     # cờ trạng thái từ firmware (cửa, báo động, sưởi, lỗi cảm biến...)
    received_at: int      # giờ server nhận; trễ nhiều so với measured_at = gửi bù từ flash


@dataclass(frozen=True)
class Heartbeat:
    """Tình trạng thiết bị gửi kèm mỗi gói (bài báo III.C). Trường nào firmware không gửi thì None."""
    uptime_s: int | None = None
    rssi_dbm: int | None = None
    free_heap: int | None = None
    queued: int | None = None          # Ton: số bản ghi còn chờ gửi trong flash
    overwritten: int | None = None     # số bản ghi chưa gửi đã mất vì flash đầy
    ip: str | None = None
    sensor: str | None = None
    received_at: int = 0


@dataclass(frozen=True)
class NodeStatus:
    config: NodeConfig
    latest: Measurement | None
    first_measured_at: int | None   # bản ghi cũ nhất của node (để giao diện biết dữ liệu trải từ đâu)
    last_seen: int | None
    online: bool
    silent_seconds: int | None
    out_of_range: bool
    mkt: float | None     # Mean Kinetic Temperature 24 h gần nhất của node (°C) - Eq. 6
    sensor_fault: bool = False
    heartbeat: Heartbeat | None = None
    alarm: bool = False                 # bản ghi mới nhất mang cờ báo động (Eq. 5, firmware quyết định)
    door_open: bool = False


@dataclass(frozen=True)
class Event:
    ma_node: str
    kind: str             # EV_...
    at: int               # thời điểm xảy ra (giây Unix): giờ đo của bản ghi, hoặc lúc mất/có lại kết nối
    detail: str
    id: int | None = None


@dataclass(frozen=True)
class HistoryBucket:
    ma_node: str
    start: int            # đầu nhóm, giây Unix
    t_avg: float
    t_min: float
    t_max: float
    h_avg: float
    h_min: float
    h_max: float
    count: int
    backfilled: bool      # có bản ghi trong nhóm đến trễ (gửi bù)


# Mức gộp: số giây cố định (1 = từng bản ghi) hoặc theo lịch giờ VN
DAY, MONTH = 'ngay', 'thang'
Step = int | str


@dataclass(frozen=True)
class DayAggregate:
    """Số liệu thô 1 ngày (giờ VN) do kho dữ liệu tổng hợp."""
    ma_node: str
    day: str              # YYYY-MM-DD
    count: int
    first: int
    last: int
    t_min: float
    t_max: float
    t_avg: float
    h_min: float
    h_max: float
    h_avg: float
    mkt_term_avg: float   # trung bình exp(-ΔH/(R·T)) để tính MKT không phải kéo từng bản ghi
    out_of_range_count: int


@dataclass(frozen=True)
class DaySummary:
    ma_node: str
    day: str
    count: int
    first: int
    last: int
    t_min: float
    t_max: float
    t_avg: float
    h_min: float
    h_max: float
    h_avg: float
    mkt: float
    out_of_range_count: int
    span_completeness_pct: float   # số bản ghi / số mẫu kỳ vọng từ lần đo đầu đến cuối trong ngày
    day_coverage_pct: float        # số bản ghi / 8640 mẫu của cả ngày (10 s/lần)
