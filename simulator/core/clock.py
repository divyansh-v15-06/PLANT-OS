from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone


@dataclass
class SimulationClock:
    """Deterministic simulation clock decoupled from wall-clock time."""

    tick_ms: int = 100
    speed: float = 1.0
    min_speed: float = 0.5
    max_speed: float = 10.0
    tick_count: int = 0
    sim_time_s: float = 0.0
    paused: bool = False
    start_utc: datetime = datetime(2026, 12, 22, 12, 0, 0, tzinfo=timezone.utc)

    def set_speed(self, speed: float) -> float:
        clamped = max(self.min_speed, min(self.max_speed, float(speed)))
        self.speed = clamped
        return self.speed

    def step(self) -> float:
        """Advance simulation time by one tick if not paused. Returns dt in seconds."""
        if self.paused:
            return 0.0
        dt_s = (self.tick_ms / 1000.0) * self.speed
        self.tick_count += 1
        self.sim_time_s += dt_s
        return dt_s

    def current_sim_timestamp(self) -> str:
        ts = self.start_utc + timedelta(seconds=self.sim_time_s)
        return ts.isoformat()

    def reset(self) -> None:
        self.tick_count = 0
        self.sim_time_s = 0.0
        self.paused = False
