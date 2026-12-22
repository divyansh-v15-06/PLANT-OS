from __future__ import annotations

import asyncio
import json
import os
import urllib.request
from typing import Any

from pymodbus.server import ModbusTcpServer
from pymodbus.simulator import DataType, SimData, SimDevice

import sys
from pathlib import Path

_PLC_ROOT = str(Path(__file__).resolve().parents[1])
if _PLC_ROOT not in sys.path:
    sys.path.insert(0, _PLC_ROOT)

from registers.codec import (
    PLCConfig,
    TagMapping,
    decode_register,
    encode_register,
    load_plc_configs,
)

# Maps tag names to simulator metric extraction
TAG_METRIC_MAP: dict[str, tuple[str, str]] = {
    "PLANT.Z01.M101.PUMP.RUNNING": ("M-101", "state_running"),
    "PLANT.Z01.M101.PUMP.FAULT": ("M-101", "faulted"),
    "PLANT.Z01.M101.PUMP.FLOW": ("M-101", "flow_l_min"),
    "PLANT.Z01.M101.PUMP.PRESSURE": ("M-101", "pressure_bar"),
    "PLANT.Z01.M102.FILTER.DIFF_PRESSURE": ("M-102", "diff_pressure_bar"),
    "PLANT.Z01.M102.FILTER.LOADING": ("M-102", "loading_pct"),
    "PLANT.Z01.M103.TANK.LEVEL": ("M-103", "level_pct"),
    "PLANT.Z01.M103.TANK.TEMPERATURE": ("M-103", "temp_c"),
    "PLANT.Z01.M103.TANK.VOLUME": ("M-103", "volume_l"),
    "PLANT.Z02.M201.TANK.LEVEL": ("M-201", "level_pct"),
    "PLANT.Z02.M202.HEATER.OUTLET_TEMP": ("M-202", "outlet_temp_c"),
    "PLANT.Z02.M203.HOMOGENIZER.RUNNING": ("M-203", "state_running"),
    "PLANT.Z02.M203.HOMOGENIZER.PRESSURE": ("M-203", "pressure_bar"),
    "PLANT.Z02.M204.HOLDING.OUTLET_TEMP": ("M-204", "outlet_temp_c"),
    "PLANT.Z02.M204.HOLDING.RESIDENCE_TIME": ("M-204", "residence_time_s"),
    "PLANT.Z02.M205.VALVE.POSITION": ("M-205", "actual_pos_pct"),
    "PLANT.Z02.M205.VALVE.DIVERTED": ("M-205", "diverted"),
    "PLANT.Z03.M301.COOLER.OUTLET_TEMP": ("M-301", "outlet_temp_c"),
    "PLANT.Z03.M302.TANK.LEVEL": ("M-302", "level_pct"),
    "PLANT.Z03.M302.TANK.TEMPERATURE": ("M-302", "temp_c"),
    "PLANT.Z04.M401.FILLER.RUNNING": ("M-401", "state_running"),
    "PLANT.Z04.M401.FILLER.OUTPUT_COUNT": ("M-401", "total_count"),
    "PLANT.Z04.M401.FILLER.REJECT_COUNT": ("M-401", "reject_count"),
    "PLANT.Z04.M402.PACKAGER.COMPLETED_COUNT": ("M-402", "completed_cases"),
    "PLANT.Z04.M402.PACKAGER.JAM": ("M-402", "jammed"),
    "PLANT.Z05.M501.CIP.LEVEL": ("M-501", "level_pct"),
    "PLANT.Z05.M501.CIP.TEMPERATURE": ("M-501", "temp_c"),
    "PLANT.Z05.M502.CIP_PUMP.RUNNING": ("M-502", "state_running"),
    "PLANT.Z05.M502.CIP_PUMP.FLOW": ("M-502", "flow_l_min"),
    "PLANT.Z05.M503.CIP_RETURN.TEMPERATURE": ("M-503", "return_temp_c"),
}

TABLE_CODE = {
    "discrete_input": 2,
    "coil": 1,
    "input_register": 4,
    "holding_register": 3,
}


class VirtualPLCInstance:
    def __init__(self, config: PLCConfig, tags: list[TagMapping], simulator_url: str) -> None:
        self.config = config
        self.tags = tags
        self.simulator_url = simulator_url
        self.device = SimDevice(
            id=0,
            simdata=(
                [SimData(0, values=[False] * 64, datatype=DataType.BITS)],
                [SimData(0, values=[False] * 64, datatype=DataType.BITS)],
                [SimData(0, values=[0] * 64, datatype=DataType.REGISTERS)],
                [SimData(0, values=[0] * 64, datatype=DataType.REGISTERS)],
            ),
        )
        self.server: ModbusTcpServer | None = None
        self._last_written: dict[str, int] = {}

    def create_server(self, host: str = "0.0.0.0") -> ModbusTcpServer:
        self.server = ModbusTcpServer(context=self.device, address=(host, self.config.port))
        return self.server

    @property
    def core(self):
        assert self.server is not None, "ModbusTcpServer not created yet"
        return self.server.context

    async def update_from_snapshot(self, snapshot: dict[str, Any]) -> None:
        machines = snapshot.get("machines", {})
        uid = 0
        # Set PLC health discrete input 0 = 1
        await self.core.async_setValues(uid, 2, 0, [1])

        for tag in self.tags:
            if not tag.read_only:
                m = machines.get(tag.machine_id, {})
                if tag.table == "coil" and tag.name.endswith("START_CMD"):
                    val = 1 if m.get("command_run") else 0
                    if tag.name not in self._last_written:
                        self._last_written[tag.name] = val
                        await self.core.async_setValues(uid, 1, tag.address, [val])
                continue

            if tag.name == "PLANT.Z01.PLC01.COMM.HEALTH":
                await self.core.async_setValues(uid, TABLE_CODE[tag.table], tag.address, [1])
                continue

            mapping = TAG_METRIC_MAP.get(tag.name)
            if not mapping:
                continue
            mid, metric = mapping
            m = machines.get(mid, {})
            if metric == "state_running":
                val = 1.0 if m.get("state") == "RUNNING" else 0.0
            elif metric == "faulted":
                val = 1.0 if m.get("faulted") else 0.0
            else:
                val = float(m.get("metrics", {}).get(metric, 0.0))

            encoded = encode_register(val, tag.encoding, tag.scale, tag.offset)
            await self.core.async_setValues(uid, TABLE_CODE[tag.table], tag.address, [encoded])

    async def poll_writable_commands(self) -> list[dict[str, Any]]:
        commands: list[dict[str, Any]] = []
        uid = 0
        for tag in self.tags:
            if tag.read_only:
                continue
            fc = TABLE_CODE[tag.table]
            vals = await self.core.async_getValues(uid, fc, tag.address, count=1)
            raw = int(vals[0])
            prev = self._last_written.get(tag.name)
            if prev is None:
                self._last_written[tag.name] = raw
                continue
            if raw != prev:
                self._last_written[tag.name] = raw
                val = decode_register(raw, tag.encoding, tag.scale, tag.offset)
                if tag.name.endswith("START_CMD"):
                    commands.append({
                        "machine_id": tag.machine_id,
                        "command": "START" if val >= 0.5 else "STOP",
                        "parameters": {},
                    })
                elif tag.name.endswith("SPEED_SP"):
                    commands.append({
                        "machine_id": tag.machine_id,
                        "command": "SET_SPEED",
                        "parameters": {"rpm": val},
                    })
                elif tag.name.endswith("TEMP_SP"):
                    commands.append({
                        "machine_id": tag.machine_id,
                        "command": "SET_TEMP",
                        "parameters": {"temp_c": val},
                    })
        return commands


def _http_get_json(url: str) -> dict[str, Any]:
    with urllib.request.urlopen(url, timeout=1.5) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _http_post_json(url: str, payload: dict[str, Any]) -> dict[str, Any]:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=1.5) as resp:
        return json.loads(resp.read().decode("utf-8"))


async def run_all_plcs(config_dir: str, simulator_url: str) -> None:
    plcs, tags_by_plc = load_plc_configs(config_dir)
    instances = {
        pid: VirtualPLCInstance(cfg, tags_by_plc[pid], simulator_url)
        for pid, cfg in plcs.items()
    }

    async def sync_loop() -> None:
        while True:
            try:
                snap = await asyncio.to_thread(_http_get_json, f"{simulator_url}/snapshot")
                for inst in instances.values():
                    await inst.update_from_snapshot(snap)
                    for cmd in await inst.poll_writable_commands():
                        try:
                            await asyncio.to_thread(_http_post_json, f"{simulator_url}/command", cmd)
                        except Exception as exc:
                            print(f"[{inst.config.id}] command rejected: {exc}", flush=True)
            except Exception:
                pass
            await asyncio.sleep(0.1)

    servers = [
        inst.create_server("0.0.0.0").serve_forever()
        for inst in instances.values()
    ]
    print(f"Starting {len(instances)} Virtual PLCs on ports {[c.port for c in plcs.values()]}", flush=True)
    await asyncio.gather(sync_loop(), *servers)


def main() -> None:
    config_dir = os.environ.get("CONFIG_DIR", "/app/configs")
    simulator_url = os.environ.get("SIMULATOR_URL", "http://simulator:8090")
    asyncio.run(run_all_plcs(config_dir, simulator_url))


if __name__ == "__main__":
    main()
