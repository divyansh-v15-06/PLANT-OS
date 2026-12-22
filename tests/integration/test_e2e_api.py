import json
import os
import time
import urllib.request

API_URL = os.environ.get("SCADA_API_URL", "http://localhost:8080")


def _req(path: str, method: str = "GET", body: dict | None = None, token: str | None = None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(f"{API_URL}{path}", data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=5) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> None:
    login = _req("/api/v1/auth/login", "POST", {"username": "engineer", "password": "engineer123!"})
    token = login["access_token"]
    assert login["user"]["role"] == "Engineer"

    machines = _req("/api/v1/machines", token=token)
    assert len(machines) == 15, f"Expected 15 machines, got {len(machines)}"

    plcs = _req("/api/v1/admin/plcs", token=token)
    assert len(plcs) == 5
    assert all(p["connected"] for p in plcs), f"Not all PLCs connected: {plcs}"

    cmd = _req(
        "/api/v1/commands",
        "POST",
        {"machine_id": "M-101", "command": "SET_SPEED", "parameters": {"rpm": 1350}, "reason": "E2E test", "idempotency_key": f"e2e-{time.time()}"},
        token=token,
    )
    assert cmd["status"] in {"ACCEPTED", "EXECUTING", "SUCCEEDED"}

    print("E2E verification passed: 15 machines, 5 connected PLCs, command accepted.")


if __name__ == "__main__":
    main()
