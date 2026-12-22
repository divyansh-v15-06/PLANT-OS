# PLANT//OS
## Software-Only SCADA Platform and 3D Digital Twin for a Dairy Processing Plant

> **Project status:** Engineering specification / pre-implementation  
> **Scope:** Complete simulated dairy processing facility  
> **Stack:** Go supervisory backend + Python process simulator and virtual PLCs + Next.js/Three.js frontend + PostgreSQL + Docker Compose  
> **Industrial protocol:** Modbus TCP  
> **Important:** PLANT//OS is a software simulation and educational engineering platform. It is not certified for live plant control, food-safety validation, or safety-instrumented functions.

---

## 1. Mission

Build a coherent, process-driven SCADA platform that simulates a complete dairy processing facility from raw-milk reception through processing, cooling, storage, packaging, and cleaning-in-place (CIP).

The product must not be a dashboard displaying unrelated random values. A process model must produce physically coherent values. Virtual PLCs expose process and control registers. The Go SCADA backend supervises the virtual PLCs, stores telemetry, manages alarms and commands, and publishes live updates. The 3D digital twin renders the same state that the backend reports.

### Core product outcomes

1. A complete virtual factory with 15 primary equipment units.
2. Five virtual PLC endpoints communicating over Modbus TCP.
3. A deterministic, configurable process simulator.
4. SCADA telemetry, alarm, event, command, historian, and audit services.
5. A 3D interactive factory using Three.js / React Three Fiber.
6. Operator, engineer, and administrator roles.
7. Fault injection and recovery demonstrations.
8. A reproducible Docker Compose environment.
9. Tests proving that process behavior and UI state remain consistent.

### Non-goals for the first release

- Connecting to physical PLCs, sensors, actuators, or production networks.
- Controlling a real dairy plant.
- Certifying pasteurization or food-safety processes.
- Implementing a safety instrumented system (SIS), emergency shutdown system, or safety-rated interlocks.
- Cloud multi-tenancy, Kubernetes, or enterprise high availability.
- Machine-learning-based predictive maintenance as a prerequisite for the MVP.

---

## 2. Product principles and invariants

These rules are architectural constraints. Do not violate them to make a demo easier.

1. **One process truth:** the simulator owns physical process state.
2. **One control boundary:** virtual PLCs own local control logic and interlocks.
3. **One supervisory boundary:** Go owns supervisory APIs, authorization, alarms, commands, historian ingestion, and event distribution.
4. **Frontend is not a controller:** the browser never connects directly to Modbus.
5. **3D is a view:** Three.js visualizes authoritative backend state; it does not independently simulate machine behavior.
6. **No random independent telemetry:** every process reading must derive from the process model, a configured sensor model, or an explicitly injected fault.
7. **Command accepted is not command completed:** report success only after feedback confirms the requested state.
8. **Quality is first-class:** every measurement has a quality state and timestamp.
9. **Auditable actions:** user commands, configuration changes, alarm acknowledgements, and fault injections must be traceable.
10. **Configuration over hardcoding:** machine, tag, alarm, recipe, and register definitions should be data-driven.
11. **Safe-by-design simulation:** no public Modbus ports; no arbitrary browser register writes; no claims that simulated interlocks are safety-certified.
12. **Physical parameters are not invented:** capacities, pump curves, heat-transfer coefficients, pipe dimensions, and recipes must be configurable and clearly marked as illustrative until validated.

---

## 3. Factory process and equipment inventory

### 3.1 Zones

| Zone | Name | Function |
|---|---|---|
| Z01 | Reception | Receive and transfer raw milk |
| Z02 | Processing | Balance, heat treatment simulation, homogenization, holding and diversion |
| Z03 | Cooling and storage | Cool and store processed milk |
| Z04 | Packaging | Fill, cap and package containers |
| Z05 | Utilities and CIP | Cleaning solution storage, circulation and return |

### 3.2 Equipment IDs

IDs are stable identifiers shared by configuration, simulator, PLC, database, API, tests, and 3D assets.

| ID | Equipment | Zone | Type |
|---|---|---|---|
| M-101 | Reception Transfer Pump | Z01 | Centrifugal pump |
| M-102 | Milk Filtration Unit | Z01 | Filter |
| M-103 | Raw Milk Storage Tank | Z01 | Storage tank |
| M-201 | Balance Tank | Z02 | Process tank |
| M-202 | Plate Heat Exchanger | Z02 | Thermal equipment |
| M-203 | Homogenizer | Z02 | Processing machine |
| M-204 | Holding Tube | Z02 | Process equipment |
| M-205 | Diversion Valve | Z02 | Control valve |
| M-301 | Cooling Unit | Z03 | Cooling system |
| M-302 | Processed Milk Storage Tank | Z03 | Storage tank |
| M-401 | Bottle Filling Machine | Z04 | Filling equipment |
| M-402 | Capping and Packaging Unit | Z04 | Packaging equipment |
| M-501 | CIP Solution Tank | Z05 | Tank |
| M-502 | CIP Circulation Pump | Z05 | Pump |
| M-503 | CIP Return Unit | Z05 | Return system |

Auxiliary instruments (flow, temperature, pressure and level transmitters), motors, drives, and valves are components of equipment and do not count as additional primary machines.

### 3.3 Process topology

The initial conceptual product route is:

```text
Raw milk inlet
  -> M-101 Reception Transfer Pump
  -> M-102 Milk Filtration Unit
  -> M-103 Raw Milk Storage Tank
  -> M-201 Balance Tank
  -> M-202 Plate Heat Exchanger
  -> M-203 Homogenizer
  -> M-204 Holding Tube
  -> M-205 Diversion Valve
       |-- accepted route -> M-301 Cooling Unit
       |                    -> M-302 Processed Milk Storage Tank
       |                    -> M-401 Bottle Filling Machine
       |                    -> M-402 Capping and Packaging Unit
       |                    -> Finished product
       |
       `-- diversion route -> configured return destination
```

**Process-engineering note:** this topology is a software modelling baseline, not a validated dairy process design. The exact order of homogenization, heating, holding, regeneration, cooling, and diversion must be confirmed by the project supervisor / appropriate process reference. Keep routing configurable so that the process topology can be corrected without rewriting equipment classes.

The CIP circuit is separate from the product circuit:

```text
M-501 CIP Solution Tank
  -> M-502 CIP Circulation Pump
  -> configured equipment cleaning path
  -> M-503 CIP Return Unit
  -> M-501 CIP Solution Tank
```

The product and CIP circuits must never be simultaneously treated as the same fluid path. CIP routing and equipment participation must be explicitly configured.

---

## 4. High-level architecture

```text
                    Browser
        +--------------------------------+
        | Next.js + React + Three.js     |
        | HMI / 3D Digital Twin / Trends |
        +---------------+----------------+
                        |
                  HTTPS REST
                  WebSocket
                        |
        +---------------v----------------+
        |          Go SCADA API          |
        | Auth / RBAC / Commands         |
        | Telemetry / Alarms / Historian |
        | Events / Audit / WebSocket     |
        +---------------+----------------+
                        |
                  Modbus TCP
                        |
        +---------------v----------------+
        |       Virtual PLC Runtime      |
        | Register map / local logic    |
        | command validation / interlock|
        +---------------+----------------+
                        |
              Simulator interface
                        |
        +---------------v----------------+
        |       Python Simulator        |
        | Clock / process graph         |
        | Tanks / pumps / valves        |
        | Thermal / production / faults |
        +--------------------------------+

             Go SCADA API
                    |
                    v
              PostgreSQL
```

### 4.1 Runtime services

| Service | Technology | Owns |
|---|---|---|
| `web` | Next.js + TypeScript | HMI, 3D scene, user interaction |
| `scada-api` | Go | Supervisory API, command lifecycle, telemetry ingestion, alarms, historian, RBAC, audit |
| `simulator` | Python | Process physics, machine dynamics, simulation clock, process state |
| `virtual-plc` | Python | Modbus TCP endpoints, register maps, local control logic and interlocks |
| `postgres` | PostgreSQL | Persistent configuration and operational records |

Simulator and virtual PLC are separate logical modules. They may initially run in one Python container if necessary, but must have separate module boundaries and interfaces so they can be split into independent processes later.

### 4.2 Ownership rules

- Python simulator: authoritative physical process state.
- Virtual PLC: local control state, register exposure, command validation and configured interlocks.
- Go SCADA: supervisory control, authorization, API, alarm evaluation, telemetry persistence, event/audit records.
- Web frontend: display and user input only.
- PostgreSQL: durable records; it is not the real-time simulation clock.

### 4.3 Communication

- Browser -> Go: HTTPS REST and WebSocket.
- Go -> virtual PLC: Modbus TCP.
- Simulator <-> virtual PLC: a documented internal interface (initially an in-process interface or a versioned local IPC/API contract). Do not have the browser talk to the simulator.
- Go -> PostgreSQL: SQL through a Go PostgreSQL driver.
- Simulator and PLC configuration: YAML files validated at startup.

Avoid adding Kafka, Redis, MQTT, or Kubernetes in the MVP unless a measured requirement justifies them.

---

## 5. Simulation design

### 5.1 Clock and rates

Initial tunable defaults:

| Parameter | Initial value |
|---|---:|
| Simulation tick | 100 ms (10 Hz) |
| PLC scan | 100 ms (10 Hz) |
| Telemetry publication | 500 ms (2 Hz) |
| WebSocket update | 500 ms (2 Hz) |
| Historian sampling | 1 s (1 Hz) |
| Simulation speed | 1.0x |
| Supported speed range | 0.5x–10x |

These are software targets, not industrial standards. Measure CPU usage, latency and determinism. Keep simulation time separate from wall-clock time. Store both where useful: simulation timestamp and UTC observation timestamp.

### 5.2 Simulation tick order

Each tick should use a consistent order:

1. Read validated control inputs and active fault conditions.
2. Apply actuator movement constraints (pump speed, valve travel).
3. Resolve equipment dependencies and routing.
4. Calculate flow and pressure.
5. Update tank volumes and levels.
6. Update thermal states.
7. Update process residence-time / product state.
8. Update production counters.
9. Update equipment and sensor states.
10. Publish a coherent process snapshot to the PLC interface.

Use a stable update order or a two-phase state update so one equipment unit does not accidentally observe a partially updated state from the same tick. Document the chosen method.

### 5.3 Models

#### Tank

State:
- capacity (L)
- volume (L)
- temperature (°C)
- inlet flow (L/min)
- outlet flow (L/min)
- high/low operating thresholds

Basic balance:

`V_next = clamp(V_current + (Q_in - Q_out) * dt, 0, V_capacity)`

Convert units consistently: if flow is L/min and `dt` is seconds, multiply by `dt / 60`.

`level_percent = 100 * volume / capacity`

Do not silently discard overflow or unmet outlet demand. Record the condition and expose an appropriate fault / process constraint.

#### Pump

Configurable properties:
- nominal flow
- maximum RPM
- minimum operating speed
- pressure curve or simplified pressure model
- startup / shutdown delay
- failure mode
- energy estimate (optional)

A simple educational flow approximation may be:

`Q = Q_nominal * (RPM / RPM_max) * restriction_factor`

This is not a pump curve. Keep the model replaceable by a validated curve later. Pump output must be constrained by available upstream volume and downstream route capacity.

#### Valve

State:
- command position (0–100%)
- actual position (0–100%)
- travel time
- stuck / slow actuator fault
- flow coefficient

Actual position moves toward command at a configured rate. Flow should depend on valve opening and pressure difference using a documented simplified model.

#### Filter

Model:
- flow capacity
- differential pressure
- filter loading / fouling
- configurable blockage rate
- cleaning or replacement reset

A clogged filter should increase differential pressure and reduce flow, rather than independently changing a display value.

#### Heat exchanger / thermal process

Use a simplified energy-balance model with configurable:
- product mass / flow
- inlet temperature
- heating or cooling medium temperature
- effective heat-transfer coefficient / UA
- heat loss
- thermal mass

For a well-mixed lumped model:

`m * cp * dT/dt = Q_dot_in - Q_dot_loss`

Keep all units explicit. Do not present the model as a validated pasteurization calculation. Process recipe values are configurable and must be supervisor-approved for the demonstration.

#### Holding tube

Residence-time approximation:

`residence_time_seconds = effective_product_volume_liters / flow_liters_per_second`

Track product exposure over simulation time. Diversion logic must use configured recipe conditions and the modelled process history, not one instantaneous random temperature.

#### Homogenizer

Model:
- enable / running state
- configured pressure setpoint
- actual pressure response
- motor speed / load estimate
- trip and fault state

#### Cooling unit

Model:
- product inlet / outlet temperature
- coolant conditions
- heat-transfer capacity
- flow dependency
- cooling unavailable fault

#### Filling machine

Model:
- available product
- bottle / container availability
- configured fill volume
- cycle time
- operating state
- produced count
- rejected count

`ideal_cycles = elapsed_operating_time / cycle_time`

Actual production must stop or reduce when product, containers, or downstream capacity are unavailable.

#### Packaging machine

Model:
- input packages
- line speed
- cycle time
- completed units
- rejected units
- jam / downstream blockage state

#### CIP subsystem

Model:
- CIP tank volume and temperature
- pump flow and pressure
- return flow and temperature
- configured cleaning phases
- equipment routing
- cycle state and elapsed phase time

CIP phase names and conditions are illustrative until approved. Do not claim sanitation validation.

### 5.4 Process graph and routing

Represent equipment and pipes as a directed graph. Nodes represent equipment / junctions; edges represent configurable pipes with:
- edge ID
- source and destination
- nominal capacity
- enabled state
- route type (`PRODUCT`, `CIP`, `RETURN`)
- optional resistance / pressure-loss coefficient

Routing must be configuration-driven. Do not hardcode all flow paths inside pump classes.

### 5.5 Determinism and faults

- Given the same initial state, configuration, seed, and command sequence, simulation output should be reproducible within documented floating-point tolerances.
- Faults are explicit objects with start, duration, target and parameters.
- Distinguish real process failure from sensor failure and communication failure.
- Sensor fault examples: stuck value, bias, noise, out-of-range, bad quality.
- Equipment fault examples: pump trip, valve stuck, filter blockage, cooling loss, packaging jam.
- Communication fault examples: PLC offline, delayed response, timeout.
- Fault injection must be recorded and must not mutate production configuration permanently.
- Pause freezes simulation time. Reset returns to a known configured initial state. Speed changes simulation time progression without changing model units.

---

## 6. Tag catalogue and naming

### 6.1 Naming

Use:

`PLANT.<ZONE>.<MACHINE>.<SUBSYSTEM>.<PARAMETER>`

Examples:
- `PLANT.Z01.M103.TANK.LEVEL`
- `PLANT.Z01.M103.TANK.TEMPERATURE`
- `PLANT.Z01.M101.PUMP.RUNNING`
- `PLANT.Z02.M202.HEATER.OUTLET_TEMP`
- `PLANT.Z04.M401.FILLER.OUTPUT_COUNT`

### 6.2 Tag types

| Logical type | Meaning | Example |
|---|---|---|
| AI | Analog input | Tank temperature |
| AO | Analog output / setpoint | Speed setpoint |
| DI | Digital input | Pump running feedback |
| DO | Digital output / command | Pump start request |
| CALC | Calculated | Production rate |

Logical tag type is independent of Modbus register table.

### 6.3 Required tag metadata

Each tag must define:

```yaml
id: stable-tag-id
name: PLANT.Z01.M103.TANK.LEVEL
machine_id: M-103
description: Raw milk tank level
logical_type: AI
data_type: float32
unit: "%"
source: virtual_plc
modbus:
  plc_id: PLC-01
  table: holding_register
  address: 4
  encoding: uint16
  scale: 0.1
  offset: 0
read_only: true
min_value: 0
max_value: 100
sampling_interval_ms: 500
stale_after_ms: 2000
enabled: true
```

The exact YAML format may evolve, but required semantics must remain.

Required metadata:
- stable tag ID
- tag name
- machine ID
- description
- logical type
- engineering data type
- engineering unit
- source
- PLC ID
- Modbus table and zero-based address
- encoding / byte order / word order where applicable
- scaling and offset
- valid range
- read/write permission
- sample interval
- stale threshold
- alarm references
- enabled state

### 6.4 Data quality

Supported quality values:
- `GOOD`
- `UNCERTAIN`
- `BAD`
- `STALE`
- `COMMUNICATION_LOST`

Never display a stale or bad value as if it were current and healthy. UI must show quality and last-update time.

### 6.5 Initial tag coverage

The initial tag catalogue must cover at least the following for all equipment:
- Pump: command, running feedback, speed, flow, pressure, fault.
- Tank: level, volume, temperature, inlet flow, outlet flow, high/low status.
- Filter: flow, differential pressure, loading, status.
- Heat exchanger: product inlet/outlet temperature, medium conditions, flow, output.
- Homogenizer: pressure, speed, running, fault.
- Holding tube: inlet/outlet temperature, flow, estimated residence time.
- Diversion valve: command position, actual position, route feedback, fault.
- Cooling: inlet/outlet temperature, coolant status, flow.
- Filler: line state, fill volume, cycle time, total count, reject count.
- Packaging: speed, completed count, reject count, jam status.
- CIP tank: level, temperature.
- CIP pump: running, speed, flow, pressure.
- CIP return: flow, temperature, cycle state.

The previously suggested 45 tags are a minimum starter estimate, not a complete fixed count. The final count must be generated from the approved catalogue.

---

## 7. Modbus TCP design

### 7.1 PLC segmentation

| PLC | Zone / equipment |
|---|---|
| PLC-01 | Reception: M-101 to M-103 |
| PLC-02 | Processing: M-201 to M-205 |
| PLC-03 | Cooling/storage: M-301 to M-302 |
| PLC-04 | Packaging: M-401 to M-402 |
| PLC-05 | CIP: M-501 to M-503 |

Each PLC has its own configured internal TCP port. Example development ports:
- PLC-01: 5021
- PLC-02: 5022
- PLC-03: 5023
- PLC-04: 5024
- PLC-05: 5025

Use Modbus TCP on an isolated Docker network. Do not publish these ports to the host by default.

### 7.2 Register tables

Use Modbus terminology correctly:
- Coils: read/write single-bit values.
- Discrete inputs: read-only single-bit values.
- Input registers: read-only 16-bit values.
- Holding registers: read/write 16-bit values (individual tag permissions may still make them read-only).

Use zero-based protocol addresses in configuration and explicitly document human-facing 4xxxx / 3xxxx references. Do not confuse a 40001 reference with protocol offset 0.

### 7.3 Starter PLC-01 map

This is a starter example only; expand it into a complete versioned map for every PLC.

| Human reference | Table | Zero-based offset | Signal | Access | Encoding |
|---|---|---:|---|---|---|
| 40001 | Holding | 0 | M-101 speed setpoint / command | R/W | uint16, RPM |
| 40002 | Holding | 1 | M-101 actual flow | R | uint16, 0.1 L/min |
| 40003 | Holding | 2 | M-101 outlet pressure | R | uint16, 0.01 bar |
| 40004 | Holding | 3 | M-103 level | R | uint16, 0.1 % |
| 40005 | Holding | 4 | M-103 temperature | R | int16, 0.1 °C |
| 00001 | Coil | 0 | M-101 start request | R/W | bool |
| 00002 | Coil | 1 | M-101 running feedback | R | bool |
| 00003 | Coil | 2 | M-101 fault | R | bool |
| 00004 | Coil | 3 | M-103 high-level status | R | bool |
| 10001 | Discrete input | 0 | PLC-01 communication / health flag | R | bool |

**Important:** Modbus has no native float32 register. A float32 requires two 16-bit registers and a documented byte/word order. Signed values require documented two's-complement interpretation. Counters may require 32-bit values and rollover handling. Every map must define encoding, scale, offset, range, permissions and endianness.

### 7.4 Command path

1. Browser submits a typed command to Go API.
2. Go authenticates and authorizes the user.
3. Go validates command, parameters, machine mode and idempotency key.
4. Go records a command as `PENDING` / `VALIDATING`.
5. Go writes only the mapped, permitted Modbus register(s).
6. Virtual PLC validates local conditions and accepts or rejects.
7. PLC updates process command state.
8. Simulator changes equipment behavior.
9. Go polls feedback and marks command `SUCCEEDED`, `FAILED`, or `TIMED_OUT`.
10. Go writes audit and event records and publishes updates.

A Modbus write acknowledgement is not proof that a machine started. Confirm feedback.

### 7.5 Security

Modbus TCP does not provide application authentication. Keep it on an internal Docker network. Only Go should be an authorized supervisory client. Do not allow user-provided raw register addresses through public API endpoints.

---

## 8. Backend API contract

Base path: `/api/v1`

### 8.1 Authentication

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/login` | Login |
| POST | `/auth/refresh` | Refresh session |
| POST | `/auth/logout` | Logout |
| GET | `/auth/me` | Current user |

### 8.2 Plant and equipment

| Method | Path | Purpose |
|---|---|---|
| GET | `/plants` | List plants |
| GET | `/plants/{id}` | Plant detail |
| GET | `/zones` | List zones |
| GET | `/machines` | List machines |
| GET | `/machines/{id}` | Machine detail |
| GET | `/machines/{id}/state` | Current state |
| GET | `/machines/{id}/tags` | Machine tags |

### 8.3 Telemetry

| Method | Path | Purpose |
|---|---|---|
| GET | `/telemetry/latest` | Latest values |
| GET | `/telemetry/tags/{id}` | Tag history |
| GET | `/telemetry/machines/{id}` | Machine telemetry |
| GET | `/telemetry/export` | Export readings |

Query parameters:
- `start_time`
- `end_time`
- `interval`
- `aggregation`
- `quality`
- `limit`
- `cursor`

Validate time ranges and enforce query limits.

### 8.4 Commands

| Method | Path | Purpose |
|---|---|---|
| POST | `/commands` | Submit typed command |
| GET | `/commands/{id}` | Command status |
| GET | `/machines/{id}/commands` | Machine command history |

Example:

```json
{
  "machine_id": "M-101",
  "command": "START",
  "parameters": {},
  "reason": "Normal production startup",
  "idempotency_key": "client-generated-unique-key"
}
```

Response:

```json
{
  "command_id": "cmd_001",
  "status": "ACCEPTED",
  "machine_id": "M-101",
  "created_at": "2026-12-22T10:00:00Z"
}
```

Command lifecycle:
`PENDING -> VALIDATING -> ACCEPTED -> EXECUTING -> SUCCEEDED`

Terminal alternatives:
`REJECTED`, `FAILED`, `TIMED_OUT`, `CANCELLED`.

### 8.5 Alarms and events

| Method | Path | Purpose |
|---|---|---|
| GET | `/alarms` | Search alarms |
| GET | `/alarms/active` | Active alarms |
| POST | `/alarms/{id}/acknowledge` | Acknowledge |
| POST | `/alarms/{id}/shelve` | Shelve with expiry |
| GET | `/events` | Event history |
| GET | `/audit-logs` | Audit history |

Alarm acknowledgement does not clear an alarm. An alarm clears only when its configured clear condition is met.

### 8.6 Simulation

| Method | Path | Purpose |
|---|---|---|
| GET | `/simulation/status` | Status |
| POST | `/simulation/start` | Start |
| POST | `/simulation/pause` | Pause |
| POST | `/simulation/resume` | Resume |
| POST | `/simulation/reset` | Reset |
| PATCH | `/simulation/speed` | Set speed |
| GET | `/simulation/scenarios` | List scenarios |
| POST | `/simulation/faults` | Inject fault |
| POST | `/simulation/faults/{id}/clear` | Clear supported fault |

Simulation controls and fault injection are role-restricted and audited.

### 8.7 WebSocket

Path: `/ws/v1/plant`

Message envelope:

```json
{
  "type": "telemetry.update",
  "timestamp": "2026-12-22T10:00:00Z",
  "sequence": 1201,
  "data": {
    "tag_id": "PLANT.Z01.M103.TANK.LEVEL",
    "value": 73.5,
    "unit": "%",
    "quality": "GOOD"
  }
}
```

Event types:
- `telemetry.update`
- `machine.state_changed`
- `machine.fault`
- `alarm.raised`
- `alarm.acknowledged`
- `alarm.cleared`
- `command.accepted`
- `command.completed`
- `plc.connected`
- `plc.disconnected`
- `simulation.state_changed`
- `production.updated`

WebSocket messages are transient delivery. REST/history endpoints and PostgreSQL remain the durable record. Use sequence IDs and reconnect/resync behavior.

---

## 9. Database design

Use PostgreSQL. Keep migrations version-controlled.

### 9.1 Required tables

| Table | Purpose |
|---|---|
| `plants` | Facility metadata |
| `zones` | Factory zones |
| `machines` | Equipment catalogue |
| `plc_devices` | Virtual PLC endpoint configuration |
| `tags` | Tag metadata and register mapping |
| `telemetry` | Historical readings |
| `alarms` | Alarm lifecycle |
| `alarm_acknowledgements` | Acknowledgement records |
| `events` | Operational events |
| `commands` | Command lifecycle |
| `command_attempts` | Write / feedback attempts |
| `users` | User accounts |
| `roles` | Role definitions |
| `user_roles` | User-role mapping |
| `audit_logs` | User and privileged action audit |
| `production_batches` | Simulated batches |
| `batch_events` | Batch lifecycle events |
| `cip_cycles` | Cleaning cycle history |
| `simulation_sessions` | Simulation run metadata |
| `fault_injections` | Injected fault history |

### 9.2 Key data requirements

- Use UUID primary keys for most entities; bigint identity is suitable for high-volume telemetry.
- Store timestamps in UTC (`timestamptz`).
- Store numeric values in a suitable numeric / double precision representation with explicit units and quality.
- Enforce foreign keys and uniqueness for machine codes, tag names and PLC device codes.
- Add indexes for telemetry `(tag_id, recorded_at)`, alarms `(status, severity, created_at)`, events `(machine_id, created_at)`, commands `(machine_id, created_at)`, and audit `(user_id, created_at)`.
- Use time-based partitioning for telemetry when volume warrants it.
- Do not store every 10 Hz simulator tick in the historian. Publish and persist at configured sampling rates.
- Retention starting proposal: raw telemetry 30 days; aggregates 1 year; alarms and audit records retained for the demo. Make policies configurable.
- Do not store passwords in plaintext. Store a strong password hash.

### 9.3 Data ownership

- Plant, zone, machine, tag, PLC and alarm configuration: seeded / managed configuration.
- Telemetry, events, alarms, commands, acknowledgements, audit, batches, CIP cycles and fault history: runtime records.
- Current state may be cached in memory for low-latency operation but must be recoverable from the simulator / PLC and must not rely on a browser cache.

---

## 10. 3D digital twin

### 10.1 Stack

- Next.js + TypeScript
- Three.js
- React Three Fiber
- Drei
- GLB / glTF assets
- Shared frontend state store
- WebSocket live updates

### 10.2 Scene requirements

Factory scene must include:
- floor and zone boundaries
- 15 primary equipment objects
- product and CIP pipe routes
- machine labels / identifiers
- status indicators
- camera controls
- zone visibility toggles
- selected-machine detail panel
- process route highlighting
- alarm markers

### 10.3 State presentation

| Backend state | Visual treatment |
|---|---|
| RUNNING | Green indicator |
| STOPPED | Neutral grey |
| WARNING | Amber |
| FAULT | Red |
| MAINTENANCE | Blue |
| COMMUNICATION_LOST | Grey / disconnected marker |

Color is not the only signal. Include text / icon / tooltip for accessibility.

### 10.4 Machine interaction

Selecting M-103 should open a detail panel showing:
- machine ID and name
- current state and operating mode
- level, volume, temperature, inlet/outlet flow
- tag quality and last-update timestamps
- recent trends
- active and historical alarms
- permitted controls for the current role

Illustrative values must be labelled as simulated.

### 10.5 Asset mapping

Every GLB asset must be mapped to a stable machine ID. Do not infer IDs from mesh names at runtime. Use an explicit scene manifest:

```json
{
  "machine_id": "M-103",
  "asset": "/assets/machines/tank.glb",
  "position": [0, 0, 0],
  "rotation": [0, 0, 0],
  "scale": [1, 1, 1]
}
```

Use placeholder geometry only during early development. Replace with optimized reusable GLB assets later. Keep a documented coordinate system and units.

---

## 11. Security and roles

Roles:

| Role | Permissions |
|---|---|
| Admin | Users, roles, plant configuration, all supervisory functions |
| Engineer | Simulation configuration, fault injection, diagnostics, maintenance functions |
| Operator | Monitoring, permitted commands, alarm acknowledgement |

Requirements:
- Argon2id password hashing.
- Secure session / access-token handling.
- RBAC enforced on the backend, not only hidden in the UI.
- Validate every command and parameter server-side.
- Idempotency keys for command submission.
- WebSocket authentication and authorization.
- Strict CORS.
- Rate limiting on authentication and sensitive endpoints.
- Audit privileged actions.
- Secrets in environment / secret injection, never committed.
- No public Modbus endpoints.
- No arbitrary register writes from the client.
- Sanitize logs; never log passwords or tokens.

The simulated emergency-stop state is educational only and is not a safety-rated function.

---

## 12. Frontend screens

Build these screens:

1. **Login:** authentication and role-aware entry.
2. **Plant overview:** production status, equipment summary, active alarms, output.
3. **3D digital twin:** interactive factory.
4. **Process HMI:** process flow / piping view with live values.
5. **Machine detail:** machine state, tags, trends, commands.
6. **Alarm console:** active, acknowledged, cleared and shelved alarms.
7. **Historian:** tag selection, time range, trend chart and export.
8. **Production:** batch status, throughput, counts and OEE.
9. **CIP:** cleaning circuit and cycle status.
10. **Fault lab:** engineer-only controlled fault injection.
11. **Events and audit:** searchable records.
12. **Administration:** users, roles, configuration and system health.

The 3D twin and HMI must be useful at ordinary laptop screen sizes. Do not prioritize decorative animations over legibility, performance or clear alarm presentation.

---

## 13. Alarm and event model

Alarm fields:
- ID
- machine ID
- tag ID (optional for machine-level alarms)
- alarm code
- severity (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, `INFO`)
- message
- trigger value / threshold
- status (`ACTIVE`, `ACKNOWLEDGED`, `CLEARED`, `SHELVED`)
- triggered timestamp
- acknowledged timestamp / user
- cleared timestamp
- source / rule version

Requirements:
- hysteresis / deadband where appropriate
- separate trigger and clear conditions
- acknowledgement does not clear
- shelving requires expiry and permission
- alarm transitions create events
- audit acknowledgements and shelving
- avoid repeated duplicate alarm creation while an alarm is already active
- communication-loss and stale-data alarms
- root-cause context where a primary fault causes downstream symptoms

Start with explicit, deterministic threshold and state rules. Do not use an opaque AI model for core alarm decisions.

---

## 14. Production metrics

Track:
- total produced units
- accepted units
- rejected units
- production rate
- operating time
- downtime
- availability
- performance
- quality
- OEE

OEE:

`OEE = Availability * Performance * Quality`

Define the exact calculation window and denominator. Do not report an OEE value when required data is missing; return a quality / completeness indicator.

---

## 15. Repository layout

```text
plant-os/
├── apps/
│   ├── web/
│   │   ├── app/
│   │   ├── components/
│   │   │   ├── hmi/
│   │   │   ├── dashboard/
│   │   │   ├── alarms/
│   │   │   └── digital-twin/
│   │   ├── scene/
│   │   ├── hooks/
│   │   ├── stores/
│   │   └── lib/
│   └── scada-api/
│       ├── cmd/
│       ├── internal/
│       │   ├── auth/
│       │   ├── plants/
│       │   ├── machines/
│       │   ├── tags/
│       │   ├── telemetry/
│       │   ├── commands/
│       │   ├── alarms/
│       │   ├── historian/
│       │   ├── events/
│       │   ├── audit/
│       │   └── websocket/
│       └── migrations/
├── simulator/
│   ├── core/
│   ├── physics/
│   ├── equipment/
│   ├── process/
│   ├── scenarios/
│   └── tests/
├── virtual-plc/
│   ├── runtime/
│   ├── registers/
│   ├── control/
│   ├── interlocks/
│   └── devices/
├── configs/
│   ├── plant.yaml
│   ├── machines/
│   ├── tags/
│   ├── plc/
│   ├── alarms/
│   ├── recipes/
│   └── routes/
├── database/
│   ├── migrations/
│   └── seeds/
├── docs/
│   ├── PRD.md
│   ├── SYSTEM_ARCHITECTURE.md
│   ├── PROCESS_SPECIFICATION.md
│   ├── MACHINE_CATALOG.md
│   ├── REGISTER_MAP.md
│   ├── TAG_CATALOG.md
│   ├── API_CONTRACT.md
│   ├── DATABASE_SCHEMA.md
│   ├── TEST_PLAN.md
│   └── ADR/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── process/
│   ├── protocol/
│   └── scenarios/
├── docker/
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 16. Development milestones

### M0 — Specification and design freeze
Deliver:
- PRD
- architecture
- process topology
- machine catalogue
- tag catalogue
- complete register maps
- API contracts
- database schema
- test plan

Exit criteria: stable IDs and contracts are agreed. Physical parameters that are not known are explicitly marked as configurable assumptions.

### M1 — Virtual factory foundation
Build:
- simulation clock and scheduler
- configuration loader and validation
- equipment registry
- process graph
- tank, pump and valve models
- process snapshot
- deterministic test fixtures

Exit criteria:
- run simulator without frontend
- tank volume follows mass balance
- pump and valve changes affect flow
- no negative volume / impossible capacity
- deterministic replay test passes

### M2 — Remaining process models
Build:
- filter
- heat exchanger / thermal model
- homogenizer
- holding tube / residence-time tracking
- diversion logic
- cooling unit
- filler and packaging
- CIP circuit

Exit criteria: a configured end-to-end simulated batch progresses through the process; process dependencies and constraints are tested.

### M3 — Virtual PLC and Modbus
Build:
- five PLC endpoints
- register maps and codec
- read/write permissions
- command validation
- local interlocks
- PLC health and disconnect handling

Exit criteria: integration tests read and write expected values; invalid writes are rejected; offsets and scaling are tested.

### M4 — Go SCADA backend
Build:
- configuration and machine APIs
- authentication and RBAC
- Modbus client adapter
- telemetry ingestion
- command lifecycle
- alarm engine
- event and audit recording
- historian queries
- WebSocket updates

Exit criteria: a user can authenticate, monitor the factory, submit a permitted command and see confirmed feedback and audit history.

### M5 — 3D digital twin and HMI
Build:
- scene and coordinate system
- 15 equipment assets / placeholders
- machine-to-asset manifest
- live state binding
- machine selection and details
- process routes
- alarms and trends

Exit criteria: each 3D asset maps to the correct machine ID and updates from backend data only.

### M6 — Production intelligence and fault lab
Build:
- production batch tracking
- OEE calculations
- CIP views
- fault scenarios
- root-cause context
- recovery / reconnect behavior

Exit criteria: each fault scenario has an expected result and automated test.

### M7 — Hardening and release candidate
Build:
- Docker health checks
- integration / end-to-end suite
- load and rendering profiling
- security checks
- documentation
- demo scenario scripts

Exit criteria: fresh Docker Compose startup works; all critical tests pass; no public PLC ports; no critical data-quality or command lifecycle defects.

---

## 17. Testing requirements

### Unit tests
- tank mass balance and capacity clamping
- pump speed / flow relationship
- valve movement
- thermal energy balance
- residence time
- production counters
- register scaling and encoding
- alarm trigger / clear hysteresis
- command state transitions
- RBAC decisions

### Integration tests
- simulator to PLC register values
- Go to PLC read/write
- Go to PostgreSQL persistence
- WebSocket event delivery
- authentication and role checks
- command confirmation via feedback

### Required fault scenarios

| Scenario | Expected behavior |
|---|---|
| Reception pump stops | Flow from pump falls to zero; downstream levels respond |
| Filter blocks | Differential pressure rises and flow falls |
| Tank high level | High-level alarm; configured upstream response |
| Valve stuck | Actual position fails to follow command; flow reflects actual position |
| Heating unavailable | Thermal state fails to reach configured recipe condition; diversion behavior follows configured process logic |
| Cooling unavailable | Outlet temperature does not reach configured target |
| PLC disconnects | Data quality becomes communication-lost / stale; alarm and event recorded |
| Sensor stuck | Sensor value stops changing while process state may continue |
| Filler jam | Production throughput stops / backs up according to process graph |
| CIP return issue | CIP cycle detects configured abnormal return condition |

Tests must assert both process state and observable SCADA behavior.

### Initial performance targets
- simulation tick: 10 Hz
- PLC scan: 10 Hz
- telemetry publication: 2 Hz
- WebSocket update: 2 Hz
- ordinary local API p95: under 200 ms as an initial target
- 3D scene: smooth on a reasonable development laptop

Measure these; do not claim they are achieved before profiling.

---

## 18. Docker and configuration

Expected containers:
- `web`
- `scada-api`
- `simulator`
- `virtual-plc`
- `postgres`

Use an isolated Docker network. PostgreSQL and Modbus ports should not be published publicly. Persist PostgreSQL data in a named volume. Add health checks and dependency readiness. Use non-root containers where practical.

Example `.env.example` (placeholders only):

```env
APP_ENV=development
WEB_PORT=3000
API_PORT=8080

DATABASE_URL=postgresql://plant_user:change_me@postgres:5432/plant_os

SIMULATION_TICK_MS=100
SIMULATION_SPEED=1.0

PLC_RECEPTION_PORT=5021
PLC_PROCESSING_PORT=5022
PLC_COOLING_PORT=5023
PLC_PACKAGING_PORT=5024
PLC_CIP_PORT=5025
```

Do not commit real secrets. Provide a safe development bootstrap mechanism.

---

## 19. Coding-agent execution instructions

### First task: inspect, plan, then implement M1 only

Do not generate the entire application in one pass.

Before coding:
1. Inspect the existing repository and preserve useful work.
2. Read this README fully.
3. Create or update `docs/` documents listed above.
4. Identify assumptions and unresolved process parameters.
5. Propose a short implementation plan for M1.
6. Confirm package versions and library choices from current project constraints; do not invent APIs.
7. Do not change the architecture without recording an ADR.

### Implementation rules
- Implement one milestone at a time.
- Keep modules small and interfaces explicit.
- Use stable IDs from the equipment inventory.
- Validate YAML at startup and fail with actionable errors.
- Add tests with every process model.
- Add unit tests before integration tests.
- Keep units in variable names or types where ambiguity is possible (`flow_l_min`, `volume_l`, `temp_c`).
- Avoid magic numbers; use named configuration.
- Do not use random telemetry as a shortcut.
- Do not add a dependency without explaining why it is needed.
- Do not expose raw Modbus access to the frontend.
- Do not report command success without feedback.
- Keep database migrations reversible where practical.
- Add structured logs and health endpoints.
- Update docs when contracts change.
- Never silently change machine IDs, tag names, register offsets, or API schemas.

### Definition of done for each task
A task is complete only when:
- code compiles / application starts
- relevant tests pass
- failure behavior is considered
- configuration is documented
- API / register contracts are updated if affected
- logs are useful and do not leak secrets
- no unrelated scope has been added

### Do not do yet
- Do not build the polished 3D scene before M1/M2 process behavior is verified.
- Do not add AI features before deterministic process simulation works.
- Do not connect to real industrial hardware.
- Do not claim food-safety or industrial certification.
- Do not fabricate physical engineering specifications.
- Do not implement all milestones in one giant change.

### First milestone handoff
The first coding task is **M1: Virtual Factory Foundation**.

Expected output:
1. configuration schema and loader
2. stable equipment registry for all 15 units
3. process graph representation
4. simulation clock and deterministic scheduler
5. tank, pump and valve models
6. coherent process snapshot
7. unit tests for mass balance, flow dependency, state transitions and determinism
8. short command-line demo that runs the simulation and prints a readable state summary

Do not start M2 until M1 acceptance criteria pass.

---

## 20. Unresolved engineering inputs

The architecture is defined, but these parameters must be selected / validated before claiming realistic process fidelity:

- tank capacities and geometry
- pipe diameters, lengths and pressure-loss coefficients
- pump curves and motor characteristics
- filter capacity and fouling model
- heat exchanger UA / effectiveness and thermal mass
- product properties and heat capacity assumptions
- holding tube effective volume
- process recipe and diversion criteria
- cooling medium conditions and capacity
- filler volume, cycle time and packaging line rate
- CIP circuit routing, phase parameters and cleaning criteria

Use clearly labelled illustrative defaults for early simulation only. Put values in configuration, record their source / assumption, and never present illustrative values as certified operating parameters.

---

## 21. Final acceptance checklist

- [ ] All 15 equipment units exist in configuration and registry.
- [ ] All five PLCs have complete versioned register maps.
- [ ] Every tag has unit, quality, source and mapping metadata.
- [ ] Process flow is coherent and configurable.
- [ ] Tank, pump, valve, thermal, holding, cooling, filling and CIP models are tested.
- [ ] Commands have validation, lifecycle and feedback confirmation.
- [ ] Alarms have trigger, acknowledge, clear and audit behavior.
- [ ] Historian data persists and can be queried.
- [ ] 3D assets map to stable machine IDs.
- [ ] 3D state is driven by backend data.
- [ ] RBAC is enforced by Go backend.
- [ ] PLC endpoints are internal only.
- [ ] Fault injection is controlled, role-restricted and audited.
- [ ] Docker Compose starts the complete environment.
- [ ] Documentation matches implementation.
- [ ] All critical tests pass.

**North star:** first make the virtual factory behave coherently. Then connect it to virtual PLCs. Then build the supervisory layer. Then make the 3D twin reflect the running system. The visual experience must be the representation of a real software process model, not a substitute for one.
