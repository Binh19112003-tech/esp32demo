"""Công thức + luật nghiệp vụ thuần (bài báo Eq. 1, 2, 6 và ngưỡng GSP). Không I/O."""
from __future__ import annotations

import math
from typing import Iterable

from .models import (DAY, EV_ALARM_OFF, EV_ALARM_ON, EV_BACK_IN_RANGE, EV_DOOR_OPEN, EV_OUT_OF_RANGE, EV_SENSOR_FAULT,
                     FLAG_ALARM, FLAG_DOOR_OPEN, FLAG_SENSOR_FAULT, MONTH, DayAggregate, DaySummary, Event, Measurement,
                     NodeConfig, Step)

OFFLINE_AFTER_S = 90      # không nhận gói nào 90 s -> offline (lỡ 3 heartbeat x 30 s)
BACKFILL_AFTER_S = 30     # nhận trễ hơn 30 s so với giờ đo -> bản ghi gửi bù
MKT_WINDOW_S = 24 * 3600
SAMPLE_INTERVAL_S = 10    # firmware đo 10 s/lần
SAMPLES_PER_DAY = 86400 // SAMPLE_INTERVAL_S
_DH_OVER_R = 10_000.0     # ΔH/R (K), ΔH = 83.144 kJ/mol (WHO TRS 961)

# Mức gộp tự động: chọn mức mịn nhất mà vẫn <= TARGET_POINTS điểm trên biểu đồ
TARGET_POINTS = 500
AUTO_STEPS: tuple[Step, ...] = (1, 60, 300, 900, 3600, DAY, MONTH)
_APPROX_S: dict[Step, int] = {1: SAMPLE_INTERVAL_S, DAY: 86400, MONTH: 30 * 86400}


def dew_point(temp: float, rh: float) -> float:
    """Điểm sương Td (°C), Magnus-Tetens."""
    rh = max(1.0, min(100.0, rh))
    a, b = 17.625, 243.04
    gamma = math.log(rh / 100) + a * temp / (b + temp)
    return round(b * gamma / (a - gamma), 2)


def abs_humidity(temp: float, rh: float) -> float:
    """Độ ẩm tuyệt đối AH (g/m³)."""
    rh = max(1.0, min(100.0, rh))
    return round(6.112 * math.exp(17.67 * temp / (temp + 243.5)) * rh * 2.1674 / (273.15 + temp), 2)


def mkt_term(temp_c: float) -> float:
    """Số hạng exp(-ΔH/(R·T)) của MKT; kho dữ liệu lấy trung bình số hạng này theo nhóm."""
    return math.exp(-_DH_OVER_R / (temp_c + 273.15))


def mkt_from_mean_term(mean_term: float) -> float:
    return round(_DH_OVER_R / -math.log(mean_term) - 273.15, 2)


def mean_kinetic_temperature(temps_c: Iterable[float]) -> float | None:
    """MKT (°C) = (ΔH/R) / -ln(mean(exp(-ΔH/(R·T)))), T tính bằng Kelvin."""
    terms = [mkt_term(t) for t in temps_c]
    return mkt_from_mean_term(sum(terms) / len(terms)) if terms else None


def choose_step(span_s: int) -> Step:
    for step in AUTO_STEPS:
        if span_s / _APPROX_S.get(step, step) <= TARGET_POINTS:   # type: ignore[arg-type]
            return step
    return MONTH


def summarize_day(a: DayAggregate) -> DaySummary:
    expected = (a.last - a.first) // SAMPLE_INTERVAL_S + 1
    return DaySummary(
        ma_node=a.ma_node, day=a.day, count=a.count, first=a.first, last=a.last,
        t_min=a.t_min, t_max=a.t_max, t_avg=a.t_avg, h_min=a.h_min, h_max=a.h_max, h_avg=a.h_avg,
        mkt=mkt_from_mean_term(a.mkt_term_avg), out_of_range_count=a.out_of_range_count,
        span_completeness_pct=round(min(100.0, a.count / expected * 100), 2),
        day_coverage_pct=round(min(100.0, a.count / SAMPLES_PER_DAY * 100), 2),
    )


def make_measurement(ma_node: str, measured_at: int, temp: float, rh: float, received_at: int,
                     dew: float | None = None, ah: float | None = None, flags: int | None = None) -> Measurement:
    """Tạo bản ghi; firmware chưa gửi Td/AH thì server tự tính."""
    return Measurement(
        ma_node=ma_node, measured_at=measured_at, temp=temp, rh=rh,
        dew_point=dew if dew is not None else dew_point(temp, rh),
        abs_humidity=ah if ah is not None else abs_humidity(temp, rh),
        flags=flags, received_at=received_at,
    )


def is_online(last_seen: int | None, now: float) -> bool:
    return last_seen is not None and now - last_seen <= OFFLINE_AFTER_S


def is_out_of_range(cfg: NodeConfig, m: Measurement | None) -> bool:
    if m is None:
        return False
    return not (cfg.t_min <= m.temp <= cfg.t_max and cfg.h_min <= m.rh <= cfg.h_max)


def has_flag(m: Measurement | None, flag: int) -> bool:
    return m is not None and m.flags is not None and bool(m.flags & flag)


def has_sensor_fault(m: Measurement | None) -> bool:
    return has_flag(m, FLAG_SENSOR_FAULT)


def record_events(cfg: NodeConfig, prev: Measurement | None, m: Measurement) -> list[Event]:
    """Sự kiện sinh ra khi trạng thái đổi giữa bản ghi trước (theo giờ đo) và bản ghi mới."""
    so = f'T={m.temp:g}°C RH={m.rh:g}%'
    nguong = f'ngưỡng {cfg.t_min:g}–{cfg.t_max:g}°C, {cfg.h_min:g}–{cfg.h_max:g}%'
    out: list[Event] = []

    def doi(flag: int, kind_on: str, kind_off: str | None, detail: str) -> None:
        now, before = has_flag(m, flag), has_flag(prev, flag)
        if now and not before:
            out.append(Event(m.ma_node, kind_on, m.measured_at, detail))
        elif before and not now and kind_off:
            out.append(Event(m.ma_node, kind_off, m.measured_at, so))

    doi(FLAG_ALARM, EV_ALARM_ON, EV_ALARM_OFF, f'{so} ({nguong})')
    doi(FLAG_SENSOR_FAULT, EV_SENSOR_FAULT, None, f'{so}, Td={m.dew_point:g}°C AH={m.abs_humidity:g} g/m³')
    doi(FLAG_DOOR_OPEN, EV_DOOR_OPEN, None, so)
    ngoai, ngoai_truoc = is_out_of_range(cfg, m), is_out_of_range(cfg, prev)
    if ngoai and not ngoai_truoc:
        out.append(Event(m.ma_node, EV_OUT_OF_RANGE, m.measured_at, f'{so} ({nguong})'))
    elif ngoai_truoc and not ngoai:
        out.append(Event(m.ma_node, EV_BACK_IN_RANGE, m.measured_at, so))
    return out


def format_duration(seconds: int) -> str:
    """Khoảng thời gian dễ đọc: '1 ngày 12 giờ 55 phút', '2 giờ 5 phút', '6 phút 40 giây'."""
    d, r = divmod(max(0, int(seconds)), 86400)
    h, r = divmod(r, 3600)
    m, s = divmod(r, 60)
    if d:
        return f'{d} ngày {h} giờ {m} phút'
    if h:
        return f'{h} giờ {m} phút'
    return f'{m} phút {s} giây'
