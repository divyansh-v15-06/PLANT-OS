from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any
import yaml


@dataclass(frozen=True)
class TagMapping:
    id: str
    name: str
    machine_id: str
    logical_type: str
    unit: str
    read_only: bool
    min_value: float
    max_value: float
    plc_id: str
    table: str  # coil, discrete_input, holding_register, input_register
    address: int
    encoding: str  # bool, uint16, int16
    scale: float
    offset: float


@dataclass(frozen=True)
class PLCConfig:
    id: str
    name: str
    zone_id: str
    host: str
    port: int
    unit_id: int


def encode_register(value: float, encoding: str, scale: float, offset: float) -> int:
    if encoding == "bool":
        return 1 if value >= 0.5 else 0
    raw = round((float(value) - offset) / scale) if scale != 0 else round(float(value))
    if encoding == "uint16":
        return max(0, min(65535, raw))
    if encoding == "int16":
        clamped = max(-32768, min(32767, raw))
        return clamped & 0xFFFF
    raise ValueError(f"Unsupported encoding: {encoding}")


def decode_register(raw: int, encoding: str, scale: float, offset: float) -> float:
    if encoding == "bool":
        return 1.0 if raw else 0.0
    if encoding == "int16":
        signed = raw - 65536 if raw >= 32768 else raw
        return signed * scale + offset
    if encoding == "uint16":
        return raw * scale + offset
    raise ValueError(f"Unsupported encoding: {encoding}")


def load_plc_configs(config_dir: str | Path) -> tuple[dict[str, PLCConfig], dict[str, list[TagMapping]]]:
    root = Path(config_dir)
    with (root / "plc" / "plcs.yaml").open("r", encoding="utf-8") as f:
        plcs_raw = yaml.safe_load(f)["plcs"]
    with (root / "tags" / "tags.yaml").open("r", encoding="utf-8") as f:
        tags_raw = yaml.safe_load(f)["tags"]

    plcs = {p["id"]: PLCConfig(**p) for p in plcs_raw}
    tags_by_plc: dict[str, list[TagMapping]] = {pid: [] for pid in plcs}

    for t in tags_raw:
        m = t["modbus"]
        tm = TagMapping(
            id=t["id"],
            name=t["name"],
            machine_id=t["machine_id"],
            logical_type=t["logical_type"],
            unit=t["unit"],
            read_only=bool(t["read_only"]),
            min_value=float(t["min_value"]),
            max_value=float(t["max_value"]),
            plc_id=m["plc_id"],
            table=m["table"],
            address=int(m["address"]),
            encoding=m["encoding"],
            scale=float(m.get("scale", 1.0)),
            offset=float(m.get("offset", 0.0)),
        )
        tags_by_plc[tm.plc_id].append(tm)

    return plcs, tags_by_plc
