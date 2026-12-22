# PLANT//OS — Architecture & Build Checklist

> **Architecture:** Process-driven SCADA + 3D Digital Twin for a Dairy Processing Plant  
> **Invariants:** Simulator owns physics → Virtual PLCs own Modbus & interlocks → Go SCADA owns supervisory API, RBAC, alarms, historian & WebSockets → Next.js/Three.js is a pure view & command client.

---

## Chunk 1: Architecture Plan & Configuration (`docs/`, `configs/`)
- [x] `docs/SYSTEM_ARCHITECTURE.md` — concise architecture & data-flow specification
- [x] `configs/plant.yaml` — plant, zones (`Z01`–`Z05`), simulation defaults
- [x] `configs/machines/machines.yaml` — all 15 equipment units (`M-101` to `M-503`) with illustrative engineering parameters
- [x] `configs/routes/routes.yaml` — directed process graph (`PRODUCT`, `CIP`, `RETURN`)
- [x] `configs/plc/plcs.yaml` — 5 virtual PLCs (`PLC-01` to `PLC-05`) & full register maps
- [x] `configs/tags/tags.yaml` — complete tag catalogue (`PLANT.<ZONE>.<MACHINE>.<SUBSYSTEM>.<PARAM>`)
- [x] `configs/alarms/alarms.yaml` — deterministic alarm rules with hysteresis
- [x] `configs/recipes/recipes.yaml` — dairy pasteurization & CIP phase recipes

## Chunk 2: Python Process Simulator (`simulator/`)
- [x] `simulator/pyproject.toml` & virtual environment setup
- [x] `simulator/core/` — simulation clock, deterministic scheduler, config loader, snapshot & fault injection engine
- [x] `simulator/process/` — directed process graph & routing solver
- [x] `simulator/equipment/` — models for all 15 units (tanks, pumps, filter, PHE, homogenizer, holding tube, diversion valve, cooling, filler, packaging, CIP)
- [x] `simulator/api.py` — internal HTTP/JSON control & state interface for Virtual PLCs
- [x] `simulator/tests/` — unit & process tests (mass balance, thermal, residence time, faults, determinism) passing `pytest`

## Chunk 3: Virtual PLCs & Modbus TCP (`virtual-plc/`)
- [x] `virtual-plc/` — 5 Modbus TCP server endpoints (`5021`–`5025`)
- [x] Register codec (`uint16`, `int16`, `bool`, scaling/offset)
- [x] Local control logic, command validation & safety/process interlocks
- [x] Integration tests for Modbus read/write, scaling & interlocks passing `pytest`

## Chunk 4: PostgreSQL & Go SCADA Backend (`database/`, `apps/scada-api/`)
- [x] `database/migrations/001_init.sql`
- [x] `apps/scada-api/` — Go module, config loader, structured logging
- [x] Auth & RBAC (`Admin`, `Engineer`, `Operator` with Argon2id + JWT)
- [x] Modbus client manager & command lifecycle (`PENDING` → `SUCCEEDED`/`FAILED`)
- [x] Alarm engine (hysteresis, acknowledge, shelve, clear), Event & Audit logger, Historian
- [x] REST API (`/api/v1/*`) & WebSocket hub (`/ws/v1/plant`)
- [x] Go unit tests (`go test ./...`) passing

## Chunk 5: Aesthetic Next.js + Three.js Frontend (`apps/web/`)
- [x] Next.js App Router + TypeScript + Tailwind CSS dark industrial SCADA theme
- [x] Shared API client, WebSocket live store, Auth context
- [x] 3D Digital Twin (`React Three Fiber` + `Drei`): 5 zones, 15 equipment models, animated pipes, status beacons, camera presets, selection drawer
- [x] Interactive SVG Process HMI (P&ID) with live tags & route highlighting
- [x] Screens: Login, Plant Overview, 3D Twin, Process HMI, Machine Detail, Alarm Console, Historian, Production/OEE, Fault Lab, Events & Audit
- [x] Type-check & production build (`npm run build`) passing

## Chunk 6: Docker Compose & Final Verification (`docker/`, `docker-compose.yml`)
- [x] `docker-compose.yml` with isolated internal network (no public Modbus/DB ports)
- [x] Dockerfiles for `simulator`, `virtual-plc`, `scada-api`, `web`
- [x] `.env.example` & startup verification
- [x] All tests passing & `todo.md` 100% ticked
