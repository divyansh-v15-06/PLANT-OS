from __future__ import annotations

import json
import os
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlparse

from simulator.core.engine import PlantSimulator


class SimulatorService:
    def __init__(self, config_dir: str) -> None:
        self.sim = PlantSimulator.from_config_dir(config_dir)
        self.lock = threading.Lock()
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None

    def start_loop(self) -> None:
        def _loop() -> None:
            tick_s = self.sim.config.simulation.tick_ms / 1000.0
            while not self._stop_event.is_set():
                t0 = time.monotonic()
                with self.lock:
                    self.sim.step()
                elapsed = time.monotonic() - t0
                time.sleep(max(0.005, tick_s - elapsed))

        self._thread = threading.Thread(target=_loop, daemon=True)
        self._thread.start()

    def stop_loop(self) -> None:
        self._stop_event.set()
        if self._thread:
            self._thread.join(timeout=2.0)


def make_handler(service: SimulatorService):
    class Handler(BaseHTTPRequestHandler):
        def _send_json(self, status: int, payload: Any) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0:
                return {}
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))

        def log_message(self, format: str, *args: Any) -> None:
            return  # Keep stdout clean

        def do_GET(self) -> None:
            path = urlparse(self.path).path
            if path == "/health":
                self._send_json(HTTPStatus.OK, {"status": "ok"})
                return
            if path == "/snapshot":
                with service.lock:
                    snap = service.sim.snapshot()
                self._send_json(HTTPStatus.OK, snap.__dict__)
                return
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})

        def do_POST(self) -> None:
            path = urlparse(self.path).path
            body = self._read_json()
            with service.lock:
                if path == "/command":
                    ok, msg = service.sim.apply_command(
                        body.get("machine_id", ""),
                        body.get("command", ""),
                        body.get("parameters", {}),
                    )
                    self._send_json(HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST, {"ok": ok, "message": msg})
                    return
                if path == "/control/pause":
                    service.sim.clock.paused = True
                    self._send_json(HTTPStatus.OK, {"paused": True})
                    return
                if path == "/control/resume":
                    service.sim.clock.paused = False
                    self._send_json(HTTPStatus.OK, {"paused": False})
                    return
                if path == "/control/reset":
                    snap = service.sim.reset()
                    self._send_json(HTTPStatus.OK, snap.__dict__)
                    return
                if path == "/control/speed":
                    spd = service.sim.clock.set_speed(float(body.get("speed", 1.0)))
                    self._send_json(HTTPStatus.OK, {"speed": spd})
                    return
                if path == "/faults/inject":
                    flt = service.sim.faults.inject(
                        body["fault_type"],
                        body["target_machine_id"],
                        service.sim.clock.sim_time_s,
                        body.get("duration_s"),
                        body.get("parameters"),
                    )
                    self._send_json(HTTPStatus.CREATED, {"id": flt.id, "fault_type": flt.fault_type.value})
                    return
                if path.startswith("/faults/") and path.endswith("/clear"):
                    fid = path.split("/")[2]
                    ok = service.sim.faults.clear(fid)
                    self._send_json(HTTPStatus.OK if ok else HTTPStatus.NOT_FOUND, {"cleared": ok})
                    return
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})

    return Handler


def main() -> None:
    config_dir = os.environ.get("CONFIG_DIR", "/app/configs")
    port = int(os.environ.get("SIMULATOR_PORT", "8090"))
    service = SimulatorService(config_dir)
    service.start_loop()
    server = ThreadingHTTPServer(("0.0.0.0", port), make_handler(service))
    print(f"PLANT//OS Simulator listening on :{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        service.stop_loop()
        server.server_close()


if __name__ == "__main__":
    main()
