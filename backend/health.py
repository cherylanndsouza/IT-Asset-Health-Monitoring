"""Devices, metrics, health scores and alerts (the ER diagram), plus their routes."""
import logging
import socket
import sqlite3
import threading
import time
from datetime import datetime, timedelta

import psutil
from flask import Blueprint, g, jsonify, request

from auth import DB_PATH, get_db, login_required
from monitor import get_cpu_info, get_device_info, get_ram_info, get_storage_info

log = logging.getLogger(__name__)
health_bp = Blueprint("health", __name__)

RECORD_EVERY_SECONDS = 60      # save at most one metrics row per minute
ALERT_COOLDOWN_MINUTES = 30    # don't repeat the same alert type within this time
COOLDOWN_OVERRIDES = {         # slow-changing problems alert at most once a day
    "LONG_UPTIME": 24 * 60,
}
KEEP_METRIC_DAYS = 14
KEEP_ALERT_DAYS = 30
LONG_UPTIME_DAYS = 7

CPU_COUNT = psutil.cpu_count(logical=True) or 1
NEW_METRIC_COLUMNS = (
    "swap_usage", "disk_read_kbps", "disk_write_kbps", "net_down_kbps", "net_up_kbps",
)


# ---------- database ----------
def init_health_tables():
    with sqlite3.connect(DB_PATH) as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS devices (
                device_id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id   INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
                hostname  TEXT NOT NULL,
                os        TEXT,
                processor TEXT,
                UNIQUE (user_id, hostname)
            );
            CREATE TABLE IF NOT EXISTS metrics (
                metric_id       INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id       INTEGER NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
                timestamp       TEXT NOT NULL,
                cpu_usage       REAL,
                ram_usage       REAL,
                storage_usage   REAL,
                battery_percent REAL
            );
            CREATE TABLE IF NOT EXISTS health_scores (
                score_id      INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id     INTEGER NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
                score         INTEGER NOT NULL,
                status        TEXT NOT NULL,
                calculated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS alerts (
                alert_id   INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id  INTEGER NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
                alert_type TEXT NOT NULL,
                message    TEXT NOT NULL,
                severity   TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_metrics_device_time ON metrics (device_id, timestamp);
            CREATE INDEX IF NOT EXISTS idx_scores_device_time ON health_scores (device_id, calculated_at);
            CREATE INDEX IF NOT EXISTS idx_alerts_device_time ON alerts (device_id, created_at);
            """
        )
        # Older databases: add the new metric columns if they are missing
        existing = {row[1] for row in db.execute("PRAGMA table_info(metrics)")}
        for column in NEW_METRIC_COLUMNS:
            if column not in existing:
                db.execute(f"ALTER TABLE metrics ADD COLUMN {column} REAL")


def _db():
    db = get_db()
    db.execute("PRAGMA foreign_keys = ON")
    return db


def ensure_device(user_id):
    """Return this user's row for the PC the backend runs on, creating it if needed."""
    db = _db()
    hostname = socket.gethostname()
    row = db.execute(
        "SELECT * FROM devices WHERE user_id = ? AND hostname = ?", (user_id, hostname)
    ).fetchone()
    if row:
        return row

    info = get_device_info()
    os_name = f"{info.get('os', '')} {info.get('os_release', '')}".strip()
    cursor = db.execute(
        "INSERT INTO devices (user_id, hostname, os, processor) VALUES (?, ?, ?, ?)",
        (user_id, hostname, os_name, str(info.get("processor") or "")),
    )
    db.commit()
    return db.execute("SELECT * FROM devices WHERE device_id = ?", (cursor.lastrowid,)).fetchone()


# ---------- simple sensors ----------
def get_battery_info():
    try:
        battery = psutil.sensors_battery()
    except Exception:
        battery = None
    if battery is None:
        return None  # desktop PC or no battery sensor
    secs = battery.secsleft
    minutes = secs // 60 if isinstance(secs, int) and secs > 0 else None
    return {
        "percent": int(round(battery.percent)),
        "plugged_in": bool(battery.power_plugged),
        "minutes_left": minutes,
    }


def get_swap_info():
    try:
        swap = psutil.swap_memory()
    except Exception:
        return None
    if not swap.total:
        return None
    return {
        "usage_percent": round(swap.percent, 1),
        "used_gb": round(swap.used / 1024 ** 3, 1),
        "total_gb": round(swap.total / 1024 ** 3, 1),
    }


def get_uptime():
    try:
        boot = psutil.boot_time()
    except Exception:
        return None
    seconds = max(0, int(time.time() - boot))
    return {
        "seconds": seconds,
        "days": seconds // 86400,
        "boot_time": datetime.fromtimestamp(boot).isoformat(timespec="seconds"),
    }


def get_network_totals():
    try:
        net = psutil.net_io_counters()
    except Exception:
        net = None
    if net is None:
        return {"total_down_gb": None, "total_up_gb": None}
    return {
        "total_down_gb": round(net.bytes_recv / 1024 ** 3, 2),
        "total_up_gb": round(net.bytes_sent / 1024 ** 3, 2),
    }


# ---------- live samples that need two readings (speeds, per-core, per-app CPU) ----------
_SAMPLE_MIN_SECONDS = 3
_sample_lock = threading.Lock()
_sample = {"time": 0.0, "data": None}
_last_io = None


def _read_io():
    try:
        net = psutil.net_io_counters()
        disk = psutil.disk_io_counters()
    except Exception:
        return None
    return (
        time.monotonic(),
        net.bytes_recv if net else 0,
        net.bytes_sent if net else 0,
        disk.read_bytes if disk else 0,
        disk.write_bytes if disk else 0,
    )


def _compute_io_rates():
    """KB/s since the previous reading, or None if there is nothing to compare yet."""
    global _last_io
    current = _read_io()
    previous, _last_io = _last_io, current
    if current is None or previous is None:
        return None
    seconds = current[0] - previous[0]
    if seconds <= 0:
        return None

    def rate(index):
        return round(max(0, current[index] - previous[index]) / seconds / 1024, 1)

    return {
        "net_down_kbps": rate(1),
        "net_up_kbps": rate(2),
        "disk_read_kbps": rate(3),
        "disk_write_kbps": rate(4),
    }


def _collect_processes():
    """Group running processes by name and return the top 5 by CPU and by memory."""
    groups = {}
    for proc in psutil.process_iter(["pid", "name", "cpu_percent", "memory_info"]):
        info = proc.info
        name = info.get("name") or "Unknown"
        if info.get("pid") == 0 or name == "System Idle Process":
            continue
        memory = info.get("memory_info")
        entry = groups.setdefault(
            name, {"name": name, "cpu_percent": 0.0, "memory_mb": 0.0, "count": 0}
        )
        entry["cpu_percent"] += (info.get("cpu_percent") or 0.0) / CPU_COUNT
        entry["memory_mb"] += (memory.rss / 1048576) if memory else 0.0
        entry["count"] += 1

    rows = list(groups.values())
    for row in rows:
        row["cpu_percent"] = round(row["cpu_percent"], 1)
        row["memory_mb"] = round(row["memory_mb"])
    return {
        "by_cpu": sorted(rows, key=lambda r: r["cpu_percent"], reverse=True)[:5],
        "by_memory": sorted(rows, key=lambda r: r["memory_mb"], reverse=True)[:5],
    }


def sample_live():
    """Per-core CPU, top apps and I/O speeds. Reuses a reading taken under 3 seconds ago."""
    with _sample_lock:
        now = time.monotonic()
        if _sample["data"] is not None and now - _sample["time"] < _SAMPLE_MIN_SECONDS:
            return _sample["data"]

        try:
            # Wait 0.3 seconds so psutil has a real window to measure each core over
            per_core = [round(v, 1) for v in psutil.cpu_percent(interval=0.3, percpu=True)]
        except Exception:
            per_core = []
        try:
            processes = _collect_processes()
        except Exception:
            log.exception("Could not read the process list")
            processes = {"by_cpu": [], "by_memory": []}

        data = {"per_core": per_core, "processes": processes, "io": _compute_io_rates()}
        _sample["time"] = time.monotonic()
        _sample["data"] = data
        return data


def _prime_counters():
    """Take a first reading at startup so the first real reading has something to compare to."""
    try:
        _compute_io_rates()
        _collect_processes()
    except Exception:
        log.exception("Could not prime live counters")


_prime_counters()


# ---------- scoring and alerts ----------
def _num(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def evaluate(cpu_pct, ram_pct, swap, storage, battery, uptime):
    """Return (score, status, findings). A finding is (alert_type, severity, penalty, message)."""
    findings = []

    def add(alert_type, severity, penalty, message):
        findings.append((alert_type, severity, penalty, message))

    if cpu_pct >= 90:
        add("HIGH_CPU", "critical", 20, f"CPU load is very high ({cpu_pct:.0f}%).")
    elif cpu_pct >= 75:
        add("HIGH_CPU", "warning", 10, f"CPU load is high ({cpu_pct:.0f}%).")

    if ram_pct >= 90:
        add("HIGH_RAM", "critical", 20, f"Memory is almost full ({ram_pct:.0f}%).")
    elif ram_pct >= 80:
        add("HIGH_RAM", "warning", 12, f"Memory usage is high ({ram_pct:.0f}%).")

    if swap and swap["usage_percent"] >= 85:
        add("HIGH_SWAP", "warning", 5, f"Page file usage is high ({swap['usage_percent']:.0f}%).")

    worst = max(storage, key=lambda d: _num(d.get("usage_percent")), default=None)
    if worst:
        pct = _num(worst.get("usage_percent"))
        label = worst.get("drive")
        if pct >= 95:
            add("LOW_STORAGE", "critical", 20, f"Drive {label} is almost full ({pct:.0f}%).")
        elif pct >= 85:
            add("LOW_STORAGE", "warning", 10, f"Drive {label} is {pct:.0f}% full.")

    if battery and not battery["plugged_in"]:
        if battery["percent"] <= 10:
            add("LOW_BATTERY", "critical", 15, f"Battery is critically low ({battery['percent']}%).")
        elif battery["percent"] <= 20:
            add("LOW_BATTERY", "warning", 8, f"Battery is low ({battery['percent']}%).")

    if uptime and uptime["days"] >= LONG_UPTIME_DAYS:
        add("LONG_UPTIME", "warning", 5,
            f"The PC has not been restarted for {uptime['days']} days.")

    score = max(0, 100 - sum(f[2] for f in findings))
    status = "Healthy" if score >= 80 else "Warning" if score >= 60 else "Critical"
    return score, status, findings


def collect_snapshot(user_id):
    """Read the PC now and build the full dashboard payload (does not save anything)."""
    device = ensure_device(user_id)
    cpu, ram, storage = get_cpu_info(), get_ram_info(), get_storage_info()
    battery, swap, uptime = get_battery_info(), get_swap_info(), get_uptime()
    live = sample_live()
    io = live["io"] or {}

    score, status, findings = evaluate(
        _num(cpu.get("usage_percent")), _num(ram.get("usage_percent")),
        swap, storage, battery, uptime,
    )
    return {
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "device_id": device["device_id"],
        "cpu": cpu,
        "per_core": live["per_core"],
        "ram": ram,
        "swap": swap,
        "storage": storage,
        "battery": battery,
        "uptime": uptime,
        "network": {
            "down_kbps": io.get("net_down_kbps"),
            "up_kbps": io.get("net_up_kbps"),
            **get_network_totals(),
        },
        "disk_io": {
            "read_kbps": io.get("disk_read_kbps"),
            "write_kbps": io.get("disk_write_kbps"),
        },
        "processes": live["processes"],
        "health": {"score": score, "status": status, "issues": [f[3] for f in findings]},
        "alerts": [{"type": f[0], "severity": f[1], "message": f[3]} for f in findings],
    }


def record_snapshot(snap):
    """Save one metrics row, one health score and any new alerts (throttled)."""
    db = _db()
    device_id = snap["device_id"]
    now = datetime.now()

    last = db.execute(
        "SELECT MAX(timestamp) AS t FROM metrics WHERE device_id = ?", (device_id,)
    ).fetchone()["t"]
    if last and (now - datetime.fromisoformat(last)).total_seconds() < RECORD_EVERY_SECONDS:
        return

    stamp = now.isoformat(timespec="seconds")
    worst = max((_num(d.get("usage_percent")) for d in snap["storage"]), default=None)
    battery = snap["battery"]["percent"] if snap["battery"] else None
    swap = snap["swap"]["usage_percent"] if snap["swap"] else None

    db.execute(
        "INSERT INTO metrics (device_id, timestamp, cpu_usage, ram_usage, storage_usage, "
        "battery_percent, swap_usage, disk_read_kbps, disk_write_kbps, net_down_kbps, net_up_kbps) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (device_id, stamp, _num(snap["cpu"].get("usage_percent")),
         _num(snap["ram"].get("usage_percent")), worst, battery, swap,
         snap["disk_io"]["read_kbps"], snap["disk_io"]["write_kbps"],
         snap["network"]["down_kbps"], snap["network"]["up_kbps"]),
    )
    db.execute(
        "INSERT INTO health_scores (device_id, score, status, calculated_at) VALUES (?, ?, ?, ?)",
        (device_id, snap["health"]["score"], snap["health"]["status"], stamp),
    )

    for alert in snap["alerts"]:
        minutes = COOLDOWN_OVERRIDES.get(alert["type"], ALERT_COOLDOWN_MINUTES)
        cutoff = (now - timedelta(minutes=minutes)).isoformat(timespec="seconds")
        recent = db.execute(
            "SELECT 1 FROM alerts WHERE device_id = ? AND alert_type = ? AND created_at >= ?",
            (device_id, alert["type"], cutoff),
        ).fetchone()
        if not recent:
            db.execute(
                "INSERT INTO alerts (device_id, alert_type, message, severity, created_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (device_id, alert["type"], alert["message"], alert["severity"], stamp),
            )

    # Keep the database small
    old_metrics = (now - timedelta(days=KEEP_METRIC_DAYS)).isoformat(timespec="seconds")
    old_alerts = (now - timedelta(days=KEEP_ALERT_DAYS)).isoformat(timespec="seconds")
    db.execute("DELETE FROM metrics WHERE device_id = ? AND timestamp < ?", (device_id, old_metrics))
    db.execute("DELETE FROM health_scores WHERE device_id = ? AND calculated_at < ?", (device_id, old_metrics))
    db.execute("DELETE FROM alerts WHERE device_id = ? AND created_at < ?", (device_id, old_alerts))
    db.commit()


# ---------- routes ----------
def _limit(default, maximum=100):
    value = request.args.get("limit", default=default, type=int)
    return max(1, min(value, maximum))


@health_bp.get("/api/device-info")
@login_required
def device_info():
    device = ensure_device(g.user["user_id"])
    info = dict(get_device_info())
    info["device_id"] = device["device_id"]
    return jsonify(info)


@health_bp.get("/api/metrics")
@login_required
def metrics():
    snap = collect_snapshot(g.user["user_id"])
    try:
        record_snapshot(snap)
    except sqlite3.Error:
        log.exception("Could not save metrics")  # the dashboard still works
    return jsonify(snap)


@health_bp.get("/api/alerts")
@login_required
def alerts():
    device = ensure_device(g.user["user_id"])
    rows = _db().execute(
        "SELECT alert_id, alert_type, message, severity, created_at FROM alerts "
        "WHERE device_id = ? ORDER BY created_at DESC, alert_id DESC LIMIT ?",
        (device["device_id"], _limit(15)),
    ).fetchall()
    return jsonify({"alerts": [dict(r) for r in rows]})


@health_bp.get("/api/history")
@login_required
def history():
    device = ensure_device(g.user["user_id"])
    rows = _db().execute(
        "SELECT m.timestamp, m.cpu_usage, m.ram_usage, m.storage_usage, m.battery_percent, "
        "m.swap_usage, m.net_down_kbps, m.net_up_kbps, h.score, h.status "
        "FROM metrics m LEFT JOIN health_scores h "
        "ON h.device_id = m.device_id AND h.calculated_at = m.timestamp "
        "WHERE m.device_id = ? ORDER BY m.timestamp DESC LIMIT ?",
        (device["device_id"], _limit(10)),
    ).fetchall()
    return jsonify({"history": [dict(r) for r in rows]})