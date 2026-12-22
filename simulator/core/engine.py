from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any
from simulator.core.clock import SimulationClock
from simulator.core.config import PlantConfig, load_plant_config
from simulator.core.faults import Fault, FaultManager, FaultType
from simulator.equipment import (
    BaseMachine,
    CentrifugalPump,
    CIPReturnUnit,
    CIPTank,
    CoolingUnit,
    DiversionValve,
    FillingMachine,
    HoldingTube,
    Homogenizer,
    MilkFilter,
    PackagingMachine,
    PlateHeatExchanger,
    StorageTank,
    create_machine,
)
from simulator.process.graph import ProcessGraph


@dataclass
class SimulationSnapshot:
    tick_count: int
    sim_time_s: float
    sim_timestamp: str
    paused: bool
    speed: float
    machines: dict[str, dict[str, Any]]
    routes: dict[str, float]
    active_faults: list[dict[str, Any]]
    cip_active: bool = False
    cip_phase: str = "IDLE"
    cip_phase_elapsed_s: float = 0.0


class PlantSimulator:
    """Deterministic process simulator owning the physical state of all 15 units."""

    def __init__(self, config: PlantConfig) -> None:
        self.config = config
        self.clock = SimulationClock(
            tick_ms=config.simulation.tick_ms,
            speed=config.simulation.default_speed,
            min_speed=config.simulation.min_speed,
            max_speed=config.simulation.max_speed,
        )
        self.graph = ProcessGraph(config.routes)
        self.faults = FaultManager()
        self.machines: dict[str, BaseMachine] = {
            mid: create_machine(mc) for mid, mc in config.machines.items()
        }
        # CIP pump starts stopped by default to respect product/CIP separation
        cip_pump = self._get_pump("M-502")
        cip_pump.command_run = False
        self._sensor_stuck_cache: dict[tuple[str, str], float] = {}
        self.cip_active = False
        self.cip_phase = "IDLE"
        self.cip_phase_elapsed_s = 0.0

    @classmethod
    def from_config_dir(cls, config_dir: str) -> PlantSimulator:
        return cls(load_plant_config(config_dir))

    def _get_pump(self, mid: str) -> CentrifugalPump:
        m = self.machines[mid]
        assert isinstance(m, CentrifugalPump)
        return m

    def _get_tank(self, mid: str) -> StorageTank:
        m = self.machines[mid]
        assert isinstance(m, StorageTank)
        return m

    def apply_command(self, machine_id: str, command: str, parameters: dict[str, Any] | None = None) -> tuple[bool, str]:
        if machine_id not in self.machines:
            return False, f"Unknown machine: {machine_id}"
        params = parameters or {}
        m = self.machines[machine_id]
        cmd = command.upper()

        if cmd == "START":
            if machine_id == "M-502":
                # CIP circuit cannot run while product pump M-101 is running
                if self._get_pump("M-101").command_run:
                    return False, "Interlock: cannot start CIP while product reception pump M-101 is running"
                self.cip_active = True
            elif machine_id == "M-101" and self.cip_active:
                return False, "Interlock: cannot start product pump M-101 while CIP circuit is active"
            m.command_run = True
            return True, f"{machine_id} started"

        if cmd == "STOP":
            m.command_run = False
            if machine_id == "M-502":
                self.cip_active = False
            return True, f"{machine_id} stopped"

        if cmd == "SET_SPEED" and isinstance(m, CentrifugalPump):
            rpm = float(params.get("rpm", m.speed_setpoint_rpm))
            m.speed_setpoint_rpm = max(0.0, min(m.max_rpm, rpm))
            return True, f"{machine_id} speed setpoint set to {m.speed_setpoint_rpm} RPM"

        if cmd == "SET_TEMP" and isinstance(m, PlateHeatExchanger):
            temp = float(params.get("temp_c", m.target_temp_c))
            m.target_temp_c = max(20.0, min(95.0, temp))
            return True, f"{machine_id} target temp set to {m.target_temp_c} C"

        if cmd == "RESET_FILTER" and isinstance(m, MilkFilter):
            m.loading_pct = 5.0
            return True, f"{machine_id} filter cleaned/reset"

        return False, f"Unsupported command {cmd} for {machine_id}"

    def step(self) -> SimulationSnapshot:
        dt_s = self.clock.step()
        if dt_s <= 0.0:
            return self.snapshot()

        t = self.clock.sim_time_s
        self.graph.reset_flows()

        # 1-2. Actuators & Faults
        m101 = self._get_pump("M-101")
        m102 = self.machines["M-102"]
        m103 = self._get_tank("M-103")
        m201 = self._get_tank("M-201")
        m202 = self.machines["M-202"]
        m203 = self.machines["M-203"]
        m204 = self.machines["M-204"]
        m205 = self.machines["M-205"]
        m301 = self.machines["M-301"]
        m302 = self._get_tank("M-302")
        m401 = self.machines["M-401"]
        m402 = self.machines["M-402"]
        m501 = self.machines["M-501"]
        m502 = self._get_pump("M-502")
        m503 = self.machines["M-503"]

        assert isinstance(m102, MilkFilter)
        assert isinstance(m202, PlateHeatExchanger)
        assert isinstance(m203, Homogenizer)
        assert isinstance(m204, HoldingTube)
        assert isinstance(m205, DiversionValve)
        assert isinstance(m301, CoolingUnit)
        assert isinstance(m401, FillingMachine)
        assert isinstance(m402, PackagingMachine)
        assert isinstance(m501, CIPTank)
        assert isinstance(m503, CIPReturnUnit)

        m101.step_actuator(dt_s, self.faults.has_fault("M-101", FaultType.PUMP_TRIP, t))
        m502.step_actuator(dt_s, self.faults.has_fault("M-502", FaultType.PUMP_TRIP, t))

        # 3-5. Z01 Reception flow
        inlet_cap = self.config.simulation.raw_milk_inlet_flow_l_min
        inlet_temp = self.config.simulation.raw_milk_inlet_temp_c
        filter_restriction = max(0.05, 1.0 - (m102.loading_pct / 105.0))
        q_101 = m101.compute_flow(restriction_factor=filter_restriction, available_inlet_l_min=inlet_cap)
        self.graph.set_edge_flow("R-01", q_101)
        self.graph.set_edge_flow("R-02", q_101)

        q_102 = m102.step(q_101, dt_s, self.faults.has_fault("M-102", FaultType.FILTER_BLOCKAGE, t))
        self.graph.set_edge_flow("R-03", q_102)

        # Demand from Z02 balance tank into processing
        proc_demand = 150.0 if (m201.level_pct > 5.0 and not self.cip_active) else 0.0
        z01_out_req = 160.0 if (m103.level_pct > 10.0 and m201.level_pct < 80.0 and not self.cip_active) else 0.0
        q_103_out = m103.step(q_102, inlet_temp, z01_out_req, dt_s)
        self.graph.set_edge_flow("R-04", q_103_out)

        # 6-7. Z02 Processing
        # Diversion return flow from previous tick's valve state adds to M-201
        divert_return = getattr(self, "_last_divert_flow", 0.0)
        q_201_out = m201.step(q_103_out + divert_return, m103.temp_c, proc_demand, dt_s)
        self.graph.set_edge_flow("R-05", q_201_out)

        t_202_out = m202.step(
            q_201_out,
            m201.temp_c,
            dt_s,
            self.faults.has_fault("M-202", FaultType.HEATING_LOSS, t),
        )
        self.graph.set_edge_flow("R-06", q_201_out)

        q_203 = m203.step(q_201_out, dt_s)
        self.graph.set_edge_flow("R-07", q_203)

        t_204_out, res_time = m204.step(q_203, t_202_out, dt_s)
        self.graph.set_edge_flow("R-08", q_203)

        recipe = self.config.recipes.get("pasteurization_standard", {})
        min_temp = float(recipe.get("min_divert_temp_c", 72.0))
        min_res = float(recipe.get("min_residence_time_s", 15.0))
        recipe_ok = (t_204_out >= min_temp) and (res_time >= min_res or q_203 <= 0.1)

        diverted = m205.step(
            recipe_ok,
            dt_s,
            self.faults.has_fault("M-205", FaultType.VALVE_STUCK, t),
        )
        if diverted:
            q_to_cooling = 0.0
            self._last_divert_flow = q_203
            self.graph.set_edge_flow("R-10", q_203)
        else:
            q_to_cooling = q_203
            self._last_divert_flow = 0.0
            self.graph.set_edge_flow("R-09", q_to_cooling)

        # 8. Z03 Cooling & Storage
        t_301_out = m301.step(
            q_to_cooling,
            t_204_out,
            dt_s,
            self.faults.has_fault("M-301", FaultType.COOLING_LOSS, t),
        )
        self.graph.set_edge_flow("R-11", q_to_cooling)

        fill_demand = 120.0 if (m302.level_pct > 5.0 and m401.command_run and not self.faults.has_fault("M-402", FaultType.PACKAGING_JAM, t)) else 0.0
        q_302_out = m302.step(q_to_cooling, t_301_out, fill_demand, dt_s)
        self.graph.set_edge_flow("R-12", q_302_out)

        # 9. Z04 Packaging
        jam = self.faults.has_fault("M-402", FaultType.PACKAGING_JAM, t)
        q_401, new_bottles = m401.step(q_302_out, dt_s, jam)
        self.graph.set_edge_flow("R-13", q_401)
        m402.step(new_bottles, jam)

        # 10. Z05 CIP Circuit
        q_502 = m502.compute_flow(available_inlet_l_min=m501.volume_l / max(0.01, dt_s / 60.0)) if self.cip_active else m502.compute_flow(0.0)
        q_503_ret = m503.step(
            q_502,
            m501.temp_c,
            self.faults.has_fault("M-503", FaultType.CIP_RETURN_FAULT, t),
            self.cip_phase,
        )
        m501.step(q_503_ret, m503.return_temp_c, q_502, dt_s)
        if self.cip_active:
            self.graph.set_edge_flow("R-CIP-01", q_502)
            self.graph.set_edge_flow("R-CIP-02", q_502)
            self.graph.set_edge_flow("R-CIP-03", q_503_ret)
            phases = self.config.recipes.get("cip_standard", {}).get("phases", [])
            self.cip_phase_elapsed_s += dt_s
            acc = 0.0
            current_phase = "COMPLETE"
            for ph in phases:
                dur = float(ph.get("duration_s", 30))
                if self.cip_phase_elapsed_s < acc + dur:
                    current_phase = str(ph.get("name", "WASH"))
                    m501.temp_c += min(1.0, dt_s * 0.2) * (float(ph.get("target_temp_c", 70.0)) - m501.temp_c)
                    break
                acc += dur
            self.cip_phase = current_phase
        else:
            self.cip_phase = "IDLE"
            self.cip_phase_elapsed_s = 0.0

        return self.snapshot()

    def snapshot(self) -> SimulationSnapshot:
        t = self.clock.sim_time_s
        machines_dict: dict[str, dict[str, Any]] = {}
        for mid, m in self.machines.items():
            d = m.to_dict()
            # Apply SENSOR_STUCK fault if active on this machine
            if self.faults.has_fault(mid, FaultType.SENSOR_STUCK, t):
                for k, v in list(d["metrics"].items()):
                    key = (mid, k)
                    if key not in self._sensor_stuck_cache:
                        self._sensor_stuck_cache[key] = v
                    d["metrics"][k] = self._sensor_stuck_cache[key]
            else:
                # Clear stuck cache for this machine
                for key in [k for k in self._sensor_stuck_cache if k[0] == mid]:
                    del self._sensor_stuck_cache[key]
            machines_dict[mid] = d

        return SimulationSnapshot(
            tick_count=self.clock.tick_count,
            sim_time_s=round(self.clock.sim_time_s, 3),
            sim_timestamp=self.clock.current_sim_timestamp(),
            paused=self.clock.paused,
            speed=self.clock.speed,
            machines=machines_dict,
            routes={eid: round(e.flow_l_min, 2) for eid, e in self.graph.edges.items()},
            active_faults=[
                {
                    "id": f.id,
                    "fault_type": f.fault_type.value,
                    "target_machine_id": f.target_machine_id,
                    "start_sim_s": f.start_sim_s,
                    "duration_s": f.duration_s,
                }
                for f in self.faults.list_active(t)
            ],
            cip_active=self.cip_active,
            cip_phase=self.cip_phase,
            cip_phase_elapsed_s=round(self.cip_phase_elapsed_s, 1),
        )

    def reset(self) -> SimulationSnapshot:
        self.__init__(self.config)
        return self.snapshot()
