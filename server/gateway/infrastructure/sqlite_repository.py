"""Hiện thực MeasurementRepository bằng SQLite (thư viện chuẩn)."""
from __future__ import annotations

import sqlite3
import threading
from typing import Iterable

from ..domain.calculations import BACKFILL_AFTER_S, mkt_term
from ..domain.models import DAY, DayAggregate, Event, Heartbeat, HistoryBucket, Measurement, NodeConfig
from .time_format import UTC_OFFSET_S

_SCHEMA = """
CREATE TABLE IF NOT EXISTS records(
  id INTEGER PRIMARY KEY,
  maNode TEXT NOT NULL,
  thoiGian INTEGER NOT NULL,      -- giờ đo (giây Unix)
  t REAL NOT NULL, h REAL NOT NULL,
  td REAL NOT NULL, ah REAL NOT NULL, co INTEGER,
  nhanLuc INTEGER NOT NULL,       -- giờ server nhận
  UNIQUE(maNode, thoiGian)        -- chống trùng khi ESP gửi lại sau timeout
);
CREATE TABLE IF NOT EXISTS node_state(   -- heartbeat mới nhất của mỗi node (ghi đè)
  maNode TEXT PRIMARY KEY,
  uptime INTEGER, rssi INTEGER, heap INTEGER, ton INTEGER, ghiDe INTEGER,
  ip TEXT, camBien TEXT, nhanLuc INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS events(       -- nhật ký sự kiện (audit trail GSP), chỉ thêm, không sửa
  id INTEGER PRIMARY KEY,
  maNode TEXT NOT NULL, loai TEXT NOT NULL,
  luc INTEGER NOT NULL,                  -- thời điểm xảy ra (giây Unix)
  chiTiet TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_luc ON events(luc);
"""
_COLS = 'maNode, thoiGian, t, h, td, ah, co, nhanLuc'


def _row(m: Measurement) -> tuple:
    return (m.ma_node, m.measured_at, m.temp, m.rh, m.dew_point, m.abs_humidity, m.flags, m.received_at)


class SqliteMeasurementRepository:
    def __init__(self, path: str):
        # Một kết nối dùng chung cho mọi luồng HTTP, khoá để ghi/đọc tuần tự.
        # ponytail: khoá toàn cục, đủ cho vài node x 10 s; nhiều node thì mở kết nối theo luồng + WAL.
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        # Công thức MKT nằm ở domain; SQLite gọi lại hàm Python để lấy trung bình ngay trong SQL
        self._db.create_function('mkt_term', 1, mkt_term, deterministic=True)
        self._lock = threading.Lock()
        with self._lock:
            self._db.executescript(_SCHEMA)

    def add(self, m: Measurement) -> tuple[int, bool]:
        with self._lock, self._db:
            cur = self._db.execute(f'INSERT OR IGNORE INTO records({_COLS}) VALUES (?,?,?,?,?,?,?,?)', _row(m))
            if cur.rowcount:
                return cur.lastrowid, True
            r = self._db.execute('SELECT id FROM records WHERE maNode=? AND thoiGian=?',
                                 (m.ma_node, m.measured_at)).fetchone()
            return r['id'], False

    def add_many(self, ms: Iterable[Measurement]) -> int:
        with self._lock, self._db:
            before = self._db.total_changes
            self._db.executemany(f'INSERT OR IGNORE INTO records({_COLS}) VALUES (?,?,?,?,?,?,?,?)',
                                 (_row(m) for m in ms))
            return self._db.total_changes - before

    def latest_per_node(self) -> dict[str, tuple[Measurement, int, int]]:
        sql = f"""SELECT {_COLS}, m.lastSeen, m.dauTien FROM records r JOIN
                  (SELECT maNode mn, MAX(thoiGian) tg, MIN(thoiGian) dauTien, MAX(nhanLuc) lastSeen
                   FROM records GROUP BY maNode) m
                  ON r.maNode = m.mn AND r.thoiGian = m.tg"""
        with self._lock:
            rows = self._db.execute(sql).fetchall()
        return {
            r['maNode']: (Measurement(r['maNode'], r['thoiGian'], r['t'], r['h'], r['td'], r['ah'], r['co'],
                                      r['nhanLuc']), r['lastSeen'], r['dauTien'])
            for r in rows
        }

    def temps_between(self, ma_node: str, start: int, end: int) -> list[float]:
        with self._lock:
            rows = self._db.execute('SELECT t FROM records WHERE maNode=? AND thoiGian BETWEEN ? AND ?',
                                    (ma_node, start, end)).fetchall()
        return [r['t'] for r in rows]

    def history(self, ma_node: str | None, start: int, end: int, step_s: int, limit: int) -> list[HistoryBucket]:
        sql = """SELECT maNode, (thoiGian / :b) * :b ts,
                   avg(t) tAvg, min(t) tMin, max(t) tMax, avg(h) hAvg, min(h) hMin, max(h) hMax,
                   count(*) n, max(nhanLuc - thoiGian) tre
                 FROM records
                 WHERE thoiGian BETWEEN :tu AND :den AND (:ma IS NULL OR maNode = :ma)
                 GROUP BY maNode, thoiGian / :b ORDER BY ts DESC LIMIT :lim"""
        with self._lock:
            rows = self._db.execute(sql, {'b': step_s, 'tu': start, 'den': end, 'ma': ma_node, 'lim': limit}).fetchall()
        return [
            HistoryBucket(r['maNode'], r['ts'], r['tAvg'], r['tMin'], r['tMax'], r['hAvg'], r['hMin'], r['hMax'],
                          r['n'], r['tre'] > BACKFILL_AFTER_S)
            for r in rows
        ]

    def history_calendar(self, ma_node: str | None, start: int, end: int, unit: str, limit: int) -> list[HistoryBucket]:
        # Khoá nhóm = ngày/tháng theo giờ VN; đầu nhóm = 00:00 giờ VN của ngày/ngày 1 đó
        fmt = '%Y-%m-%d' if unit == DAY else '%Y-%m-01'
        sql = """SELECT maNode, strftime(:fmt, thoiGian + :off, 'unixepoch') k,
                   CAST(strftime('%s', strftime(:fmt, thoiGian + :off, 'unixepoch')) AS INTEGER) - :off ts,
                   avg(t) tAvg, min(t) tMin, max(t) tMax, avg(h) hAvg, min(h) hMin, max(h) hMax,
                   count(*) n, max(nhanLuc - thoiGian) tre
                 FROM records
                 WHERE thoiGian BETWEEN :tu AND :den AND (:ma IS NULL OR maNode = :ma)
                 GROUP BY maNode, k ORDER BY ts DESC LIMIT :lim"""
        with self._lock:
            rows = self._db.execute(sql, {'fmt': fmt, 'off': UTC_OFFSET_S, 'tu': start, 'den': end,
                                          'ma': ma_node, 'lim': limit}).fetchall()
        return [
            HistoryBucket(r['maNode'], r['ts'], r['tAvg'], r['tMin'], r['tMax'], r['hAvg'], r['hMin'], r['hMax'],
                          r['n'], r['tre'] > BACKFILL_AFTER_S)
            for r in rows
        ]

    def daily(self, cfg: NodeConfig) -> list[DayAggregate]:
        # ponytail: điều kiện vượt ngưỡng viết lại bằng SQL (trùng ý với domain.is_out_of_range) để đếm
        # trong 1 lần quét; đổi luật ngưỡng thì sửa cả hai chỗ.
        sql = """SELECT strftime('%Y-%m-%d', thoiGian + :off, 'unixepoch') ngay, count(*) n,
                   min(thoiGian) dau, max(thoiGian) cuoi,
                   min(t) tMin, max(t) tMax, avg(t) tAvg, min(h) hMin, max(h) hMax, avg(h) hAvg,
                   avg(mkt_term(t)) mktTerm,
                   sum(CASE WHEN t < :tmin OR t > :tmax OR h < :hmin OR h > :hmax THEN 1 ELSE 0 END) vuot
                 FROM records WHERE maNode = :ma
                 GROUP BY ngay ORDER BY ngay DESC"""
        with self._lock:
            rows = self._db.execute(sql, {'off': UTC_OFFSET_S, 'ma': cfg.ma_node, 'tmin': cfg.t_min,
                                          'tmax': cfg.t_max, 'hmin': cfg.h_min, 'hmax': cfg.h_max}).fetchall()
        return [
            DayAggregate(cfg.ma_node, r['ngay'], r['n'], r['dau'], r['cuoi'], r['tMin'], r['tMax'], r['tAvg'],
                         r['hMin'], r['hMax'], r['hAvg'], r['mktTerm'], r['vuot'])
            for r in rows
        ]

    def save_heartbeat(self, ma_node: str, hb: Heartbeat) -> None:
        with self._lock, self._db:
            self._db.execute(
                'INSERT OR REPLACE INTO node_state(maNode, uptime, rssi, heap, ton, ghiDe, ip, camBien, nhanLuc) '
                'VALUES (?,?,?,?,?,?,?,?,?)',
                (ma_node, hb.uptime_s, hb.rssi_dbm, hb.free_heap, hb.queued, hb.overwritten, hb.ip, hb.sensor,
                 hb.received_at))

    def heartbeats(self) -> dict[str, Heartbeat]:
        with self._lock:
            rows = self._db.execute('SELECT * FROM node_state').fetchall()
        return {
            r['maNode']: Heartbeat(r['uptime'], r['rssi'], r['heap'], r['ton'], r['ghiDe'], r['ip'], r['camBien'],
                                   r['nhanLuc'])
            for r in rows
        }

    def previous(self, ma_node: str, measured_at: int) -> Measurement | None:
        with self._lock:
            r = self._db.execute(f'SELECT {_COLS} FROM records WHERE maNode=? AND thoiGian<? '
                                 'ORDER BY thoiGian DESC LIMIT 1', (ma_node, measured_at)).fetchone()
        return None if r is None else Measurement(r['maNode'], r['thoiGian'], r['t'], r['h'], r['td'], r['ah'],
                                                  r['co'], r['nhanLuc'])

    def add_events(self, events: Iterable[Event]) -> None:
        rows = [(e.ma_node, e.kind, e.at, e.detail) for e in events]
        if not rows:
            return
        with self._lock, self._db:
            self._db.executemany('INSERT INTO events(maNode, loai, luc, chiTiet) VALUES (?,?,?,?)', rows)

    def last_event(self, ma_node: str, kinds: tuple[str, ...]) -> Event | None:
        q = ','.join('?' * len(kinds))
        with self._lock:
            r = self._db.execute(f'SELECT * FROM events WHERE maNode=? AND loai IN ({q}) ORDER BY luc DESC, id DESC '
                                 'LIMIT 1', (ma_node, *kinds)).fetchone()
        return None if r is None else Event(r['maNode'], r['loai'], r['luc'], r['chiTiet'], r['id'])

    def events(self, ma_node: str | None, start: int | None, end: int | None, limit: int) -> list[Event]:
        with self._lock:
            rows = self._db.execute(
                'SELECT * FROM events WHERE (:ma IS NULL OR maNode=:ma) AND (:tu IS NULL OR luc>=:tu) '
                'AND (:den IS NULL OR luc<=:den) ORDER BY luc DESC, id DESC LIMIT :lim',
                {'ma': ma_node, 'tu': start, 'den': end, 'lim': limit}).fetchall()
        return [Event(r['maNode'], r['loai'], r['luc'], r['chiTiet'], r['id']) for r in rows]
