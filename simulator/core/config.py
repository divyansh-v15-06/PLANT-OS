from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
import yaml


@dataclass(frozen=True)
class SimulationSettings:
    tick_ms: int = 100
    plc_scan_ms: int = 100
    telemetry_publish_ms: int = 500
    historian_sample_ms: int = 1000
    default_speed: float = 1.0
    min_speed: float = 0.5
    max_speed: float = 10.0
    seed: int = 42
    raw_milk_inlet_flow_l_min: float = 180.0
    raw_milk_inlet_temp_c: float = 4.5
    ambient_temp_c: float = 22.0


@dataclass(frozen=True)
class ZoneConfig:
    id: str
    name: str
    description: str
    plc_id: str


@dataclass(frozen=True)
class MachineConfig:
    id: str
    name: str
    zone_id: str
    plc_id: str
    type: str
    params: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class RouteConfig:
    id: str
    source: str
    destination: str
    nominal_capacity_l_min: float
    route_type: str
    enabled: bool = True


@dataclass(frozen=True)
class PlantConfig:
    plant_id: str
    plant_name: str
    simulation: SimulationSettings
    zones: dict[str, ZoneConfig]
    machines: dict[str, MachineConfig]
    routes: list[RouteConfig]
    recipes: dict[str, Any]


def _load_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        raise FileNotFoundError(f"Required config file not found: {path}")
    with path.open("r", encoding="utf-8") as f:
        data = yaml.safe_load(f)
    if not isinstance(data, dict):
        raise ValueError(f"Invalid YAML root mapping in {path}")
    return data


def load_plant_config(config_dir: str | Path) -> PlantConfig:
    root = Path(config_dir)
    plant_raw = _load_yaml(root / "plant.yaml")
    machines_raw = _load_yaml(root / "machines" / "machines.yaml")
    routes_raw = _load_yaml(root / "routes" / "routes.yaml")
    recipes_raw = _load_yaml(root / "recipes" / "recipes.yaml")

    plant_info = plant_raw.get("plant", {})
    sim_raw = plant_info.get("simulation", {})
    simulation = SimulationSettings(**sim_raw)

    zones: dict[str, ZoneConfig] = {}
    for z in plant_raw.get("zones", []):
        zc = ZoneConfig(**z)
        zones[zc.id] = zc

    machines: dict[str, MachineConfig] = {}
    for m in machines_raw.get("machines", []):
        mc = MachineConfig(**m)
        if mc.zone_id not in zones:
            raise ValueError(f"Machine {mc.id} references unknown zone {mc.zone_id}")
        machines[mc.id] = mc

    if len(machines) != 15:
        raise ValueError(f"Expected 15 primary equipment units, found {len(machines)}")

    routes: list[RouteConfig] = []
    for r in routes_raw.get("routes", []):
        rc = RouteConfig(**r)
        if rc.route_type not in {"PRODUCT", "CIP", "RETURN"}:
            raise ValueError(f"Invalid route_type {rc.route_type} on {rc.id}")
        routes.append(rc)

    return PlantConfig(
        plant_id=plant_info["id"],
        plant_name=plant_info["name"],
        simulation=simulation,
        zones=zones,
        machines=machines,
        routes=routes,
        recipes=recipes_raw.get("recipes", {}),
    )
