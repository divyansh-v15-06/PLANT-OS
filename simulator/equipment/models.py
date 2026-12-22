from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any
from simulator.core.config import MachineConfig


class MachineState(str, Enum):
    RUNNING = "RUNNING"
    STOPPED = "STOPPED"
    WARNING = "WARNING"
    FAULT = "FAULT"
    MAINTENANCE = "MAINTENANCE"


@dataclass
class BaseMachine:
    config: MachineConfig
    state: MachineState = MachineState.STOPPED
    command_run: bool = False
    faulted: bool = False
    metrics: dict[str, float] = field(default_factory=dict)

    @property
    def id(self) -> str:
        return self.config.id

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.config.id,
            "name": self.config.name,
            "zone_id": self.config.zone_id,
            "plc_id": self.config.plc_id,
            "type": self.config.type,
            "state": self.state.value,
            "command_run": self.command_run,
            "faulted": self.faulted,
            "metrics": dict(self.metrics),
        }


class CentrifugalPump(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.nominal_flow_l_min = float(p.get("nominal_flow_l_min", 200.0))
        self.max_rpm = float(p.get("max_rpm", 1500.0))
        self.min_rpm = float(p.get("min_rpm", 300.0))
        self.speed_setpoint_rpm = float(p.get("default_speed_rpm", 1200.0))
        self.actual_rpm = 0.0
        self.nominal_pressure_bar = float(p.get("nominal_pressure_bar", 2.5))
        self.ramp_rate = float(p.get("ramp_rate_rpm_per_s", 500.0))
        self.command_run = True
        self.flow_l_min = 0.0
        self.pressure_bar = 0.0

    def step_actuator(self, dt_s: float, tripped: bool) -> None:
        if tripped:
            self.faulted = True
            target_rpm = 0.0
        else:
            self.faulted = False
            target_rpm = self.speed_setpoint_rpm if self.command_run else 0.0
            if self.command_run and target_rpm > 0:
                target_rpm = max(self.min_rpm, min(self.max_rpm, target_rpm))

        max_delta = self.ramp_rate * dt_s
        diff = target_rpm - self.actual_rpm
        if abs(diff) <= max_delta:
            self.actual_rpm = target_rpm
        else:
            self.actual_rpm += max_delta if diff > 0 else -max_delta

        if self.faulted:
            self.state = MachineState.FAULT
        elif self.actual_rpm > 1.0:
            self.state = MachineState.RUNNING
        else:
            self.state = MachineState.STOPPED

    def compute_flow(
        self,
        restriction_factor: float = 1.0,
        available_inlet_l_min: float | None = None,
        system_resistance_bar: float = 0.25,
    ) -> float:
        if self.actual_rpm <= 1.0 or self.faulted:
            self.flow_l_min = 0.0
            self.pressure_bar = 0.0
            return 0.0
        # Affinity-law parabolic H-Q pump curve balanced against system resistance
        speed_ratio = self.actual_rpm / self.max_rpm
        shutoff_bar = self.nominal_pressure_bar * 1.45 * (speed_ratio ** 2)
        net_head_ratio = max(0.05, (shutoff_bar - system_resistance_bar * 0.35) / max(0.1, shutoff_bar))
        raw_flow = (
            self.nominal_flow_l_min
            * speed_ratio
            * (net_head_ratio ** 0.5)
            * max(0.0, min(1.0, restriction_factor))
        )
        if available_inlet_l_min is not None:
            raw_flow = min(raw_flow, max(0.0, available_inlet_l_min))
        self.flow_l_min = raw_flow
        # Parabolic pressure drop with flow along H-Q curve
        flow_ratio = raw_flow / max(1.0, self.nominal_flow_l_min)
        self.pressure_bar = max(0.0, shutoff_bar - 0.45 * self.nominal_pressure_bar * (flow_ratio ** 2))
        self.metrics = {
            "speed_setpoint_rpm": round(self.speed_setpoint_rpm, 2),
            "actual_rpm": round(self.actual_rpm, 2),
            "flow_l_min": round(self.flow_l_min, 2),
            "pressure_bar": round(self.pressure_bar, 3),
        }
        return self.flow_l_min


class MilkFilter(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.max_flow_l_min = float(p.get("max_flow_l_min", 250.0))
        self.clean_dp_bar = float(p.get("clean_dp_bar", 0.15))
        self.max_dp_bar = float(p.get("max_dp_bar", 2.0))
        self.fouling_rate_per_s = float(p.get("fouling_rate_per_s", 0.0002))
        self.loading_pct = 5.0
        self.diff_pressure_bar = self.clean_dp_bar
        self.flow_l_min = 0.0

    def step(self, inlet_flow_l_min: float, dt_s: float, blocked_fault: bool) -> float:
        if blocked_fault:
            self.loading_pct = min(98.0, self.loading_pct + 25.0 * dt_s)
        elif inlet_flow_l_min > 0:
            self.loading_pct = min(95.0, self.loading_pct + self.fouling_rate_per_s * 100.0 * dt_s)

        restriction = max(0.05, 1.0 - (self.loading_pct / 105.0))
        self.flow_l_min = min(inlet_flow_l_min, self.max_flow_l_min * restriction)
        self.diff_pressure_bar = self.clean_dp_bar + (self.max_dp_bar - self.clean_dp_bar) * (self.loading_pct / 100.0) ** 1.5

        if self.diff_pressure_bar >= 1.5:
            self.state = MachineState.WARNING
        elif self.flow_l_min > 0.1:
            self.state = MachineState.RUNNING
        else:
            self.state = MachineState.STOPPED

        self.metrics = {
            "flow_l_min": round(self.flow_l_min, 2),
            "diff_pressure_bar": round(self.diff_pressure_bar, 3),
            "loading_pct": round(self.loading_pct, 2),
        }
        return self.flow_l_min


class StorageTank(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.capacity_l = float(p.get("capacity_l", 10000.0))
        self.volume_l = float(p.get("initial_volume_l", 4000.0))
        self.temp_c = float(p.get("initial_temp_c", 4.5))
        self.high_level_pct = float(p.get("high_level_pct", 90.0))
        self.low_level_pct = float(p.get("low_level_pct", 10.0))
        self.inlet_flow_l_min = 0.0
        self.outlet_flow_l_min = 0.0
        self.overflow_flag = False

    @property
    def level_pct(self) -> float:
        return 100.0 * self.volume_l / self.capacity_l if self.capacity_l > 0 else 0.0

    def step(self, inlet_flow_l_min: float, inlet_temp_c: float, requested_outlet_l_min: float, dt_s: float) -> float:
        self.inlet_flow_l_min = max(0.0, inlet_flow_l_min)
        max_out_l = (self.volume_l / (dt_s / 60.0)) if dt_s > 0 else 0.0
        actual_out = min(max(0.0, requested_outlet_l_min), max_out_l + self.inlet_flow_l_min)
        self.outlet_flow_l_min = actual_out

        dv_l = (self.inlet_flow_l_min - actual_out) * (dt_s / 60.0)
        unclamped_v = self.volume_l + dv_l
        self.overflow_flag = unclamped_v > self.capacity_l
        self.volume_l = max(0.0, min(self.capacity_l, unclamped_v))

        if self.inlet_flow_l_min > 0 and self.volume_l > 0:
            in_vol = self.inlet_flow_l_min * (dt_s / 60.0)
            self.temp_c = ((self.volume_l * self.temp_c) + (in_vol * inlet_temp_c)) / (self.volume_l + in_vol)

        lvl = self.level_pct
        if lvl >= self.high_level_pct or lvl <= self.low_level_pct or self.overflow_flag:
            self.state = MachineState.WARNING
        elif self.inlet_flow_l_min > 0 or self.outlet_flow_l_min > 0:
            self.state = MachineState.RUNNING
        else:
            self.state = MachineState.STOPPED

        self.metrics = {
            "level_pct": round(lvl, 2),
            "volume_l": round(self.volume_l, 2),
            "temp_c": round(self.temp_c, 2),
            "inlet_flow_l_min": round(self.inlet_flow_l_min, 2),
            "outlet_flow_l_min": round(self.outlet_flow_l_min, 2),
            "high_level": 1.0 if lvl >= self.high_level_pct else 0.0,
        }
        return actual_out


class PlateHeatExchanger(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.target_temp_c = float(p.get("target_temp_c", 73.5))
        self.medium_temp_c = float(p.get("medium_temp_c", 82.0))
        self.ua_kw_per_k = float(p.get("ua_kw_per_k", 18.0))
        self.thermal_mass_kj_per_k = float(p.get("thermal_mass_kj_per_k", 120.0))
        self.command_run = True
        self.inlet_temp_c = 5.0
        self.outlet_temp_c = 73.5
        self.flow_l_min = 0.0

    def step(self, flow_l_min: float, inlet_temp_c: float, dt_s: float, heating_loss: bool) -> float:
        import math

        self.flow_l_min = flow_l_min
        self.inlet_temp_c = inlet_temp_c
        if heating_loss:
            self.faulted = True
            effective_target = inlet_temp_c + 2.0
        else:
            self.faulted = False
            if self.command_run and flow_l_min > 0.1:
                # NTU-Effectiveness heat transfer: eps = 1 - exp(-UA / (m_dot * cp))
                m_dot_kg_s = (flow_l_min * 1.03) / 60.0  # milk density ~1.03 kg/L
                cp_kj_kg_k = 3.93  # milk specific heat
                c_min = max(0.5, m_dot_kg_s * cp_kj_kg_k)
                ntu = self.ua_kw_per_k / c_min
                effectiveness = 1.0 - math.exp(-ntu)
                # Clamp to configured recipe target via steam control valve modulation
                max_achievable = inlet_temp_c + effectiveness * (self.medium_temp_c - inlet_temp_c)
                effective_target = min(self.target_temp_c, max(inlet_temp_c, max_achievable))
            else:
                effective_target = inlet_temp_c

        if flow_l_min > 0.1 and dt_s > 0:
            tau_s = max(2.0, self.thermal_mass_kj_per_k / max(1.0, self.ua_kw_per_k))
            alpha = min(1.0, dt_s / tau_s)
            self.outlet_temp_c += alpha * (effective_target - self.outlet_temp_c)

        if self.faulted:
            self.state = MachineState.FAULT
        elif self.command_run and flow_l_min > 0.1:
            self.state = MachineState.RUNNING
        else:
            self.state = MachineState.STOPPED

        self.metrics = {
            "inlet_temp_c": round(self.inlet_temp_c, 2),
            "outlet_temp_c": round(self.outlet_temp_c, 2),
            "target_temp_c": round(self.target_temp_c, 2),
            "flow_l_min": round(self.flow_l_min, 2),
        }
        return self.outlet_temp_c


class Homogenizer(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.pressure_setpoint_bar = float(p.get("pressure_setpoint_bar", 180.0))
        self.actual_pressure_bar = 0.0
        self.command_run = True
        self.flow_l_min = 0.0

    def step(self, flow_l_min: float, dt_s: float) -> float:
        self.flow_l_min = flow_l_min
        target_p = self.pressure_setpoint_bar if (self.command_run and flow_l_min > 0.1) else 0.0
        self.actual_pressure_bar += min(1.0, dt_s * 1.5) * (target_p - self.actual_pressure_bar)
        self.state = MachineState.RUNNING if (self.command_run and flow_l_min > 0.1) else MachineState.STOPPED
        self.metrics = {
            "pressure_bar": round(self.actual_pressure_bar, 2),
            "flow_l_min": round(self.flow_l_min, 2),
        }
        return flow_l_min


class HoldingTube(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.effective_volume_l = float(p.get("effective_volume_l", 45.0))
        self.min_residence_time_s = float(p.get("min_residence_time_s", 15.0))
        self.min_temp_c = float(p.get("min_temp_c", 72.0))
        self.outlet_temp_c = 73.5
        self.residence_time_s = 18.0
        self.flow_l_min = 0.0

    def step(self, flow_l_min: float, inlet_temp_c: float, dt_s: float) -> tuple[float, float]:
        self.flow_l_min = flow_l_min
        flow_l_s = flow_l_min / 60.0
        mean_res = (self.effective_volume_l / flow_l_s) if flow_l_s > 0.01 else 0.0
        # Turbulent fastest-particle factor (0.8x mean velocity) per dairy HTST engineering
        self.residence_time_s = mean_res * 0.8
        self.outlet_temp_c = inlet_temp_c - (0.3 if flow_l_min > 0.1 else 0.0)
        if flow_l_min > 0.1:
            self.state = MachineState.WARNING if self.outlet_temp_c < self.min_temp_c else MachineState.RUNNING
        else:
            self.state = MachineState.STOPPED
        self.metrics = {
            "outlet_temp_c": round(self.outlet_temp_c, 2),
            "residence_time_s": round(self.residence_time_s, 2),
            "flow_l_min": round(self.flow_l_min, 2),
        }
        return self.outlet_temp_c, self.residence_time_s


class DiversionValve(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.travel_time_s = float(p.get("travel_time_s", 1.5))
        self.command_pos_pct = float(p.get("default_position_pct", 100.0))
        self.actual_pos_pct = self.command_pos_pct
        self.diverted = False

    def step(self, recipe_ok: bool, dt_s: float, stuck_fault: bool) -> bool:
        self.command_pos_pct = 100.0 if recipe_ok else 0.0
        if stuck_fault:
            self.faulted = True
        else:
            self.faulted = False
            rate = (100.0 / max(0.1, self.travel_time_s)) * dt_s
            diff = self.command_pos_pct - self.actual_pos_pct
            if abs(diff) <= rate:
                self.actual_pos_pct = self.command_pos_pct
            else:
                self.actual_pos_pct += rate if diff > 0 else -rate

        self.diverted = self.actual_pos_pct < 50.0
        if self.faulted:
            self.state = MachineState.FAULT
        elif self.diverted:
            self.state = MachineState.WARNING
        else:
            self.state = MachineState.RUNNING

        self.metrics = {
            "command_pos_pct": round(self.command_pos_pct, 1),
            "actual_pos_pct": round(self.actual_pos_pct, 1),
            "diverted": 1.0 if self.diverted else 0.0,
        }
        return self.diverted


class CoolingUnit(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.target_temp_c = float(p.get("target_temp_c", 4.0))
        self.ua_kw_per_k = float(p.get("ua_kw_per_k", 22.0))
        self.thermal_mass_kj_per_k = float(p.get("thermal_mass_kj_per_k", 100.0))
        self.command_run = True
        self.outlet_temp_c = 4.0
        self.flow_l_min = 0.0

    def step(self, flow_l_min: float, inlet_temp_c: float, dt_s: float, cooling_loss: bool) -> float:
        self.flow_l_min = flow_l_min
        if cooling_loss:
            self.faulted = True
            effective_target = inlet_temp_c
        else:
            self.faulted = False
            effective_target = self.target_temp_c if self.command_run else inlet_temp_c

        if flow_l_min > 0.1 and dt_s > 0:
            tau_s = max(2.0, self.thermal_mass_kj_per_k / max(1.0, self.ua_kw_per_k))
            alpha = min(1.0, dt_s / tau_s)
            self.outlet_temp_c += alpha * (effective_target - self.outlet_temp_c)

        if self.faulted:
            self.state = MachineState.FAULT
        elif self.command_run and flow_l_min > 0.1:
            self.state = MachineState.RUNNING
        else:
            self.state = MachineState.STOPPED

        self.metrics = {
            "outlet_temp_c": round(self.outlet_temp_c, 2),
            "flow_l_min": round(self.flow_l_min, 2),
        }
        return self.outlet_temp_c


class FillingMachine(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.fill_volume_l = float(p.get("fill_volume_l", 1.0))
        self.cycle_time_s = float(p.get("cycle_time_s", 0.5))
        self.command_run = True
        self.total_count = 0
        self.reject_count = 0
        self._accum_l = 0.0

    def step(self, available_flow_l_min: float, dt_s: float, downstream_jam: bool) -> tuple[float, int]:
        if not self.command_run or downstream_jam or available_flow_l_min <= 0.1:
            self.state = MachineState.WARNING if downstream_jam else MachineState.STOPPED
            self.metrics = {
                "total_count": float(self.total_count),
                "reject_count": float(self.reject_count),
                "flow_l_min": 0.0,
            }
            return 0.0, 0

        max_bottles_flow_l_min = (self.fill_volume_l / self.cycle_time_s) * 60.0
        actual_flow = min(available_flow_l_min, max_bottles_flow_l_min)
        self._accum_l += actual_flow * (dt_s / 60.0)
        new_bottles = int(self._accum_l // self.fill_volume_l)
        if new_bottles > 0:
            self._accum_l -= new_bottles * self.fill_volume_l
            self.total_count += new_bottles
            if self.total_count % 100 == 0:
                self.reject_count += 1

        self.state = MachineState.RUNNING
        self.metrics = {
            "total_count": float(self.total_count),
            "reject_count": float(self.reject_count),
            "flow_l_min": round(actual_flow, 2),
        }
        return actual_flow, new_bottles


class PackagingMachine(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        p = config.params
        self.units_per_case = int(p.get("units_per_case", 12))
        self.command_run = True
        self.completed_cases = 0
        self.jammed = False
        self._pending_bottles = 0

    def step(self, incoming_bottles: int, jam_fault: bool) -> None:
        self.jammed = jam_fault
        if self.jammed:
            self.faulted = True
            self.state = MachineState.FAULT
        elif not self.command_run:
            self.faulted = False
            self.state = MachineState.STOPPED
        else:
            self.faulted = False
            self._pending_bottles += incoming_bottles
            if self._pending_bottles >= self.units_per_case:
                cases = self._pending_bottles // self.units_per_case
                self.completed_cases += cases
                self._pending_bottles %= self.units_per_case
            self.state = MachineState.RUNNING

        self.metrics = {
            "completed_cases": float(self.completed_cases),
            "jammed": 1.0 if self.jammed else 0.0,
        }


class CIPTank(StorageTank):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        self.target_temp_c = float(config.params.get("target_temp_c", 70.0))


class CIPReturnUnit(BaseMachine):
    def __init__(self, config: MachineConfig) -> None:
        super().__init__(config=config)
        self.return_flow_l_min = 0.0
        self.return_temp_c = 60.0
        self.conductivity_ms_cm = 0.5

    def step(self, supply_flow_l_min: float, supply_temp_c: float, return_fault: bool, cip_phase: str = "IDLE") -> float:
        if return_fault:
            self.faulted = True
            self.return_flow_l_min = supply_flow_l_min * 0.25
            self.state = MachineState.FAULT
        else:
            self.faulted = False
            self.return_flow_l_min = supply_flow_l_min * 0.96
            self.state = MachineState.RUNNING if supply_flow_l_min > 0.1 else MachineState.STOPPED
        self.return_temp_c = max(20.0, supply_temp_c - 6.0)
        cond_map = {
            "IDLE": 0.2,
            "PRE_RINSE": 0.8,
            "CAUSTIC_WASH": 45.0,
            "INTERMEDIATE_RINSE": 2.2,
            "SANITIZE": 15.0,
            "COMPLETE": 0.4,
        }
        target_cond = cond_map.get(cip_phase, 0.5) if supply_flow_l_min > 0.1 else 0.2
        self.conductivity_ms_cm += 0.25 * (target_cond - self.conductivity_ms_cm)
        self.metrics = {
            "return_flow_l_min": round(self.return_flow_l_min, 2),
            "return_temp_c": round(self.return_temp_c, 2),
            "conductivity_ms_cm": round(self.conductivity_ms_cm, 2),
        }
        return self.return_flow_l_min


def create_machine(config: MachineConfig) -> BaseMachine:
    t = config.type
    if t == "centrifugal_pump":
        return CentrifugalPump(config)
    if t == "filter":
        return MilkFilter(config)
    if t in {"storage_tank", "process_tank"}:
        return StorageTank(config)
    if t == "heat_exchanger":
        return PlateHeatExchanger(config)
    if t == "homogenizer":
        return Homogenizer(config)
    if t == "holding_tube":
        return HoldingTube(config)
    if t == "diversion_valve":
        return DiversionValve(config)
    if t == "cooling_unit":
        return CoolingUnit(config)
    if t == "filling_machine":
        return FillingMachine(config)
    if t == "packaging_machine":
        return PackagingMachine(config)
    if t == "cip_tank":
        return CIPTank(config)
    if t == "cip_return":
        return CIPReturnUnit(config)
    raise ValueError(f"Unsupported machine type: {t}")
