from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any
import uuid


class FaultType(str, Enum):
    PUMP_TRIP = "PUMP_TRIP"
    FILTER_BLOCKAGE = "FILTER_BLOCKAGE"
    VALVE_STUCK = "VALVE_STUCK"
    HEATING_LOSS = "HEATING_LOSS"
    COOLING_LOSS = "COOLING_LOSS"
    PACKAGING_JAM = "PACKAGING_JAM"
    SENSOR_STUCK = "SENSOR_STUCK"
    CIP_RETURN_FAULT = "CIP_RETURN_FAULT"


@dataclass
class Fault:
    id: str
    fault_type: FaultType
    target_machine_id: str
    start_sim_s: float
    duration_s: float | None = None
    parameters: dict[str, Any] = field(default_factory=dict)
    active: bool = True

    def is_active_at(self, sim_time_s: float) -> bool:
        if not self.active:
            return False
        if sim_time_s < self.start_sim_s:
            return False
        if self.duration_s is not None and sim_time_s >= self.start_sim_s + self.duration_s:
            return False
        return True


class FaultManager:
    """Manages explicit, deterministic injected faults."""

    def __init__(self) -> None:
        self._faults: dict[str, Fault] = {}

    def inject(
        self,
        fault_type: FaultType | str,
        target_machine_id: str,
        sim_time_s: float,
        duration_s: float | None = None,
        parameters: dict[str, Any] | None = None,
        fault_id: str | None = None,
    ) -> Fault:
        ft = FaultType(fault_type)
        fid = fault_id or f"flt_{uuid.uuid4().hex[:8]}"
        fault = Fault(
            id=fid,
            fault_type=ft,
            target_machine_id=target_machine_id,
            start_sim_s=sim_time_s,
            duration_s=duration_s,
            parameters=parameters or {},
            active=True,
        )
        self._faults[fid] = fault
        return fault

    def clear(self, fault_id: str) -> bool:
        if fault_id in self._faults:
            self._faults[fault_id].active = False
            return True
        return False

    def clear_all(self) -> None:
        self._faults.clear()

    def active_faults_for(self, machine_id: str, sim_time_s: float) -> list[Fault]:
        return [
            f
            for f in self._faults.values()
            if f.target_machine_id == machine_id and f.is_active_at(sim_time_s)
        ]

    def list_active(self, sim_time_s: float) -> list[Fault]:
        return [f for f in self._faults.values() if f.is_active_at(sim_time_s)]

    def has_fault(self, machine_id: str, fault_type: FaultType, sim_time_s: float) -> bool:
        return any(
            f.fault_type == fault_type for f in self.active_faults_for(machine_id, sim_time_s)
        )
