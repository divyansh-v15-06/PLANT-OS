from pathlib import Path
from simulator.core.engine import PlantSimulator
from simulator.core.faults import FaultType

CONFIG_DIR = str(Path(__file__).resolve().parents[2] / "configs")


def test_registry_has_all_15_machines() -> None:
    sim = PlantSimulator.from_config_dir(CONFIG_DIR)
    assert len(sim.machines) == 15
    for expected in [
        "M-101", "M-102", "M-103",
        "M-201", "M-202", "M-203", "M-204", "M-205",
        "M-301", "M-302",
        "M-401", "M-402",
        "M-501", "M-502", "M-503",
    ]:
        assert expected in sim.machines


def test_deterministic_replay() -> None:
    s1 = PlantSimulator.from_config_dir(CONFIG_DIR)
    s2 = PlantSimulator.from_config_dir(CONFIG_DIR)
    for _ in range(50):
        snap1 = s1.step()
        snap2 = s2.step()
    assert snap1.sim_time_s == snap2.sim_time_s
    assert snap1.machines["M-103"]["metrics"] == snap2.machines["M-103"]["metrics"]
    assert snap1.machines["M-401"]["metrics"] == snap2.machines["M-401"]["metrics"]


def test_tank_mass_balance_and_clamping() -> None:
    sim = PlantSimulator.from_config_dir(CONFIG_DIR)
    initial_vol = sim.machines["M-103"].metrics.get("volume_l", 4500.0)
    # Stop M-101, tank should drain into M-201 without going negative
    sim.apply_command("M-101", "STOP")
    for _ in range(100):
        snap = sim.step()
    vol = snap.machines["M-103"]["metrics"]["volume_l"]
    assert 0.0 <= vol <= 10000.0
    assert vol < initial_vol


def test_filter_blockage_fault_increases_dp_and_reduces_flow() -> None:
    sim = PlantSimulator.from_config_dir(CONFIG_DIR)
    for _ in range(20):
        base = sim.step()
    base_dp = base.machines["M-102"]["metrics"]["diff_pressure_bar"]
    base_flow = base.machines["M-102"]["metrics"]["flow_l_min"]

    sim.faults.inject(FaultType.FILTER_BLOCKAGE, "M-102", sim.clock.sim_time_s)
    for _ in range(30):
        faulted = sim.step()
    assert faulted.machines["M-102"]["metrics"]["diff_pressure_bar"] > base_dp
    assert faulted.machines["M-102"]["metrics"]["flow_l_min"] < base_flow


def test_heating_loss_triggers_diversion_valve() -> None:
    sim = PlantSimulator.from_config_dir(CONFIG_DIR)
    for _ in range(20):
        sim.step()
    sim.faults.inject(FaultType.HEATING_LOSS, "M-202", sim.clock.sim_time_s)
    for _ in range(120):
        snap = sim.step()
    assert snap.machines["M-204"]["metrics"]["outlet_temp_c"] < 72.0
    assert snap.machines["M-205"]["metrics"]["diverted"] == 1.0
    assert snap.routes["R-10"] > 0.0
    assert snap.routes["R-09"] == 0.0


def test_cip_and_product_interlock() -> None:
    sim = PlantSimulator.from_config_dir(CONFIG_DIR)
    ok, _ = sim.apply_command("M-502", "START")
    assert not ok
    ok_stop, _ = sim.apply_command("M-101", "STOP")
    assert ok_stop
    ok_cip, _ = sim.apply_command("M-502", "START")
    assert ok_cip
    snap = sim.step()
    assert snap.cip_active is True
