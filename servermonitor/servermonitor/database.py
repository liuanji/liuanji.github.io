from __future__ import annotations

import json
import logging
import math
import re
import sqlite3
import time
from collections import defaultdict
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Iterable

from .collector import UNKNOWN_USER, CollectionResult, DiskResult, GPUStat, ProcessStat


BUSY_MEMORY_THRESHOLD_MB = 100
# A GPU is "held but idle" while it stays busy (a process or memory held) with
# average compute under this percent, minute after minute.
IDLE_UTILIZATION_PERCENT = 5
# And how much of the last IDLE_SHARE_WINDOW a GPU held throughout (busy in
# at least IDLE_SHARE_HELD of its minutes) spent idle: work in short bursts
# between long waits, which the unbroken held-idle run never sees. The page
# nudges its owner from 75% (MOSTLY_IDLE in config.js).
IDLE_SHARE_WINDOW = 2 * 3600
IDLE_SHARE_HELD = 0.95
# nvidia-smi clock-event bits worth flagging; the others (idle, application
# clocks, the software power cap under load, sync boost) are routine.
CLOCK_EVENT_PROBLEMS = (
    (0x8, "hardware slowdown"),
    (0x20, "thermal slowdown"),
    (0x40, "hardware thermal slowdown"),
    (0x80, "power brake slowdown"),
)
SCHEMA_VERSION = "2"

# Usage is stored only as sums per minute and per hour; raw samples and process
# details are never kept. Minute sums answer every window up to
# MINUTE_WINDOW_SECONDS long and are deleted shortly after; hour sums answer
# longer windows and are kept for the configured rollup retention.
MINUTE_WINDOW_SECONDS = 48 * 3600
MINUTE_RETENTION_SECONDS = MINUTE_WINDOW_SECONDS + 3600
# A disk's use over each period the page offers: (period, step in seconds,
# steps). Disks are checked every half hour, so no step is shorter.
DISK_SERIES = (
    ("1h", 1800, 2),
    ("24h", 1800, 48),
    ("7d", 3 * 3600, 56),
    ("30d", 86400, 30),
    ("90d", 86400, 90),
    ("365d", 7 * 86400, 52),
)

# "All time": from the first hour on record to now, in steps of a day while
# that is up to 120 days, a week up to two years, 30 days up to eight, and a
# quarter (91 days) beyond, so never much more than a hundred steps.
ALL_TIME_STEPS = ((120, 86400), (730, 7 * 86400), (2920, 30 * 86400))
QUARTER_SECONDS = 91 * 86400


def all_time_steps(seconds: int) -> tuple[int, int]:
    """The step and number of steps that cover an all-time span of seconds."""
    days = seconds / 86400
    step = next((step for most, step in ALL_TIME_STEPS if days <= most), QUARTER_SECONDS)
    return step, max(1, math.ceil(seconds / step))


# The lab's pace, for when its GPU time will have paid for the servers, is
# taken over the last PACE_DAYS.
PACE_DAYS = 30

# Baker cards describe the last BAKER_DAYS of each user's GPU time, and chart
# it over each period the page offers: (period, step in seconds, steps).
BAKER_DAYS = 90
# The bakery cat's week of meals, and the last days its mood follows.
CAT_WEEK_SECONDS = 7 * 86400
CAT_RECENT_SECONDS = 3 * 86400
BAKER_SERIES = (
    # Five minutes, since one late collection can credit a single minute twice.
    ("1h", 300, 12),
    ("24h", 3600, 24),
    ("7d", 3 * 3600, 56),
    ("30d", 86400, 30),
    ("90d", 86400, 90),
    ("365d", 7 * 86400, 52),
)


@dataclass(frozen=True)
class Tier:
    seconds: int
    gpu_table: str
    user_table: str
    check_table: str
    system_table: str


MINUTE = Tier(60, "gpu_minute", "user_minute", "check_minute", "system_minute")
HOUR = Tier(3600, "gpu_hour", "user_hour", "check_hour", "system_hour")
TIERS = (MINUTE, HOUR)

# Version 1 kept every sample; initialize() converts it to version 2.
LEGACY_TABLES = (
    "process_samples",
    "gpu_samples",
    "collection_runs",
    "gpu_hourly",
    "user_hourly",
)

SCHEMA = """
PRAGMA journal_mode=WAL;

-- Latest collection attempt per host and its last good snapshot: the only
-- place that holds per-GPU and per-process details.
CREATE TABLE IF NOT EXISTS host_state (
    host TEXT PRIMARY KEY,
    attempted_at INTEGER NOT NULL,
    success INTEGER NOT NULL,
    error TEXT,
    duration_ms INTEGER NOT NULL,
    data_sampled_at INTEGER,
    first_sampled_at INTEGER,
    snapshot TEXT
);

-- Per-GPU sums of every sample taken in the bucket (minute or hour start).
CREATE TABLE IF NOT EXISTS gpu_minute (
    bucket INTEGER NOT NULL,
    host TEXT NOT NULL,
    gpu_index INTEGER NOT NULL,
    sample_count INTEGER NOT NULL,
    busy_sample_count INTEGER NOT NULL,
    utilization_sum REAL NOT NULL,
    memory_percent_sum REAL NOT NULL,
    temperature_sum REAL NOT NULL,
    temperature_count INTEGER NOT NULL,
    power_sum REAL NOT NULL,
    power_count INTEGER NOT NULL,
    PRIMARY KEY (bucket, host, gpu_index)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS gpu_hour (
    bucket INTEGER NOT NULL,
    host TEXT NOT NULL,
    gpu_index INTEGER NOT NULL,
    sample_count INTEGER NOT NULL,
    busy_sample_count INTEGER NOT NULL,
    utilization_sum REAL NOT NULL,
    memory_percent_sum REAL NOT NULL,
    temperature_sum REAL NOT NULL,
    temperature_count INTEGER NOT NULL,
    power_sum REAL NOT NULL,
    power_count INTEGER NOT NULL,
    PRIMARY KEY (bucket, host, gpu_index)
) WITHOUT ROWID;

-- Per-user GPU time that fell inside the bucket.
CREATE TABLE IF NOT EXISTS user_minute (
    bucket INTEGER NOT NULL,
    host TEXT NOT NULL,
    username TEXT NOT NULL,
    active_gpu_seconds REAL NOT NULL,
    memory_mb_seconds REAL NOT NULL,
    weighted_gpu_seconds REAL NOT NULL,
    PRIMARY KEY (bucket, host, username)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS user_hour (
    bucket INTEGER NOT NULL,
    host TEXT NOT NULL,
    username TEXT NOT NULL,
    active_gpu_seconds REAL NOT NULL,
    memory_mb_seconds REAL NOT NULL,
    weighted_gpu_seconds REAL NOT NULL,
    PRIMARY KEY (bucket, host, username)
) WITHOUT ROWID;

-- Time each host was checked, and found unreachable, within the bucket. A
-- check covers the time since that host's previous one, so hours when the
-- monitor itself was not running have no checks rather than downtime.
CREATE TABLE IF NOT EXISTS check_minute (
    bucket INTEGER NOT NULL,
    host TEXT NOT NULL,
    checked_seconds REAL NOT NULL,
    down_seconds REAL NOT NULL,
    PRIMARY KEY (bucket, host)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS check_hour (
    bucket INTEGER NOT NULL,
    host TEXT NOT NULL,
    checked_seconds REAL NOT NULL,
    down_seconds REAL NOT NULL,
    PRIMARY KEY (bucket, host)
) WITHOUT ROWID;

-- Each host's CPU load and RAM in use (percent) summed over the bucket, and what
-- the server drew beyond its GPUs (W) where it has a power reading of its own.
CREATE TABLE IF NOT EXISTS system_minute (
    bucket INTEGER NOT NULL,
    host TEXT NOT NULL,
    cpu_sum REAL NOT NULL,
    cpu_count INTEGER NOT NULL,
    memory_percent_sum REAL NOT NULL,
    memory_count INTEGER NOT NULL,
    rest_sum REAL NOT NULL DEFAULT 0,
    rest_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (bucket, host)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS system_hour (
    bucket INTEGER NOT NULL,
    host TEXT NOT NULL,
    cpu_sum REAL NOT NULL,
    cpu_count INTEGER NOT NULL,
    memory_percent_sum REAL NOT NULL,
    memory_count INTEGER NOT NULL,
    rest_sum REAL NOT NULL DEFAULT 0,
    rest_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (bucket, host)
) WITHOUT ROWID;

-- GPU time ever credited to users, per GPU model: a running total that the
-- cleanup never trims, for the lab's milestones. first_at is its earliest hour.
CREATE TABLE IF NOT EXISTS lifetime_gpu_time (
    model TEXT PRIMARY KEY,
    gpu_seconds REAL NOT NULL,
    first_at INTEGER NOT NULL
) WITHOUT ROWID;

-- The energy its GPUs have drawn, per server: a running total (joules, from
-- their power at each sample over the time since the last) that the cleanup
-- never trims, for the electricity on the lab's milestone card. The rest is what
-- the server drew beyond them, over the time it had a power reading of its own.
CREATE TABLE IF NOT EXISTS lifetime_energy (
    host TEXT PRIMARY KEY,
    joules REAL NOT NULL,
    first_at INTEGER NOT NULL,
    rest_joules REAL NOT NULL DEFAULT 0,
    rest_seconds INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- The same running total per user, for each person's baker card.
CREATE TABLE IF NOT EXISTS lifetime_user_time (
    username TEXT PRIMARY KEY,
    gpu_seconds REAL NOT NULL,
    first_at INTEGER NOT NULL
) WITHOUT ROWID;

-- The latest successful disk check per host; each check replaces the last.
CREATE TABLE IF NOT EXISTS disk_state (
    host TEXT NOT NULL,
    mount TEXT NOT NULL,
    total_bytes INTEGER NOT NULL,
    used_bytes INTEGER NOT NULL,
    available_bytes INTEGER NOT NULL,
    checked_at INTEGER NOT NULL,
    PRIMARY KEY (host, mount)
) WITHOUT ROWID;

-- Every successful disk check, for each disk's use over time; kept as long
-- as the hourly sums.
CREATE TABLE IF NOT EXISTS disk_history (
    host TEXT NOT NULL,
    mount TEXT NOT NULL,
    checked_at INTEGER NOT NULL,
    used_bytes INTEGER NOT NULL,
    available_bytes INTEGER NOT NULL,
    PRIMARY KEY (host, mount, checked_at)
) WITHOUT ROWID;

-- Each host's login accounts from the latest check that could list them, as a
-- JSON array.
CREATE TABLE IF NOT EXISTS account_state (
    host TEXT PRIMARY KEY,
    accounts TEXT NOT NULL,
    checked_at INTEGER NOT NULL
) WITHOUT ROWID;

-- Each host's latest scratch-usage summary (how much each folder uses), as JSON.
CREATE TABLE IF NOT EXISTS usage_state (
    host TEXT PRIMARY KEY,
    usage TEXT NOT NULL
) WITHOUT ROWID;

-- Cleanup reminders that stick: someone who went over a disk's cleanup
-- allowance is asked to get under that allowance (quota_bytes, as it was when
-- they went over, since then) until they do, however the allowance changes
-- as the disk fills or empties; while the allowance is lower still, that
-- applies.
CREATE TABLE IF NOT EXISTS cleanup_flags (
    host TEXT NOT NULL,
    mount TEXT NOT NULL,
    username TEXT NOT NULL,
    quota_bytes INTEGER NOT NULL,
    since INTEGER NOT NULL,
    PRIMARY KEY (host, mount, username)
) WITHOUT ROWID;

-- Each user's total on each disk at every scratch-usage summary (about every
-- 2 hours), kept USAGE_HISTORY_SECONDS, for how fast each is filling a disk.
CREATE TABLE IF NOT EXISTS usage_history (
    host TEXT NOT NULL,
    mount TEXT NOT NULL,
    username TEXT NOT NULL,
    checked_at INTEGER NOT NULL,
    bytes INTEGER NOT NULL,
    PRIMARY KEY (host, mount, username, checked_at)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS app_metadata (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"""

GPU_UPSERT = """
INSERT INTO {table} (
    bucket, host, gpu_index, sample_count, busy_sample_count, utilization_sum,
    memory_percent_sum, temperature_sum, temperature_count, power_sum, power_count
) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (bucket, host, gpu_index) DO UPDATE SET
    sample_count = sample_count + 1,
    busy_sample_count = busy_sample_count + excluded.busy_sample_count,
    utilization_sum = utilization_sum + excluded.utilization_sum,
    memory_percent_sum = memory_percent_sum + excluded.memory_percent_sum,
    temperature_sum = temperature_sum + excluded.temperature_sum,
    temperature_count = temperature_count + excluded.temperature_count,
    power_sum = power_sum + excluded.power_sum,
    power_count = power_count + excluded.power_count
"""

# What each server draws beyond its GPUs, in tables that older databases have
# without it.
REST_COLUMNS = {
    **{tier.system_table: ("rest_sum REAL", "rest_count INTEGER") for tier in TIERS},
    "lifetime_energy": ("rest_joules REAL", "rest_seconds INTEGER"),
}

SYSTEM_UPSERT = """
INSERT INTO {table} (
    bucket, host, cpu_sum, cpu_count, memory_percent_sum, memory_count, rest_sum, rest_count
) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (bucket, host) DO UPDATE SET
    cpu_sum = cpu_sum + excluded.cpu_sum,
    cpu_count = cpu_count + excluded.cpu_count,
    memory_percent_sum = memory_percent_sum + excluded.memory_percent_sum,
    memory_count = memory_count + excluded.memory_count,
    rest_sum = rest_sum + excluded.rest_sum,
    rest_count = rest_count + excluded.rest_count
"""

CHECK_UPSERT = """
INSERT INTO {table} (bucket, host, checked_seconds, down_seconds) VALUES (?, ?, ?, ?)
ON CONFLICT (bucket, host) DO UPDATE SET
    checked_seconds = checked_seconds + excluded.checked_seconds,
    down_seconds = down_seconds + excluded.down_seconds
"""

USER_UPSERT = """
INSERT INTO {table} (
    bucket, host, username, active_gpu_seconds, memory_mb_seconds, weighted_gpu_seconds
) VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT (bucket, host, username) DO UPDATE SET
    active_gpu_seconds = active_gpu_seconds + excluded.active_gpu_seconds,
    memory_mb_seconds = memory_mb_seconds + excluded.memory_mb_seconds,
    weighted_gpu_seconds = weighted_gpu_seconds + excluded.weighted_gpu_seconds
"""


def _tier(span_seconds: int) -> Tier:
    return MINUTE if span_seconds <= MINUTE_WINDOW_SECONDS else HOUR


def _window(
    tier: Tier,
    start: int,
    end: int,
    host: str | None = None,
    gpu_index: int | None = None,
) -> tuple[str, str, list[Any]]:
    """WHERE clause for the buckets overlapping [start, end], and a weight that
    counts only the part of the first bucket that lies inside the window."""
    clauses = ["bucket > ?", "bucket <= ?"]
    params: list[Any] = [start - tier.seconds, end]
    if host:
        clauses.append("host = ?")
        params.append(host)
    if gpu_index is not None:
        clauses.append("gpu_index = ?")
        params.append(gpu_index)
    weight = f"MIN(1.0, (bucket + {tier.seconds} - {int(start)}) * 1.0 / {tier.seconds})"
    return " AND ".join(clauses), weight, params


NO_REST: dict[str, Any] = {"rest_w": None, "estimated": {}}
# What a server draws beyond its GPUs now is averaged over this long: its reading
# can be a minute behind theirs, which change much faster than the rest.
REST_NOW_SECONDS = 600


def _rest_power(result: CollectionResult) -> float | None:
    """What the server draws beyond its GPUs (W): its own reading less theirs.
    None without either."""
    gpus = [gpu.power_w for gpu in result.gpus if gpu.power_w is not None]
    if not gpus or result.system is None or result.system.power_w is None:
        return None
    return result.system.power_w - sum(gpus)


def _rest_of_servers(
    connection: sqlite3.Connection,
    tier: Tier,
    start: int,
    end: int,
    host: str | None = None,
    step: int | None = None,
) -> dict[int, dict[str, Any]]:
    """What the servers drew beyond their GPUs, by point of step seconds (all of
    it as point 0 without one). rest_w is what was read, each server's averaged
    over all its time and then added up; None if nothing was. estimated is the
    share of each server's time without a reading, for the page to add its
    estimate; servers read throughout are left out of it."""
    where, weight, params = _window(tier, start, end, host)
    rows = connection.execute(
        f"""
        SELECT {f"(bucket / {step}) * {step}" if step else 0} AS point,
               host,
               SUM({weight} * system.rest_sum / NULLIF(system.rest_count, 0)) / SUM({weight}) AS rest,
               SUM({weight} * (COALESCE(system.rest_count, 0) = 0)) / SUM({weight}) AS estimated
        FROM (SELECT DISTINCT bucket, host FROM {tier.gpu_table} WHERE {where} AND power_count > 0)
        LEFT JOIN {tier.system_table} AS system USING (bucket, host)
        GROUP BY point, host ORDER BY point, host
        """,
        params,
    )
    points: dict[int, dict[str, Any]] = {}
    for row in rows:
        point = points.setdefault(row["point"], {**NO_REST, "estimated": {}})
        if row["rest"] is not None:
            point["rest_w"] = round((point["rest_w"] or 0) + row["rest"], 1)
        if round(row["estimated"], 3):
            point["estimated"][row["host"]] = round(row["estimated"], 3)
    return points


def _segments(start: int, end: int, size: int) -> Iterable[tuple[int, float]]:
    cursor = start
    while cursor < end:
        bucket = cursor - (cursor % size)
        segment_end = min(end, bucket + size)
        yield bucket, float(segment_end - cursor)
        cursor = segment_end


def gpu_problems(gpu: dict[str, Any]) -> list[str]:
    """Health problems worth showing for a GPU from its snapshot, if any."""
    problems = [label for bit, label in CLOCK_EVENT_PROBLEMS if (gpu.get("clock_events") or 0) & bit]
    if gpu.get("ecc_uncorrected"):
        problems.append(f"{gpu['ecc_uncorrected']} uncorrected memory errors")
    if gpu.get("rows_remap_failed"):
        problems.append("memory row remapping failed")
    elif gpu.get("rows_remap_pending"):
        problems.append("memory row remapping pending (needs a reset)")
    return problems


LOGGER = logging.getLogger(__name__)

# Cleanup reminders, in step with CLEANUP in the page's config.js: below
# CLEANUP_FROM full nobody is asked; from there anyone holding more than an
# allowance of the disk is, the allowance shrinking steadily from
# CLEANUP_SHARE of the disk at CLEANUP_FROM to CLEANUP_FLOOR when full.
CLEANUP_FROM = 0.6
CLEANUP_SHARE = 0.25
CLEANUP_FLOOR = 0.1

# Growth reminders, beside the cleanup ones: on a disk at least GROWTH_FROM
# full, anyone who added more than GROWTH_SHARE of its free space in the last
# GROWTH_WINDOW (and at least GROWTH_MIN_BYTES) is asked to check what is
# writing so much. Measured against the scratch-usage summary closest to
# GROWTH_WINDOW before the latest, no older than GROWTH_WINDOW + GROWTH_SLACK;
# none without one. Not sticky: it clears once their day's growth is under.
GROWTH_FROM = 0.6
GROWTH_SHARE = 0.25
GROWTH_MIN_BYTES = 50 * 1024**3
GROWTH_WINDOW = 24 * 3600
GROWTH_SLACK = 6 * 3600
USAGE_HISTORY_SECONDS = 8 * 86400


def cleanup_allowance(used_bytes: int, available_bytes: int) -> float | None:
    """How much one person may hold on a disk this full before being asked to
    clean up, in bytes, or None while it has room to spare."""
    usable = used_bytes + available_bytes
    if not usable or used_bytes / usable < CLEANUP_FROM:
        return None
    progress = min(1.0, (used_bytes / usable - CLEANUP_FROM) / (1 - CLEANUP_FROM))
    return (CLEANUP_SHARE - (CLEANUP_SHARE - CLEANUP_FLOOR) * progress) * usable


# Exceptions to the cleanup allowance, granted by hand in a text file on the
# machine running this: one a line, "<server> <username> <quota>" (say
# "brezel zoeshao 8T"), or "<server>:<mount> <username> <quota>" for one disk
# only, which wins over the server's; "#" starts a comment. A quota is bytes,
# with an optional unit K, M, G or T (binary, as the page shows sizes: 8T is
# 8 × 1024⁴ bytes; "8 TB" and "8TiB" work too). Someone with an exception is
# asked to clean up only once over their granted quota, whatever the
# allowance.
_UNITS = {"": 1, "K": 1024, "M": 1024**2, "G": 1024**3, "T": 1024**4, "P": 1024**5}
_warned: set[str] = set()


def parse_quota(text: str) -> int | None:
    """A size like "8T", "500 G", "1.5TB" or "2TiB" in bytes, or None."""
    match = re.fullmatch(r"(\d+(?:\.\d+)?)\s*([KMGTP]?)(?:I?B)?", text.strip().upper())
    return int(float(match.group(1)) * _UNITS[match.group(2)]) if match else None


def load_cleanup_exceptions(path: Path) -> list[dict[str, Any]]:
    """The granted exceptions in the file at path (none if it is missing), each
    {host, mount (None for every disk on the host), user, quota_bytes}. Lines
    it cannot read are logged, once each, and skipped."""
    try:
        text = path.read_text()
    except FileNotFoundError:
        return []
    except OSError as exc:
        LOGGER.warning("cannot read cleanup exceptions %s: %s", path, exc)
        return []
    grants = []
    for line in text.splitlines():
        entry = line.split("#", 1)[0].strip()
        if not entry:
            continue
        parts = entry.split()
        quota = parse_quota("".join(parts[2:])) if len(parts) >= 3 else None
        if quota is None:
            if entry not in _warned:
                _warned.add(entry)
                LOGGER.warning("skipping cleanup exception %r: expected '<server> <username> <quota>'", entry)
            continue
        host, _, mount = parts[0].partition(":")
        grants.append({"host": host, "mount": mount or None, "user": parts[1], "quota_bytes": quota})
    return grants


def granted_quota(grants: Iterable[dict[str, Any]], host: str, mount: str, user: str) -> int | None:
    """The quota granted to user on a host's disk, if any: the disk's own
    exception, else the host's."""
    found = None
    for grant in grants:
        if grant["host"] == host and grant["user"] == user:
            if grant["mount"] == mount:
                return grant["quota_bytes"]
            if grant["mount"] is None:
                found = grant["quota_bytes"]
    return found


def disk_users(folders: list[dict[str, Any]], accounts: set[str]) -> list[dict[str, Any]]:
    """A disk's usage per user, largest first: folders summed by owner, counting
    only owners who are login accounts, so lost+found and other system folders
    (owned by root) are left out."""
    totals: dict[str, int] = {}
    for folder in folders:
        if folder["owner"] in accounts:
            totals[folder["owner"]] = totals.get(folder["owner"], 0) + folder["bytes"]
    return [
        {"user": user, "bytes": size}
        for user, size in sorted(totals.items(), key=lambda item: (-item[1], item[0]))
    ]


def _hours(seconds: float) -> float:
    """Seconds as hours to three decimals, where a sliver above zero stays
    0.001 rather than rounding to nothing, so the page can say "< 0.1"."""
    hours = round(seconds / 3600, 3)
    return 0.001 if seconds > 0 and hours == 0 else hours


def _is_busy(gpu: GPUStat, process_uuids: set[str]) -> bool:
    return gpu.uuid in process_uuids or gpu.memory_used_mb >= BUSY_MEMORY_THRESHOLD_MB


class Database:
    def __init__(self, path: Path | str, interval_seconds: int = 60) -> None:
        self.path = Path(path)
        self.interval_seconds = interval_seconds

    def connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA busy_timeout=5000")
        # Truncate the write-ahead log back to 1 MB after each checkpoint.
        connection.execute("PRAGMA journal_size_limit=1048576")
        return connection

    def initialize(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as connection:
            connection.executescript(SCHEMA)
            tables = {
                row["name"]
                for row in connection.execute(
                    "SELECT name FROM sqlite_master WHERE type = 'table'"
                )
            }
            self._add_rest_columns(connection)
            legacy = tables.intersection(LEGACY_TABLES)
            if legacy:
                self._migrate_legacy(connection, legacy)
            self._seed_lifetime(connection)
            self._seed_energy(connection)
            self._repair_cut_names(connection)
        if legacy:
            # Give the space of the dropped sample tables back to the disk.
            connection = self.connect()
            try:
                connection.execute("VACUUM")
            finally:
                connection.close()

    @staticmethod
    def _add_rest_columns(connection: sqlite3.Connection) -> None:
        """What the servers draw beyond their GPUs, for a database from before
        they had readings of their own: none so far."""
        for table, columns in REST_COLUMNS.items():
            present = {row["name"] for row in connection.execute(f"PRAGMA table_info({table})")}
            for column in columns:
                if column.split()[0] not in present:
                    connection.execute(f"ALTER TABLE {table} ADD COLUMN {column} NOT NULL DEFAULT 0")

    def save(self, result: CollectionResult) -> None:
        self.save_many((result,))

    def save_many(self, results: Iterable[CollectionResult]) -> None:
        """Save results in order, in one transaction."""
        with self.connect() as connection:
            for result in results:
                self._save(connection, result)

    def _save(self, connection: sqlite3.Connection, result: CollectionResult) -> None:
        state = connection.execute(
            "SELECT attempted_at, data_sampled_at FROM host_state WHERE host = ?",
            (result.host,),
        ).fetchone()
        previous = state["data_sampled_at"] if state else None
        self._store_state(connection, result)
        self._add_check(connection, result, state["attempted_at"] if state else None)
        if not result.success:
            return
        self._add_gpu_sums(connection, result)
        self._add_system_sums(connection, result)
        if previous is not None:
            duration = min(
                max(result.sampled_at - int(previous), 0),
                self.interval_seconds * 2,
            )
            self._add_user_sums(connection, result, duration)
            self._add_lifetime(connection, result, duration)
            self._add_energy(connection, result, duration)

    @staticmethod
    def _add_lifetime(connection: sqlite3.Connection, result: CollectionResult, duration_seconds: int) -> None:
        """Add the same GPU time the users were just credited (each user on each
        GPU) to the lifetime totals of that GPU's model and of each user."""
        if duration_seconds <= 0:
            return
        gpus = {gpu.uuid: gpu for gpu in result.gpus}
        users: dict[str, set[str]] = defaultdict(set)
        for process in result.processes:
            if process.username != UNKNOWN_USER and process.gpu_uuid in gpus:
                users[process.gpu_uuid].add(process.username)
        seconds: dict[str, float] = defaultdict(float)
        per_user: dict[str, float] = defaultdict(float)
        for uuid, names in users.items():
            seconds[gpus[uuid].name] += len(names) * duration_seconds
            for name in names:
                per_user[name] += duration_seconds
        start = result.sampled_at - duration_seconds
        connection.executemany(
            """
            INSERT INTO lifetime_gpu_time (model, gpu_seconds, first_at) VALUES (?, ?, ?)
            ON CONFLICT (model) DO UPDATE SET gpu_seconds = gpu_seconds + excluded.gpu_seconds
            """,
            [(model, amount, start) for model, amount in seconds.items()],
        )
        connection.executemany(
            """
            INSERT INTO lifetime_user_time (username, gpu_seconds, first_at) VALUES (?, ?, ?)
            ON CONFLICT (username) DO UPDATE SET gpu_seconds = gpu_seconds + excluded.gpu_seconds
            """,
            [(name, amount, start) for name, amount in per_user.items()],
        )

    @staticmethod
    def _repair_cut_names(connection: sqlite3.Connection) -> None:
        """Fold user rows recorded under a name ps had cut short ("liankew+",
        the first seven letters and a "+") into the one longer name they could
        stand for. A cut name that matches no name, or several, is left as it is."""
        tables = ("user_minute", "user_hour", "lifetime_user_time")
        names = {
            row[0] for table in tables for row in connection.execute(f"SELECT DISTINCT username FROM {table}")
        }
        for cut in [name for name in names if len(name) == 8 and name.endswith("+")]:
            matches = [name for name in names if len(name) > 8 and name.startswith(cut[:7]) and not name.endswith("+")]
            if len(matches) != 1:
                continue
            [full] = matches
            for table in ("user_minute", "user_hour"):
                connection.execute(
                    f"""
                    INSERT INTO {table} (bucket, host, username, active_gpu_seconds, memory_mb_seconds,
                                         weighted_gpu_seconds)
                    SELECT bucket, host, ?, active_gpu_seconds, memory_mb_seconds, weighted_gpu_seconds
                    FROM {table} WHERE username = ?
                    ON CONFLICT (bucket, host, username) DO UPDATE SET
                        active_gpu_seconds = active_gpu_seconds + excluded.active_gpu_seconds,
                        memory_mb_seconds = memory_mb_seconds + excluded.memory_mb_seconds,
                        weighted_gpu_seconds = weighted_gpu_seconds + excluded.weighted_gpu_seconds
                    """,
                    (full, cut),
                )
                connection.execute(f"DELETE FROM {table} WHERE username = ?", (cut,))
            connection.execute(
                """
                INSERT INTO lifetime_user_time (username, gpu_seconds, first_at)
                SELECT ?, gpu_seconds, first_at FROM lifetime_user_time WHERE username = ?
                ON CONFLICT (username) DO UPDATE SET
                    gpu_seconds = gpu_seconds + excluded.gpu_seconds,
                    first_at = MIN(first_at, excluded.first_at)
                """,
                (full, cut),
            )
            connection.execute("DELETE FROM lifetime_user_time WHERE username = ?", (cut,))

    @staticmethod
    def _add_energy(connection: sqlite3.Connection, result: CollectionResult, duration_seconds: int) -> None:
        """Add the energy the host's GPUs drew since the last sample, at the power
        they read now, to its lifetime total, and the rest of the server's."""
        power = sum(gpu.power_w for gpu in result.gpus if gpu.power_w is not None)
        if duration_seconds <= 0 or power <= 0:
            return
        rest = _rest_power(result)
        connection.execute(
            """
            INSERT INTO lifetime_energy (host, joules, first_at, rest_joules, rest_seconds) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (host) DO UPDATE SET
                joules = joules + excluded.joules,
                rest_joules = rest_joules + excluded.rest_joules,
                rest_seconds = rest_seconds + excluded.rest_seconds
            """,
            (
                result.host,
                power * duration_seconds,
                result.sampled_at - duration_seconds,
                (rest or 0.0) * duration_seconds,
                0 if rest is None else duration_seconds,
            ),
        )

    def _seed_energy(self, connection: sqlite3.Connection) -> None:
        """Start the energy totals, once, from the hourly GPU sums already kept:
        each power reading standing for one sampling interval."""
        if connection.execute("SELECT 1 FROM lifetime_energy LIMIT 1").fetchone():
            return
        connection.execute(
            """
            INSERT INTO lifetime_energy (host, joules, first_at)
            SELECT host, SUM(power_sum) * ?, MIN(bucket) FROM gpu_hour
            GROUP BY host HAVING SUM(power_sum) > 0
            """,
            (self.interval_seconds,),
        )

    def _seed_lifetime(self, connection: sqlite3.Connection) -> None:
        """Start the lifetime totals, once each, from the hourly user sums
        already kept: each server's hours counted under its GPUs' model, and
        each user's hours under their name."""
        if not connection.execute("SELECT 1 FROM lifetime_user_time LIMIT 1").fetchone():
            connection.execute(
                """
                INSERT INTO lifetime_user_time (username, gpu_seconds, first_at)
                SELECT username, SUM(active_gpu_seconds), MIN(bucket) FROM user_hour
                WHERE username != ? GROUP BY username HAVING SUM(active_gpu_seconds) > 0
                """,
                (UNKNOWN_USER,),
            )
        if connection.execute("SELECT 1 FROM lifetime_gpu_time LIMIT 1").fetchone():
            return
        models: dict[str, str] = {}
        for row in connection.execute("SELECT host, snapshot FROM host_state"):
            gpus = json.loads(row["snapshot"]).get("gpus", []) if row["snapshot"] else []
            if gpus:
                models[row["host"]] = gpus[0]["name"]
        totals: dict[str, list[float]] = {}
        for row in connection.execute(
            """
            SELECT host, SUM(active_gpu_seconds) AS seconds, MIN(bucket) AS first_at
            FROM user_hour WHERE username != ? GROUP BY host
            """,
            (UNKNOWN_USER,),
        ):
            model = models.get(row["host"], "Unknown GPU")
            total = totals.setdefault(model, [0.0, row["first_at"]])
            total[0] += row["seconds"] or 0
            total[1] = min(total[1], row["first_at"])
        connection.executemany(
            "INSERT INTO lifetime_gpu_time (model, gpu_seconds, first_at) VALUES (?, ?, ?)",
            [(model, seconds, first_at) for model, (seconds, first_at) in totals.items()],
        )

    def lifetime(self, now: int | None = None) -> dict[str, Any]:
        """All GPU time ever credited, in GPU-hours in total and per model; the
        lab's recent pace: GPU-hours a day over the last PACE_DAYS, or over the
        days since the first record if fewer; and the energy its GPUs have drawn,
        with since when each server has been counted, and what was read of the rest."""
        now = int(time.time()) if now is None else now
        with self.connect() as connection:
            rows = connection.execute(
                "SELECT model, gpu_seconds, first_at FROM lifetime_gpu_time ORDER BY gpu_seconds DESC"
            ).fetchall()
            recent = connection.execute(
                "SELECT SUM(active_gpu_seconds) FROM user_hour WHERE bucket >= ? AND username != ?",
                (now - PACE_DAYS * 86400, UNKNOWN_USER),
            ).fetchone()[0]
            energy = connection.execute(
                "SELECT SUM(joules), MIN(first_at), SUM(rest_joules) FROM lifetime_energy"
            ).fetchone()
            energy_hosts = connection.execute(
                "SELECT host, first_at, rest_seconds FROM lifetime_energy ORDER BY host"
            ).fetchall()
        since =min((int(row["first_at"]) for row in rows), default=None)
        days = min(PACE_DAYS, (now - since) / 86400) if since is not None else 0
        return {
            "since": since,
            "gpu_hours": round(sum(row["gpu_seconds"] for row in rows) / 3600, 1),
            "models": [{"model": row["model"], "gpu_hours": round(row["gpu_seconds"] / 3600, 1)} for row in rows],
            "gpu_hours_per_day": round((recent or 0) / 3600 / days, 1) if days >= 1 else None,
            # The energy the GPUs have drawn (kWh), and since when: in all, and
            # for each server, from which the page adds what the rest of it draws.
            "energy_kwh": round(energy[0] / 3.6e6, 1) if energy[0] else None,
            "energy_since": energy[1],
            "energy_since_by_host": {row["host"]: row["first_at"] for row in energy_hosts},
            # What the rest drew (kWh) over each server's hours with a reading of
            # its own; the page estimates its other hours.
            "rest_kwh": round((energy[2] or 0) / 3.6e6, 1),
            "rest_hours_by_host": {row["host"]: round(row["rest_seconds"] / 3600, 1) for row in energy_hosts},
        }

    @staticmethod
    def _add_system_sums(connection: sqlite3.Connection, result: CollectionResult) -> None:
        """The host's CPU load, share of RAM in use and draw beyond its GPUs, into
        every tier's bucket."""
        system = result.system
        if system is None:
            return
        cpu = system.cpu_percent
        memory = (
            system.memory_used_mb / system.memory_total_mb * 100
            if system.memory_used_mb is not None and system.memory_total_mb
            else None
        )
        rest = _rest_power(result)
        if cpu is None and memory is None and rest is None:
            return
        for tier in TIERS:
            connection.execute(
                SYSTEM_UPSERT.format(table=tier.system_table),
                (
                    result.sampled_at - result.sampled_at % tier.seconds,
                    result.host,
                    cpu or 0.0,
                    int(cpu is not None),
                    memory or 0.0,
                    int(memory is not None),
                    rest or 0.0,
                    int(rest is not None),
                ),
            )

    @staticmethod
    def _store_state(connection: sqlite3.Connection, result: CollectionResult) -> None:
        if not result.success:
            connection.execute(
                """
                INSERT INTO host_state (host, attempted_at, success, error, duration_ms)
                VALUES (?, ?, 0, ?, ?)
                ON CONFLICT (host) DO UPDATE SET
                    attempted_at = excluded.attempted_at,
                    success = 0,
                    error = excluded.error,
                    duration_ms = excluded.duration_ms
                """,
                (result.host, result.sampled_at, result.error, result.duration_ms),
            )
            return
        snapshot = json.dumps(
            {
                "gpus": [asdict(gpu) for gpu in result.gpus],
                "processes": [asdict(process) for process in result.processes],
                "system": asdict(result.system) if result.system else None,
            },
            separators=(",", ":"),
        )
        connection.execute(
            """
            INSERT INTO host_state (
                host, attempted_at, success, error, duration_ms,
                data_sampled_at, first_sampled_at, snapshot
            ) VALUES (?, ?, 1, NULL, ?, ?, ?, ?)
            ON CONFLICT (host) DO UPDATE SET
                attempted_at = excluded.attempted_at,
                success = 1,
                error = NULL,
                duration_ms = excluded.duration_ms,
                data_sampled_at = excluded.data_sampled_at,
                first_sampled_at = COALESCE(host_state.first_sampled_at, excluded.first_sampled_at),
                snapshot = excluded.snapshot
            """,
            (
                result.host,
                result.sampled_at,
                result.duration_ms,
                result.sampled_at,
                result.sampled_at,
                snapshot,
            ),
        )

    def _add_check(
        self,
        connection: sqlite3.Connection,
        result: CollectionResult,
        previous_attempt: int | None,
    ) -> None:
        """Credit the time since the host's previous check as checked, and as down
        if this check failed. Gaps longer than two intervals count only in part."""
        duration = (
            self.interval_seconds
            if previous_attempt is None
            else min(max(result.sampled_at - int(previous_attempt), 0), self.interval_seconds * 2)
        )
        down = 0.0 if result.success else 1.0
        start = result.sampled_at - duration
        for tier in TIERS:
            connection.executemany(
                CHECK_UPSERT.format(table=tier.check_table),
                [
                    (bucket, result.host, seconds, seconds * down)
                    for bucket, seconds in _segments(start, result.sampled_at, tier.seconds)
                ],
            )

    def save_disks(self, result: DiskResult, exceptions: Iterable[dict[str, Any]] = ()) -> None:
        """A failed check keeps the host's previous numbers, and a check that
        could not list accounts keeps the previous accounts."""
        if result.accounts is not None:
            with self.connect() as connection:
                connection.execute(
                    """
                    INSERT INTO account_state (host, accounts, checked_at) VALUES (?, ?, ?)
                    ON CONFLICT (host) DO UPDATE SET
                        accounts = excluded.accounts, checked_at = excluded.checked_at
                    """,
                    (result.host, json.dumps(list(result.accounts)), result.checked_at),
                )
        if result.usage is not None:
            with self.connect() as connection:
                connection.execute(
                    """
                    INSERT INTO usage_state (host, usage) VALUES (?, ?)
                    ON CONFLICT (host) DO UPDATE SET usage = excluded.usage
                    """,
                    (result.host, json.dumps(result.usage)),
                )
                self._add_usage_history(connection, result.host, result.usage)
        if not result.success:
            return
        with self.connect() as connection:
            connection.execute("DELETE FROM disk_state WHERE host = ?", (result.host,))
            connection.executemany(
                """
                INSERT INTO disk_state (
                    host, mount, total_bytes, used_bytes, available_bytes, checked_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        result.host,
                        disk.mount,
                        disk.total_bytes,
                        disk.used_bytes,
                        disk.available_bytes,
                        result.checked_at,
                    )
                    for disk in result.disks
                ],
            )
            connection.executemany(
                """
                INSERT OR IGNORE INTO disk_history (host, mount, checked_at, used_bytes, available_bytes)
                VALUES (?, ?, ?, ?, ?)
                """,
                [
                    (result.host, disk.mount, result.checked_at, disk.used_bytes, disk.available_bytes)
                    for disk in result.disks
                ],
            )
            self._update_cleanup_flags(connection, result.host, result.checked_at, list(exceptions))

    def _add_usage_history(self, connection: sqlite3.Connection, host: str, usage: dict[str, Any]) -> None:
        """Each user's total on each disk in a scratch-usage summary (once per
        summary, however often it is read), and anything older than
        USAGE_HISTORY_SECONDS dropped."""
        checked_at = usage.get("checked_at")
        if not isinstance(checked_at, int):
            return
        row = connection.execute("SELECT accounts FROM account_state WHERE host = ?", (host,)).fetchone()
        accounts = set(json.loads(row["accounts"])) if row else set()
        connection.executemany(
            """
            INSERT OR IGNORE INTO usage_history (host, mount, username, checked_at, bytes)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (host, mount, item["user"], checked_at, item["bytes"])
                for mount, folders in usage.get("mounts", {}).items()
                for item in disk_users(folders, accounts)
            ],
        )
        connection.execute(
            "DELETE FROM usage_history WHERE host = ? AND checked_at < ?",
            (host, checked_at - USAGE_HISTORY_SECONDS),
        )

    def growth_reminders(
        self, hosts: Iterable[str], grants: Iterable[dict[str, Any]] = ()
    ) -> dict[str, dict[str, list[dict[str, Any]]]]:
        """Who each host's disks ask to check what is filling them, by host and
        mount, fastest first: each with how much they added (bytes) since when
        (since, the summary it is measured from). See GROWTH_FROM. Someone with
        an exception granted is left be while under their granted quota."""
        grants = list(grants)
        found: dict[str, dict[str, list[dict[str, Any]]]] = {host: {} for host in hosts}
        with self.connect() as connection:
            for disk in connection.execute("SELECT host, mount, used_bytes, available_bytes FROM disk_state"):
                host, mount = disk["host"], disk["mount"]
                usable = disk["used_bytes"] + disk["available_bytes"]
                if host not in found or not usable or disk["used_bytes"] / usable < GROWTH_FROM:
                    continue
                latest = connection.execute(
                    "SELECT MAX(checked_at) FROM usage_history WHERE host = ? AND mount = ?", (host, mount)
                ).fetchone()[0]
                if latest is None:
                    continue
                base = connection.execute(
                    """
                    SELECT MAX(checked_at) FROM usage_history
                    WHERE host = ? AND mount = ? AND checked_at <= ? AND checked_at >= ?
                    """,
                    (host, mount, latest - GROWTH_WINDOW, latest - GROWTH_WINDOW - GROWTH_SLACK),
                ).fetchone()[0]
                if base is None:
                    continue
                held = {
                    row["username"]: (row["now"], row["before"])
                    for row in connection.execute(
                        """
                        SELECT username,
                               SUM(CASE WHEN checked_at = ? THEN bytes ELSE 0 END) AS now,
                               SUM(CASE WHEN checked_at = ? THEN bytes ELSE 0 END) AS before
                        FROM usage_history
                        WHERE host = ? AND mount = ? AND checked_at IN (?, ?)
                        GROUP BY username
                        """,
                        (latest, base, host, mount, latest, base),
                    )
                }
                limit = max(GROWTH_MIN_BYTES, GROWTH_SHARE * disk["available_bytes"])
                asked = []
                for user, (now, before) in held.items():
                    quota = granted_quota(grants, host, mount, user)
                    if now - before > limit and (quota is None or now > quota):
                        asked.append({"user": user, "bytes": now - before, "since": base})
                if asked:
                    found[host][mount] = sorted(asked, key=lambda item: (-item["bytes"], item["user"]))
        return found

    def _update_cleanup_flags(
        self, connection: sqlite3.Connection, host: str, now: int, exceptions: list[dict[str, Any]]
    ) -> None:
        """After a disk check: anyone over a disk's cleanup allowance who was
        not already asked is now, to get under that allowance; anyone asked
        who is now under what they were asked for (or the allowance, if lower
        now) is let off. Someone with an exception granted is asked to get
        under their granted quota while over it, and let off once under it.
        Disks without a usage summary are left as they were."""
        row = connection.execute("SELECT usage FROM usage_state WHERE host = ?", (host,)).fetchone()
        if row is None:
            return
        mounts = json.loads(row["usage"]).get("mounts", {})
        row = connection.execute("SELECT accounts FROM account_state WHERE host = ?", (host,)).fetchone()
        accounts = set(json.loads(row["accounts"])) if row else set()
        disks = connection.execute(
            "SELECT mount, used_bytes, available_bytes FROM disk_state WHERE host = ?", (host,)
        ).fetchall()
        # Flags on disks the host no longer has go with them.
        mounts_now = {disk["mount"] for disk in disks}
        for (mount,) in connection.execute("SELECT DISTINCT mount FROM cleanup_flags WHERE host = ?", (host,)).fetchall():
            if mount not in mounts_now:
                connection.execute("DELETE FROM cleanup_flags WHERE host = ? AND mount = ?", (host, mount))
        flags = {
            (row["mount"], row["username"]): row["quota_bytes"]
            for row in connection.execute("SELECT mount, username, quota_bytes FROM cleanup_flags WHERE host = ?", (host,))
        }
        for disk in disks:
            folders = mounts.get(disk["mount"])
            if folders is None:
                continue
            held = {item["user"]: item["bytes"] for item in disk_users(folders, accounts)}
            allowance = cleanup_allowance(disk["used_bytes"], disk["available_bytes"])
            # Those with an exception: asked while over their granted quota.
            granted = {
                user: quota
                for user in {*held, *(name for mount, name in flags if mount == disk["mount"])}
                if (quota := granted_quota(exceptions, host, disk["mount"], user)) is not None
            }
            for user, quota in granted.items():
                if held.get(user, 0) > quota:
                    connection.execute(
                        """
                        INSERT INTO cleanup_flags (host, mount, username, quota_bytes, since) VALUES (?, ?, ?, ?, ?)
                        ON CONFLICT (host, mount, username) DO UPDATE SET quota_bytes = excluded.quota_bytes
                        """,
                        (host, disk["mount"], user, quota, now),
                    )
                else:
                    connection.execute(
                        "DELETE FROM cleanup_flags WHERE host = ? AND mount = ? AND username = ?",
                        (host, disk["mount"], user),
                    )
            for (mount, user), quota in flags.items():
                if user in granted:
                    continue
                if mount == disk["mount"] and held.get(user, 0) <= (quota if allowance is None else min(quota, allowance)):
                    connection.execute(
                        "DELETE FROM cleanup_flags WHERE host = ? AND mount = ? AND username = ?", (host, mount, user)
                    )
            if allowance is None:
                continue
            for user, size in held.items():
                if size > allowance and (disk["mount"], user) not in flags and user not in granted:
                    connection.execute(
                        "INSERT INTO cleanup_flags (host, mount, username, quota_bytes, since) VALUES (?, ?, ?, ?, ?)",
                        (host, disk["mount"], user, round(allowance), now),
                    )

    def cleanup_flags(self, hosts: Iterable[str]) -> dict[str, dict[str, list[dict[str, Any]]]]:
        """Who each host's disks have asked to clean up, by host and mount: each
        with the quota they were asked to get under and since when."""
        flags: dict[str, dict[str, list[dict[str, Any]]]] = {host: {} for host in hosts}
        with self.connect() as connection:
            for row in connection.execute("SELECT * FROM cleanup_flags ORDER BY host, mount, username"):
                if row["host"] in flags:
                    flags[row["host"]].setdefault(row["mount"], []).append(
                        {"user": row["username"], "quota_bytes": row["quota_bytes"], "since": row["since"]}
                    )
        return flags

    def all_time_seconds(self, now: int) -> int:
        """How long "All time" is: since the first hour on record (a day at least)."""
        with self.connect() as connection:
            first = connection.execute("SELECT MIN(bucket) FROM gpu_hour").fetchone()[0]
        return max(86400, now - int(first)) if first is not None else 86400

    def all_time_series(self, now: int) -> tuple[str, int, int]:
        """All time as a series: (period, step in seconds, steps)."""
        return ("all", *all_time_steps(self.all_time_seconds(now)))

    def disk_history(self, now: int, utc_offset: int) -> dict[str, dict[str, dict[str, dict[str, Any]]]]:
        """Each disk's share in use over every period of DISK_SERIES: per host and
        mount, the average share in each step, oldest first from start, None for
        a step without a check. Steps fall on the servers' local time, the last
        one under way at now."""
        spans: dict[str, tuple[int, int, int]] = {}
        for name, step, count in (*DISK_SERIES, self.all_time_series(now)):
            unit = min(step, 86400)
            end = ((now + utc_offset) // unit + 1) * unit - utc_offset
            spans[name] = (end - count * step, step, count)
        earliest = min(start for start, _, _ in spans.values())
        with self.connect() as connection:
            rows = connection.execute(
                """
                SELECT host, mount, checked_at, used_bytes, available_bytes FROM disk_history
                WHERE checked_at >= ?
                """,
                (earliest,),
            ).fetchall()
        sums: dict[tuple[str, str, str], list[list[float]]] = {}
        for row in rows:
            usable = row["used_bytes"] + row["available_bytes"]
            if not usable:
                continue
            share = row["used_bytes"] / usable
            for name, (start, step, count) in spans.items():
                index = (int(row["checked_at"]) - start) // step
                if 0 <= index < count:
                    steps = sums.setdefault((row["host"], row["mount"], name), [[0.0, 0] for _ in range(count)])
                    steps[index][0] += share
                    steps[index][1] += 1
        history: dict[str, dict[str, dict[str, dict[str, Any]]]] = {}
        for (host, mount, name), steps in sums.items():
            start, step, _ = spans[name]
            history.setdefault(host, {}).setdefault(mount, {})[name] = {
                "start": start,
                "step": step,
                "values": [round(total / count, 4) if count else None for total, count in steps],
            }
        return history

    def accounts(self, hosts: Iterable[str]) -> dict[str, list[str]]:
        """Each host's latest login accounts; empty for a host never listed."""
        with self.connect() as connection:
            stored = {
                row["host"]: json.loads(row["accounts"])
                for row in connection.execute("SELECT host, accounts FROM account_state")
            }
        return {host: stored.get(host, []) for host in hosts}

    def usage(self, hosts: Iterable[str]) -> dict[str, dict[str, Any] | None]:
        """Each host's latest scratch-usage summary; None for a host without one."""
        with self.connect() as connection:
            stored = {
                row["host"]: json.loads(row["usage"])
                for row in connection.execute("SELECT host, usage FROM usage_state")
            }
        return {host: stored.get(host) for host in hosts}

    def disks(self, hosts: Iterable[str]) -> list[dict[str, Any]]:
        """Each host's latest disks, by mount."""
        rows: dict[str, list[sqlite3.Row]] = defaultdict(list)
        with self.connect() as connection:
            for row in connection.execute("SELECT * FROM disk_state"):
                rows[row["host"]].append(row)
        items = []
        for host in hosts:
            disks = sorted(rows[host], key=lambda row: row["mount"])
            items.append(
                {
                    "name": host,
                    "checked_at": max((row["checked_at"] for row in disks), default=None),
                    "disks": [
                        {
                            "mount": row["mount"],
                            "total_bytes": row["total_bytes"],
                            "used_bytes": row["used_bytes"],
                            "available_bytes": row["available_bytes"],
                        }
                        for row in disks
                    ],
                }
            )
        return items

    def availability(
        self, hosts: Iterable[str], start: int, bar_seconds: int, bars: int
    ) -> list[dict[str, Any]]:
        """Checked and down seconds per host in each of `bars` consecutive bars
        from start. Bars shorter than an hour need minute buckets, so they must
        lie within the minute retention; longer bars must start on an hour."""
        tier = MINUTE if bar_seconds < HOUR.seconds else HOUR
        end = start + bar_seconds * bars
        hosts = list(hosts)
        series = {host: ([0.0] * bars, [0.0] * bars) for host in hosts}
        with self.connect() as connection:
            rows = connection.execute(
                f"""
                SELECT bucket, host, checked_seconds, down_seconds FROM {tier.check_table}
                WHERE bucket >= ? AND bucket < ?
                """,
                (start, end),
            )
            for row in rows:
                if row["host"] not in series:
                    continue
                checked, down = series[row["host"]]
                index = (int(row["bucket"]) - start) // bar_seconds
                checked[index] += row["checked_seconds"]
                down[index] += row["down_seconds"]
        return [
            {
                "name": host,
                "checked": [round(value) for value in series[host][0]],
                "down": [round(value) for value in series[host][1]],
            }
            for host in hosts
        ]

    @staticmethod
    def _add_gpu_sums(connection: sqlite3.Connection, result: CollectionResult) -> None:
        process_uuids = {process.gpu_uuid for process in result.processes}
        values = [
            (
                gpu.index,
                int(_is_busy(gpu, process_uuids)),
                gpu.utilization,
                gpu.memory_used_mb / gpu.memory_total_mb * 100 if gpu.memory_total_mb else 0,
                gpu.temperature_c or 0,
                int(gpu.temperature_c is not None),
                gpu.power_w or 0,
                int(gpu.power_w is not None),
            )
            for gpu in result.gpus
        ]
        for tier in TIERS:
            bucket = result.sampled_at - (result.sampled_at % tier.seconds)
            connection.executemany(
                GPU_UPSERT.format(table=tier.gpu_table),
                [(bucket, result.host, *value) for value in values],
            )

    @staticmethod
    def _add_user_sums(
        connection: sqlite3.Connection,
        result: CollectionResult,
        duration_seconds: int,
        tiers: Iterable[Tier] = TIERS,
    ) -> None:
        """Credit the time since the host's previous sample to the users seen now."""
        if duration_seconds <= 0 or not result.processes:
            return

        gpus = {gpu.uuid: gpu for gpu in result.gpus}
        per_gpu_user: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
        for process in result.processes:
            if process.username != UNKNOWN_USER:
                per_gpu_user[process.gpu_uuid][process.username] += process.used_memory_mb

        # Per second of the interval: GPUs in use, MB of memory, and
        # load-weighted GPUs, split by memory share when users share a GPU.
        rates: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0, 0.0])
        for uuid, user_memory in per_gpu_user.items():
            gpu = gpus.get(uuid)
            if gpu is None:
                continue
            total_memory = sum(user_memory.values())
            for username, memory_mb in user_memory.items():
                share = (
                    memory_mb / total_memory
                    if total_memory > 0
                    else 1.0 / len(user_memory)
                )
                rate = rates[username]
                rate[0] += 1
                rate[1] += memory_mb
                rate[2] += max(0.0, min(gpu.utilization, 100.0)) / 100 * share

        start = result.sampled_at - duration_seconds
        for tier in tiers:
            connection.executemany(
                USER_UPSERT.format(table=tier.user_table),
                [
                    (
                        bucket,
                        result.host,
                        username,
                        rate[0] * seconds,
                        rate[1] * seconds,
                        rate[2] * seconds,
                    )
                    for bucket, seconds in _segments(start, result.sampled_at, tier.seconds)
                    for username, rate in rates.items()
                ],
            )

    def period_summaries(
        self,
        periods: Iterable[tuple[str, int]],
        now: int | None = None,
        host: str | None = None,
    ) -> list[dict[str, Any]]:
        now = int(time.time()) if now is None else now
        summaries: list[dict[str, Any]] = []
        with self.connect() as connection:
            observation_bounds = self._observation_bounds(connection, host, now)
            for name, seconds in periods:
                start = now - seconds
                tier = _tier(seconds)
                where, weight, params = _window(tier, start, now, host)
                row = connection.execute(
                    f"""
                    SELECT SUM(sample_count * {weight}) AS sample_count,
                           SUM(busy_sample_count * {weight}) AS busy_sample_count,
                           SUM(utilization_sum * {weight}) AS utilization_sum,
                           SUM(memory_percent_sum * {weight}) AS memory_percent_sum,
                           SUM(power_sum * {weight}) AS power_sum,
                           SUM(power_count * {weight}) AS power_count,
                           COUNT(DISTINCT host || ':' || gpu_index) AS gpu_count
                    FROM {tier.gpu_table}
                    WHERE {where}
                    """,
                    params,
                ).fetchone()
                sample_count = float(row["sample_count"] or 0)
                busy_count = float(row["busy_sample_count"] or 0)
                gpu_count = int(row["gpu_count"] or 0)
                power_count = float(row["power_count"] or 0)
                observed_seconds = 0
                if observation_bounds is not None:
                    observed_start, observed_end = observation_bounds
                    observed_seconds = max(
                        0, min(now, observed_end) - max(start, observed_start)
                    )
                summaries.append(
                    {
                        "range": name,
                        "start": start,
                        "end": now,
                        "has_data": sample_count > 0,
                        "gpu_usage_percent": round(
                            busy_count / sample_count * 100, 1
                        )
                        if sample_count
                        else 0,
                        "compute_load": round(
                            float(row["utilization_sum"] or 0) / sample_count, 1
                        )
                        if sample_count
                        else 0,
                        "memory_percent": round(
                            float(row["memory_percent_sum"] or 0) / sample_count, 1
                        )
                        if sample_count
                        else 0,
                        "average_power_w": round(
                            float(row["power_sum"] or 0) / power_count * gpu_count, 1
                        )
                        if power_count and gpu_count
                        else 0,
                        "average_busy_gpus": round(
                            busy_count * gpu_count / sample_count, 1
                        )
                        if sample_count
                        else 0,
                        "gpu_count": gpu_count,
                        **_rest_of_servers(connection, tier, start, now, host).get(0, NO_REST),
                        "observed_hours": round(observed_seconds / 3600, 2),
                    }
                )
        return summaries

    def gpu_timeline(self, host: str, start: int, end: int, bucket_seconds: int) -> list[dict[str, Any]]:
        """Each GPU of the host from start to end in bucket_seconds steps, from
        the minute sums: average compute and memory (percent), the share of
        samples it was busy, and average temperature (°C) and power (W); None
        for steps without samples."""
        steps = (end - start) // bucket_seconds
        with self.connect() as connection:
            rows = connection.execute(
                """
                SELECT gpu_index, (bucket - ?) / ? AS step, SUM(sample_count) AS samples,
                       SUM(busy_sample_count) AS busy, SUM(utilization_sum) AS utilization,
                       SUM(memory_percent_sum) AS memory,
                       SUM(temperature_sum) AS temperature, SUM(temperature_count) AS temperature_count,
                       SUM(power_sum) AS power, SUM(power_count) AS power_count
                FROM gpu_minute WHERE host = ? AND bucket >= ? AND bucket < ?
                GROUP BY gpu_index, step
                """,
                (start, bucket_seconds, host, start, end),
            ).fetchall()
        gpus: dict[int, dict[str, list[float | None]]] = {}
        for row in rows:
            gpu = gpus.setdefault(
                row["gpu_index"],
                {
                    key: [None] * steps
                    for key in ("utilization", "memory_percent", "busy_share", "temperature_c", "power_w")
                },
            )
            if 0 <= row["step"] < steps and row["samples"]:
                step = row["step"]
                gpu["utilization"][step] = round(row["utilization"] / row["samples"], 1)
                gpu["memory_percent"][step] = round(row["memory"] / row["samples"], 1)
                gpu["busy_share"][step] = round(row["busy"] / row["samples"], 2)
                if row["temperature_count"]:
                    gpu["temperature_c"][step] = round(row["temperature"] / row["temperature_count"], 1)
                if row["power_count"]:
                    gpu["power_w"][step] = round(row["power"] / row["power_count"], 1)
        return [{"index": index, **series} for index, series in sorted(gpus.items())]

    def system_timeline(self, host: str, start: int, end: int, bucket_seconds: int) -> dict[str, list[float | None]]:
        """The host's average CPU load and RAM in use (percent) from start to
        end in bucket_seconds steps, from the minute sums; None without samples."""
        steps = (end - start) // bucket_seconds
        series: dict[str, list[float | None]] = {"cpu_percent": [None] * steps, "memory_percent": [None] * steps}
        with self.connect() as connection:
            rows = connection.execute(
                """
                SELECT (bucket - ?) / ? AS step, SUM(cpu_sum) AS cpu, SUM(cpu_count) AS cpu_count,
                       SUM(memory_percent_sum) AS memory, SUM(memory_count) AS memory_count
                FROM system_minute WHERE host = ? AND bucket >= ? AND bucket < ?
                GROUP BY step
                """,
                (start, bucket_seconds, host, start, end),
            ).fetchall()
        for row in rows:
            if 0 <= row["step"] < steps:
                if row["cpu_count"]:
                    series["cpu_percent"][row["step"]] = round(row["cpu"] / row["cpu_count"], 1)
                if row["memory_count"]:
                    series["memory_percent"][row["step"]] = round(row["memory"] / row["memory_count"], 1)
        return series

    def cat_meals(self, now: int, utc_offset: int) -> dict[str, dict[str, Any]]:
        """What each user's bakery cat has eaten: one cookie per GPU-hour their
        jobs held (the GPU hours on the leaderboard, not weighted by load),
        today (since midnight in the servers' local time), yesterday (for its
        daily hello on the page), over the last three
        days (its mood) and the last week, by server; and their GPU hours ever,
        which it grows with."""
        midnight = now - (now + utc_offset) % 86400
        with self.connect() as connection:
            rows = connection.execute(
                """
                SELECT bucket, host, username, active_gpu_seconds AS seconds FROM user_hour
                WHERE bucket >= ? AND username != ? AND active_gpu_seconds > 0
                """,
                (now - CAT_WEEK_SECONDS, UNKNOWN_USER),
            ).fetchall()
            lifetimes = {
                row["username"]: float(row["gpu_seconds"])
                for row in connection.execute("SELECT username, gpu_seconds FROM lifetime_user_time")
            }
        meals: dict[str, dict[str, Any]] = {}
        for row in rows:
            meal = meals.setdefault(
                row["username"],
                {"today": 0.0, "yesterday": 0.0, "recent": 0.0, "week": 0.0, "hosts": defaultdict(float)},
            )
            seconds = float(row["seconds"])
            meal["week"] += seconds
            meal["hosts"][row["host"]] += seconds
            if row["bucket"] >= now - CAT_RECENT_SECONDS:
                meal["recent"] += seconds
            if row["bucket"] >= midnight:
                meal["today"] += seconds
            elif row["bucket"] >= midnight - 86400:
                meal["yesterday"] += seconds
        cookies = lambda seconds: round(seconds / 3600, 2)  # noqa: E731
        return {
            user: {
                "today": cookies(meal["today"]) if meal else 0.0,
                "yesterday": cookies(meal["yesterday"]) if meal else 0.0,
                "recent": cookies(meal["recent"]) if meal else 0.0,
                "week": cookies(meal["week"]) if meal else 0.0,
                "hosts": sorted(
                    ({"name": host, "cookies": cookies(seconds)} for host, seconds in meal["hosts"].items()),
                    key=lambda item: -item["cookies"],
                )
                if meal
                else [],
                "lifetime_gpu_hours": _hours(lifetimes.get(user, 0.0)),
            }
            for user in sorted(set(meals) | set(lifetimes))
            for meal in [meals.get(user)]
        }

    def baker_profiles(self, now: int, utc_offset: int, days: int = BAKER_DAYS) -> dict[str, dict[str, Any]]:
        """What each user's baker card needs: their GPU time ever and since
        when, and over the last days how they bake, in the servers' local time:
        the share at night (0-6 h) and at weekends, their most GPUs at once (an
        hour's average across servers), each server's share, how many days they
        baked; and for every period, their average GPUs in use per step (see
        baker_series)."""
        series = self.baker_series(now, utc_offset)
        with self.connect() as connection:
            lifetimes = {
                row["username"]: row
                for row in connection.execute("SELECT username, gpu_seconds, first_at FROM lifetime_user_time")
            }
            rows = connection.execute(
                """
                SELECT bucket, host, username, active_gpu_seconds AS seconds FROM user_hour
                WHERE bucket >= ? AND username != ? AND active_gpu_seconds > 0
                """,
                (now - days * 86400, UNKNOWN_USER),
            ).fetchall()
        recent: dict[str, dict[str, Any]] = {}
        for row in rows:
            user = recent.setdefault(
                row["username"],
                {
                    "total": 0.0,
                    "night": 0.0,
                    "weekend": 0.0,
                    "hours": defaultdict(float),
                    "hosts": defaultdict(float),
                    "days": set(),
                },
            )
            seconds, bucket = row["seconds"], int(row["bucket"])
            local = bucket + utc_offset
            user["total"] += seconds
            if (local % 86400) // 3600 < 6:
                user["night"] += seconds
            # 1 January 1970 was a Thursday, so Saturday and Sunday are 2 and 3.
            if (local // 86400 + 3) % 7 >= 5:
                user["weekend"] += seconds
            user["hours"][bucket] += seconds
            user["hosts"][row["host"]] += seconds
            user["days"].add(local // 86400)
        profiles: dict[str, dict[str, Any]] = {}
        for name in set(lifetimes) | set(recent):
            lifetime = lifetimes.get(name)
            profile: dict[str, Any] = {
                "lifetime_gpu_hours": round(lifetime["gpu_seconds"] / 3600, 1) if lifetime else None,
                "since": int(lifetime["first_at"]) if lifetime else None,
                "recent": None,
                "series": series.get(name),
            }
            user = recent.get(name)
            if user and user["total"] > 0:
                total = user["total"]
                profile["recent"] = {
                    "days": days,
                    "gpu_hours": round(total / 3600, 1),
                    "night_share": round(user["night"] / total, 3),
                    "weekend_share": round(user["weekend"] / total, 3),
                    "peak_gpus": round(max(user["hours"].values()) / 3600, 1),
                    "active_days": len(user["days"]),
                    "hosts": [
                        {"name": host, "share": round(amount / total, 3)}
                        for host, amount in sorted(user["hosts"].items(), key=lambda item: -item[1])
                    ],
                }
            profiles[name] = profile
        return profiles

    def baker_series(self, now: int, utc_offset: int) -> dict[str, dict[str, dict[str, Any]]]:
        """Each user's average GPUs in use per step over every period of
        BAKER_SERIES, across all servers, oldest first from start. Steps are
        whole five minutes, hours, three hours or days in the servers' local time
        (weeks end at a local midnight), the last one under way at now; the last
        hour comes from the minute sums, the rest from the hourly ones."""
        spans: dict[str, tuple[int, int, int]] = {}
        for name, step, count in (*BAKER_SERIES, self.all_time_series(now)):
            unit = min(step, 86400)
            end = ((now + utc_offset) // unit + 1) * unit - utc_offset
            spans[name] = (end - count * step, step, count)
        earliest = min(start for start, _, _ in spans.values())
        with self.connect() as connection:
            hourly = connection.execute(
                """
                SELECT bucket, username, SUM(active_gpu_seconds) AS seconds FROM user_hour
                WHERE bucket >= ? AND username != ? GROUP BY bucket, username HAVING seconds > 0
                """,
                (earliest, UNKNOWN_USER),
            ).fetchall()
            minutely = connection.execute(
                """
                SELECT bucket, username, SUM(active_gpu_seconds) AS seconds FROM user_minute
                WHERE bucket >= ? AND username != ? GROUP BY bucket, username HAVING seconds > 0
                """,
                (spans["1h"][0], UNKNOWN_USER),
            ).fetchall()
        sums: dict[str, dict[str, list[float]]] = {}
        for name, (start, step, count) in spans.items():
            for row in minutely if step < 3600 else hourly:
                index = (int(row["bucket"]) - start) // step
                if 0 <= index < count:
                    user = sums.setdefault(row["username"], {})
                    user.setdefault(name, [0.0] * count)[index] += row["seconds"]
        def average(name: str, index: int, amount: float) -> float:
            # The step under way is averaged over the time it has run so far.
            start, step, count = spans[name]
            elapsed = now - (start + index * step) if index == count - 1 else step
            return round(amount / max(60, min(step, elapsed)), 2)

        return {
            username: {
                name: {
                    "start": spans[name][0],
                    "step": spans[name][1],
                    "values": [average(name, index, amount) for index, amount in enumerate(amounts)],
                }
                for name, amounts in periods.items()
            }
            for username, periods in sums.items()
        }

    def week_pattern(self, host: str, now: int, days: int, utc_offset: int) -> list[list[float | None]]:
        """The host's share of GPUs in use by weekday (Monday first) and hour,
        averaged over the last days, in the servers' local time; None for an
        hour of the week never observed."""
        with self.connect() as connection:
            rows = connection.execute(
                """
                SELECT bucket, SUM(sample_count) AS samples, SUM(busy_sample_count) AS busy
                FROM gpu_hour WHERE host = ? AND bucket >= ? GROUP BY bucket
                """,
                (host, now - days * 86400),
            ).fetchall()
        samples = [[0] * 24 for _ in range(7)]
        busy = [[0] * 24 for _ in range(7)]
        for row in rows:
            local = int(row["bucket"]) + utc_offset
            # 1 January 1970 was a Thursday.
            weekday, hour = (local // 86400 + 3) % 7, (local % 86400) // 3600
            samples[weekday][hour] += row["samples"]
            busy[weekday][hour] += row["busy"]
        return [
            [round(busy[day][hour] / samples[day][hour], 3) if samples[day][hour] else None for hour in range(24)]
            for day in range(7)
        ]

    @staticmethod
    def _held_idle_seconds(connection: sqlite3.Connection, host: str, now: int) -> dict[int, int]:
        """How long each GPU of the host has been held but idle: the unbroken run
        of recent minutes, up to now, in which it was busy for at least half the
        samples with average compute under IDLE_UTILIZATION_PERCENT."""
        rows = connection.execute(
            """
            SELECT gpu_index, bucket, sample_count, busy_sample_count, utilization_sum
            FROM gpu_minute WHERE host = ? AND bucket >= ?
            ORDER BY gpu_index, bucket DESC
            """,
            (host, now - 86400),
        ).fetchall()
        idle: dict[int, int] = {}
        streak: dict[int, tuple[int, int]] = {}  # gpu -> (latest bucket, earliest bucket)
        ended: set[int] = set()
        for row in rows:
            gpu, bucket = row["gpu_index"], int(row["bucket"])
            if gpu in ended:
                continue
            held = (
                row["sample_count"]
                and row["busy_sample_count"] * 2 >= row["sample_count"]
                and row["utilization_sum"] / row["sample_count"] < IDLE_UTILIZATION_PERCENT
            )
            latest, earliest = streak.get(gpu, (bucket, bucket + 60))
            # The run must reach the present and have no missing minutes.
            if not held or earliest - bucket > 60 or (gpu not in streak and now - bucket > 180):
                ended.add(gpu)
                continue
            streak[gpu] = (latest, bucket)
        for gpu, (latest, earliest) in streak.items():
            idle[gpu] = latest + 60 - earliest
        return idle

    @staticmethod
    def _idle_shares(connection: sqlite3.Connection, host: str, now: int) -> dict[int, float]:
        """For each GPU of the host held throughout the last IDLE_SHARE_WINDOW,
        the share of its held minutes there that were idle (see
        IDLE_UTILIZATION_PERCENT); GPUs not held throughout are left out."""
        minutes = IDLE_SHARE_WINDOW // 60
        rows = connection.execute(
            """
            SELECT gpu_index,
                   SUM(busy_sample_count * 2 >= sample_count) AS held,
                   SUM(busy_sample_count * 2 >= sample_count
                       AND utilization_sum < ? * sample_count) AS idle
            FROM gpu_minute
            WHERE host = ? AND bucket > ? AND bucket <= ? AND sample_count > 0
            GROUP BY gpu_index
            """,
            (IDLE_UTILIZATION_PERCENT, host, now - IDLE_SHARE_WINDOW, now),
        ).fetchall()
        return {
            row["gpu_index"]: round(row["idle"] / row["held"], 3)
            for row in rows
            if row["held"] >= minutes * IDLE_SHARE_HELD
        }

    def _observation_bounds(
        self,
        connection: sqlite3.Connection,
        host: str | None,
        now: int,
    ) -> tuple[int, int] | None:
        """The span every selected host has been observed for."""
        host_clause = " AND host = ?" if host else ""
        rows = connection.execute(
            f"""
            SELECT first_sampled_at, data_sampled_at FROM host_state
            WHERE data_sampled_at IS NOT NULL {host_clause}
            """,
            (host,) if host else (),
        ).fetchall()
        if not rows:
            return None
        return (
            max(int(row["first_sampled_at"]) for row in rows),
            min(min(now, int(row["data_sampled_at"]) + self.interval_seconds) for row in rows),
        )

    def overview(
        self, hosts: Iterable[str], stale_after_seconds: int, now: int | None = None
    ) -> dict[str, Any]:
        now = int(time.time()) if now is None else now
        with self.connect() as connection:
            states = {
                row["host"]: row for row in connection.execute("SELECT * FROM host_state")
            }
            rest = {
                row["host"]: round(row["watts"], 1)
                for row in connection.execute(
                    f"""
                    SELECT host, SUM(rest_sum) / SUM(rest_count) AS watts FROM {MINUTE.system_table}
                    WHERE bucket > ? AND rest_count > 0 GROUP BY host
                    """,
                    (now - REST_NOW_SECONDS,),
                )
            }
        host_items: list[dict[str, Any]] = []
        for host in hosts:
            state = states.get(host)
            if state is None:
                host_items.append(
                    {"name": host, "status": "unseen", "error": None, "system": None, "rest_w": None, "gpus": []}
                )
                continue

            age = max(0, now - int(state["attempted_at"]))
            if not state["success"]:
                status = "error"
            elif age > stale_after_seconds:
                status = "stale"
            else:
                status = "online"

            snapshot = json.loads(state["snapshot"]) if state["snapshot"] else {}
            processes_by_gpu: dict[str, list[dict[str, Any]]] = defaultdict(list)
            for process in snapshot.get("processes", []):
                processes_by_gpu[process["gpu_uuid"]].append(
                    {
                        "pid": process["pid"],
                        "username": process["username"],
                        "process_name": process["process_name"],
                        "used_memory_mb": round(process["used_memory_mb"], 1),
                        "elapsed_seconds": process.get("elapsed_seconds"),
                    }
                )
            idle = self._held_idle_seconds(connection, host, now)
            idle_shares = self._idle_shares(connection, host, now)
            gpu_items: list[dict[str, Any]] = []
            for gpu in sorted(snapshot.get("gpus", []), key=lambda item: item["index"]):
                processes = processes_by_gpu[gpu["uuid"]]
                users: dict[str, dict[str, Any]] = {}
                for process in processes:
                    if process["username"] == UNKNOWN_USER:
                        continue
                    user = users.setdefault(
                        process["username"], {"memory": 0.0, "jobs": 0, "running": None}
                    )
                    user["memory"] += process["used_memory_mb"]
                    user["jobs"] += 1
                    if process["elapsed_seconds"] is not None:
                        user["running"] = max(user["running"] or 0, process["elapsed_seconds"])
                gpu_items.append(
                    {
                        "index": gpu["index"],
                        "uuid": gpu["uuid"],
                        "name": gpu["name"],
                        "utilization": round(gpu["utilization"], 1),
                        "memory_used_mb": round(gpu["memory_used_mb"], 1),
                        "memory_total_mb": round(gpu["memory_total_mb"], 1),
                        "temperature_c": gpu["temperature_c"],
                        "power_w": gpu["power_w"],
                        "power_limit_w": gpu.get("power_limit_w"),
                        "busy": bool(processes)
                        or gpu["memory_used_mb"] >= BUSY_MEMORY_THRESHOLD_MB,
                        "users": [
                            {
                                "username": name,
                                "used_memory_mb": round(user["memory"], 1),
                                "jobs": user["jobs"],
                                # The longest-running of the user's jobs here.
                                "running_seconds": user["running"],
                            }
                            for name, user in sorted(users.items())
                        ],
                        "problems": gpu_problems(gpu),
                        "held_idle_seconds": idle.get(gpu["index"], 0),
                        # Held throughout the last IDLE_SHARE_WINDOW: how much
                        # of it was idle (None if not held throughout).
                        "idle_share": idle_shares.get(gpu["index"]),
                        "processes": processes,
                    }
                )
            host_items.append(
                {
                    "name": host,
                    "status": status,
                    "sampled_at": state["attempted_at"],
                    "data_sampled_at": state["data_sampled_at"],
                    "age_seconds": age,
                    "duration_ms": state["duration_ms"],
                    "error": state["error"],
                    "system": snapshot.get("system"),
                    # What it draws beyond its GPUs (W), None without readings.
                    "rest_w": rest.get(host),
                    "gpus": gpu_items,
                }
            )

        all_gpus = [gpu for host in host_items for gpu in host["gpus"]]
        online_hosts = sum(host["status"] == "online" for host in host_items)
        busy_gpus = sum(gpu["busy"] for gpu in all_gpus)
        total_memory = sum(gpu["memory_total_mb"] for gpu in all_gpus)
        used_memory = sum(gpu["memory_used_mb"] for gpu in all_gpus)
        total_power = sum(gpu["power_w"] or 0 for gpu in all_gpus)
        return {
            "generated_at": now,
            "interval_seconds": self.interval_seconds,
            "summary": {
                "hosts_online": online_hosts,
                "hosts_total": len(host_items),
                "gpus_total": len(all_gpus),
                "gpus_busy": busy_gpus,
                "gpus_idle": len(all_gpus) - busy_gpus,
                "gpu_usage_percent": round(busy_gpus / len(all_gpus) * 100, 1)
                if all_gpus
                else 0,
                "compute_load": round(
                    sum(gpu["utilization"] for gpu in all_gpus) / len(all_gpus), 1
                )
                if all_gpus
                else 0,
                "memory_percent": round(used_memory / total_memory * 100, 1)
                if total_memory
                else 0,
                "power_w": round(total_power, 1),
            },
            "hosts": host_items,
        }

    def history(
        self,
        start: int,
        end: int,
        host: str | None = None,
        gpu_index: int | None = None,
        max_points: int = 240,
    ) -> list[dict[str, Any]]:
        span = max(end - start, 1)
        tier = _tier(span)
        step = max(tier.seconds, math.ceil(span / max_points / tier.seconds) * tier.seconds)
        where, _, params = _window(tier, start, end, host, gpu_index)
        with self.connect() as connection:
            rows = connection.execute(
                f"""
                SELECT (bucket / {step}) * {step} AS point,
                       SUM(utilization_sum) / SUM(sample_count) AS utilization,
                       SUM(memory_percent_sum) / SUM(sample_count) AS memory_percent,
                       SUM(busy_sample_count) * 1.0 / SUM(sample_count)
                           * COUNT(DISTINCT host || ':' || gpu_index) AS gpus_in_use,
                       COUNT(DISTINCT host || ':' || gpu_index) AS gpu_count,
                       SUM(temperature_sum) / NULLIF(SUM(temperature_count), 0) AS temperature_c,
                       SUM(power_sum) / NULLIF(SUM(power_count), 0) AS power_w
                FROM {tier.gpu_table}
                WHERE {where}
                GROUP BY point ORDER BY point
                """,
                params,
            ).fetchall()
            # The servers' CPU load and RAM in use (percent) over the same
            # points, for the CPU and RAM boxes' charts, and what they drew beyond
            # their GPUs (not for one GPU).
            system = {}
            rest = {}
            if gpu_index is None:
                rest = _rest_of_servers(connection, tier, start, end, host, step)
                system_where, _, system_params = _window(tier, start, end, host)
                system = {
                    row["point"]: row
                    for row in connection.execute(
                        f"""
                        SELECT (bucket / {step}) * {step} AS point,
                               SUM(cpu_sum) / NULLIF(SUM(cpu_count), 0) AS cpu_percent,
                               SUM(memory_percent_sum) / NULLIF(SUM(memory_count), 0) AS ram_percent
                        FROM {tier.system_table}
                        WHERE {system_where}
                        GROUP BY point
                        """,
                        system_params,
                    ).fetchall()
                }
        rounded = lambda value: None if value is None else round(value, 2)  # noqa: E731
        return [
            {
                "cpu_percent": rounded(system[row["point"]]["cpu_percent"]) if row["point"] in system else None,
                "ram_percent": rounded(system[row["point"]]["ram_percent"]) if row["point"] in system else None,
                "timestamp": row["point"],
                "utilization": round(row["utilization"] or 0, 2),
                "memory_percent": round(row["memory_percent"] or 0, 2),
                "gpus_in_use": round(row["gpus_in_use"] or 0, 2),
                "gpu_count": int(row["gpu_count"] or 0),
                "temperature_c": round(row["temperature_c"], 2)
                if row["temperature_c"] is not None
                else None,
                "power_w": round(row["power_w"], 2)
                if row["power_w"] is not None
                else None,
                **rest.get(row["point"], NO_REST),
            }
            for row in rows
        ]

    def user_summary(
        self, start: int, end: int, host: str | None = None
    ) -> list[dict[str, Any]]:
        tier = _tier(end - start)
        where, weight, params = _window(tier, start, end, host)
        with self.connect() as connection:
            rows = connection.execute(
                f"""
                SELECT username, host,
                       SUM(active_gpu_seconds * {weight}) AS active_seconds,
                       SUM(memory_mb_seconds * {weight}) AS memory_mb_seconds,
                       SUM(weighted_gpu_seconds * {weight}) AS weighted_seconds
                FROM {tier.user_table}
                WHERE {where} AND username != ?
                GROUP BY username, host
                ORDER BY active_seconds DESC
                """,
                [*params, UNKNOWN_USER],
            ).fetchall()

        users: dict[str, dict[str, Any]] = {}
        for row in rows:
            item = users.setdefault(
                row["username"],
                {
                    "username": row["username"],
                    "active_seconds": 0.0,
                    "memory_mb_seconds": 0.0,
                    "weighted_seconds": 0.0,
                    "hosts": [],
                },
            )
            active = float(row["active_seconds"] or 0)
            item["active_seconds"] += active
            item["memory_mb_seconds"] += float(row["memory_mb_seconds"] or 0)
            item["weighted_seconds"] += float(row["weighted_seconds"] or 0)
            item["hosts"].append(
                {"name": row["host"], "gpu_hours": _hours(active)}
            )

        result = [
            {
                "username": item["username"],
                "gpu_hours": _hours(item["active_seconds"]),
                "memory_gb_hours": _hours(item["memory_mb_seconds"] / 1024),
                "weighted_gpu_hours": _hours(item["weighted_seconds"]),
                "hosts": sorted(item["hosts"], key=lambda value: -value["gpu_hours"]),
            }
            for item in users.values()
        ]
        return sorted(result, key=lambda item: (-item["gpu_hours"], item["username"]))

    def cleanup(self, rollup_retention_days: int, now: int | None = None) -> None:
        now = int(time.time()) if now is None else now
        with self.connect() as connection:
            for tier, before in (
                (MINUTE, now - MINUTE_RETENTION_SECONDS),
                (HOUR, now - rollup_retention_days * 86400),
            ):
                for table in (tier.gpu_table, tier.user_table, tier.check_table, tier.system_table):
                    connection.execute(f"DELETE FROM {table} WHERE bucket < ?", (before,))
            connection.execute(
                "DELETE FROM disk_history WHERE checked_at < ?", (now - rollup_retention_days * 86400,)
            )

    def _migrate_legacy(self, connection: sqlite3.Connection, legacy: set[str]) -> None:
        """Convert a version-1 database, which kept every raw sample, to sums."""
        connection.execute("BEGIN")
        raw = {"collection_runs", "gpu_samples", "process_samples"} <= legacy
        if "gpu_hourly" in legacy:
            columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(gpu_hourly)")
            }
            busy = "busy_sample_count" if "busy_sample_count" in columns else "0"
            if raw:
                self._recount_legacy_busy_samples(connection, columns)
                busy = "busy_sample_count"
            connection.execute(
                f"""
                INSERT OR IGNORE INTO gpu_hour (
                    bucket, host, gpu_index, sample_count, busy_sample_count,
                    utilization_sum, memory_percent_sum, temperature_sum,
                    temperature_count, power_sum, power_count
                )
                SELECT hour, host, gpu_index, sample_count, {busy},
                       utilization_sum, memory_percent_sum, temperature_sum,
                       temperature_count, power_sum, power_count
                FROM gpu_hourly
                """
            )
        if "user_hourly" in legacy:
            connection.execute(
                """
                INSERT OR IGNORE INTO user_hour (
                    bucket, host, username, active_gpu_seconds,
                    memory_mb_seconds, weighted_gpu_seconds
                )
                SELECT hour, host, username, active_gpu_seconds,
                       memory_mb_seconds, weighted_gpu_seconds
                FROM user_hourly
                """
            )
        if raw:
            self._migrate_raw_samples(connection)
        for table in LEGACY_TABLES:
            connection.execute(f"DROP TABLE IF EXISTS {table}")
        connection.execute("DELETE FROM app_metadata WHERE key = 'busy_definition'")
        connection.execute(
            """
            INSERT INTO app_metadata (key, value) VALUES ('schema_version', ?)
            ON CONFLICT (key) DO UPDATE SET value = excluded.value
            """,
            (SCHEMA_VERSION,),
        )

    @staticmethod
    def _recount_legacy_busy_samples(
        connection: sqlite3.Connection, columns: set[str]
    ) -> None:
        """Hourly busy counts from before the 'process or >= 100 MB' definition
        are recounted from the raw samples that are still available."""
        definition = connection.execute(
            "SELECT value FROM app_metadata WHERE key = 'busy_definition'"
        ).fetchone()
        if "busy_sample_count" not in columns:
            connection.execute(
                "ALTER TABLE gpu_hourly ADD COLUMN busy_sample_count INTEGER NOT NULL DEFAULT 0"
            )
        elif definition is not None and definition["value"] == "process-or-100mb-v3":
            return
        connection.execute(
            f"""
            UPDATE gpu_hourly
            SET busy_sample_count = (
                SELECT COUNT(*) FROM gpu_samples AS gpu
                WHERE gpu.host = gpu_hourly.host
                  AND gpu.gpu_index = gpu_hourly.gpu_index
                  AND gpu.sampled_at >= gpu_hourly.hour
                  AND gpu.sampled_at < gpu_hourly.hour + 3600
                  AND (
                      gpu.memory_used_mb >= {BUSY_MEMORY_THRESHOLD_MB}
                      OR EXISTS (
                          SELECT 1 FROM process_samples AS process
                          WHERE process.run_id = gpu.run_id
                            AND process.gpu_uuid = gpu.uuid
                      )
                  )
            )
            WHERE EXISTS (
                SELECT 1 FROM gpu_samples AS gpu
                WHERE gpu.host = gpu_hourly.host
                  AND gpu.gpu_index = gpu_hourly.gpu_index
                  AND gpu.sampled_at >= gpu_hourly.hour
                  AND gpu.sampled_at < gpu_hourly.hour + 3600
            )
            """
        )

    def _migrate_raw_samples(self, connection: sqlite3.Connection) -> None:
        """Build minute sums from the last MINUTE_RETENTION_SECONDS of raw
        samples, and each host's state from its latest runs."""
        latest = connection.execute(
            "SELECT MAX(sampled_at) AS sampled_at FROM collection_runs WHERE success = 1"
        ).fetchone()["sampled_at"]
        if latest is not None:
            cutoff = int(latest) - MINUTE_RETENTION_SECONDS
            connection.execute(
                f"""
                INSERT OR IGNORE INTO gpu_minute (
                    bucket, host, gpu_index, sample_count, busy_sample_count,
                    utilization_sum, memory_percent_sum, temperature_sum,
                    temperature_count, power_sum, power_count
                )
                SELECT sampled_at - (sampled_at % 60), host, gpu_index, COUNT(*),
                       SUM(CASE WHEN memory_used_mb >= {BUSY_MEMORY_THRESHOLD_MB} OR EXISTS (
                           SELECT 1 FROM process_samples AS process
                           WHERE process.run_id = gpu.run_id
                             AND process.gpu_uuid = gpu.uuid
                       ) THEN 1 ELSE 0 END),
                       SUM(utilization),
                       SUM(CASE WHEN memory_total_mb > 0
                           THEN memory_used_mb / memory_total_mb * 100 ELSE 0 END),
                       SUM(COALESCE(temperature_c, 0)), COUNT(temperature_c),
                       SUM(COALESCE(power_w, 0)), COUNT(power_w)
                FROM gpu_samples AS gpu
                WHERE sampled_at >= ?
                GROUP BY 1, 2, 3
                """,
                (cutoff,),
            )
            # User time depends on the gap since each host's previous run, so
            # replay the runs in order.
            previous: dict[str, int] = {}
            runs = connection.execute(
                """
                SELECT id, host, sampled_at FROM collection_runs
                WHERE success = 1 AND sampled_at >= ?
                ORDER BY host, sampled_at, id
                """,
                (cutoff - self.interval_seconds * 2,),
            ).fetchall()
            for run in runs:
                host, sampled_at = run["host"], int(run["sampled_at"])
                if host in previous and sampled_at >= cutoff:
                    duration = min(max(sampled_at - previous[host], 0), self.interval_seconds * 2)
                    gpus, processes = self._legacy_run(connection, run["id"])
                    result = CollectionResult(
                        host=host,
                        sampled_at=sampled_at,
                        duration_ms=0,
                        success=True,
                        gpus=gpus,
                        processes=processes,
                    )
                    self._add_user_sums(connection, result, duration, tiers=(MINUTE,))
                previous[host] = sampled_at

        hosts = [
            row["host"]
            for row in connection.execute("SELECT DISTINCT host FROM collection_runs")
        ]
        for host in hosts:
            attempt = connection.execute(
                """
                SELECT * FROM collection_runs WHERE host = ?
                ORDER BY sampled_at DESC, id DESC LIMIT 1
                """,
                (host,),
            ).fetchone()
            success = connection.execute(
                """
                SELECT * FROM collection_runs WHERE host = ? AND success = 1
                ORDER BY sampled_at DESC, id DESC LIMIT 1
                """,
                (host,),
            ).fetchone()
            if success is not None:
                gpus, processes = self._legacy_run(connection, success["id"])
                self._store_state(
                    connection,
                    CollectionResult(
                        host=host,
                        sampled_at=int(success["sampled_at"]),
                        duration_ms=int(success["duration_ms"]),
                        success=True,
                        gpus=gpus,
                        processes=processes,
                    ),
                )
                first_sampled_at = self._legacy_first_sample(connection, host)
                connection.execute(
                    "UPDATE host_state SET first_sampled_at = ? WHERE host = ?",
                    (first_sampled_at, host),
                )
            if not attempt["success"]:
                self._store_state(
                    connection,
                    CollectionResult(
                        host=host,
                        sampled_at=int(attempt["sampled_at"]),
                        duration_ms=int(attempt["duration_ms"]),
                        success=False,
                        error=attempt["error"],
                    ),
                )

    @staticmethod
    def _legacy_run(
        connection: sqlite3.Connection, run_id: int
    ) -> tuple[tuple[GPUStat, ...], tuple[ProcessStat, ...]]:
        gpus = tuple(
            GPUStat(
                index=row["gpu_index"],
                uuid=row["uuid"],
                name=row["name"],
                utilization=row["utilization"],
                memory_used_mb=row["memory_used_mb"],
                memory_total_mb=row["memory_total_mb"],
                temperature_c=row["temperature_c"],
                power_w=row["power_w"],
            )
            for row in connection.execute(
                "SELECT * FROM gpu_samples WHERE run_id = ? ORDER BY gpu_index", (run_id,)
            )
        )
        processes = tuple(
            ProcessStat(
                gpu_uuid=row["gpu_uuid"],
                pid=row["pid"],
                username=row["username"],
                process_name=row["process_name"],
                used_memory_mb=row["used_memory_mb"],
            )
            for row in connection.execute(
                "SELECT * FROM process_samples WHERE run_id = ?", (run_id,)
            )
        )
        return gpus, processes

    @staticmethod
    def _legacy_first_sample(connection: sqlite3.Connection, host: str) -> int | None:
        """First sample of a host: the earliest raw sample if it falls in the
        first hour with hourly data, otherwise the start of that hour."""
        first_hour = connection.execute(
            "SELECT MIN(bucket) AS bucket FROM gpu_hour WHERE host = ?", (host,)
        ).fetchone()["bucket"]
        first_raw = connection.execute(
            "SELECT MIN(sampled_at) AS sampled_at FROM collection_runs WHERE host = ? AND success = 1",
            (host,),
        ).fetchone()["sampled_at"]
        if first_hour is None:
            return first_raw
        if first_raw is not None and first_raw < first_hour + 3600:
            return int(first_raw)
        return int(first_hour)
