import asyncio
from pathlib import Path
import sys

# Allow importing virtual-plc package (hyphenated directory)
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

import importlib.util

def _import_from(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod

codec = _import_from(ROOT / "virtual-plc" / "registers" / "codec.py", "registers.codec")
sys.modules["registers"] = type(sys)("registers")
sys.modules["registers.codec"] = codec
server_mod = _import_from(ROOT / "virtual-plc" / "runtime" / "server.py", "virtual_plc_server")

from pymodbus.client import AsyncModbusTcpClient

CONFIG_DIR = ROOT / "configs"


def test_register_codec_scaling_and_signed() -> None:
    raw = codec.encode_register(73.5, "int16", 0.1, 0.0)
    assert raw == 735
    assert abs(codec.decode_register(raw, "int16", 0.1, 0.0) - 73.5) < 1e-6

    neg = codec.encode_register(-4.2, "int16", 0.1, 0.0)
    assert abs(codec.decode_register(neg, "int16", 0.1, 0.0) - (-4.2)) < 1e-6


def test_plc_modbus_read_and_write() -> None:
    async def _run() -> None:
        plcs, tags_by_plc = codec.load_plc_configs(CONFIG_DIR)
        plc1_cfg = plcs["PLC-01"]
        # Use ephemeral high port for test isolation
        test_cfg = codec.PLCConfig(
            id=plc1_cfg.id,
            name=plc1_cfg.name,
            zone_id=plc1_cfg.zone_id,
            host="127.0.0.1",
            port=15021,
            unit_id=plc1_cfg.unit_id,
        )
        inst = server_mod.VirtualPLCInstance(test_cfg, tags_by_plc["PLC-01"], "http://127.0.0.1:8090")
        srv = inst.create_server("127.0.0.1")
        await inst.update_from_snapshot({
            "machines": {
                "M-101": {"state": "RUNNING", "command_run": True, "faulted": False, "metrics": {"flow_l_min": 160.0, "pressure_bar": 1.6}},
                "M-102": {"state": "RUNNING", "metrics": {"diff_pressure_bar": 0.2, "loading_pct": 10.0}},
                "M-103": {"state": "RUNNING", "metrics": {"level_pct": 45.0, "temp_c": 4.5, "volume_l": 4500.0}},
            }
        })

        srv_task = asyncio.create_task(srv.serve_forever())
        await asyncio.sleep(0.2)
        try:
            client = AsyncModbusTcpClient("127.0.0.1", port=15021)
            await client.connect()
            rr = await client.read_holding_registers(address=5, count=2, device_id=1)
            assert not rr.isError()
            level = codec.decode_register(rr.registers[0], "uint16", 0.1, 0.0)
            temp = codec.decode_register(rr.registers[1], "int16", 0.1, 0.0)
            assert abs(level - 45.0) < 0.2
            assert abs(temp - 4.5) < 0.2

            wr = await client.write_coil(address=0, value=False, device_id=1)
            assert not wr.isError()
            cmds = await inst.poll_writable_commands()
            assert len(cmds) == 1
            assert cmds[0]["machine_id"] == "M-101"
            assert cmds[0]["command"] == "STOP"
            client.close()
        finally:
            srv_task.cancel()
            try:
                await srv_task
            except asyncio.CancelledError:
                pass

    asyncio.run(_run())
