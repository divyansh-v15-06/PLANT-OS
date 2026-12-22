# PLANT//OS — API Contract (`/api/v1` & `/ws/v1/plant`)

- **Auth:** `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`
- **Plant & Equipment:** `GET /api/v1/plants`, `/zones`, `/routes`, `/machines`, `/machines/{id}`, `/machines/{id}/tags`, `/machines/{id}/commands`
- **Telemetry & Historian:** `GET /api/v1/telemetry/latest`, `/telemetry/tags/{id}`, `/telemetry/export?tag=...`, `GET /api/v1/production/oee`
- **Commands:** `POST /api/v1/commands` (typed, idempotent), `GET /api/v1/commands/{id}`
- **Alarms & Events:** `GET /api/v1/alarms`, `/alarms/active`, `POST /api/v1/alarms/{id}/acknowledge`, `POST /api/v1/alarms/{id}/shelve`, `GET /api/v1/events`, `GET /api/v1/audit-logs`
- **Simulation & Fault Lab:** `GET /api/v1/simulation/status`, `POST /api/v1/simulation/{pause,resume,reset}`, `PATCH /api/v1/simulation/speed`, `POST /api/v1/simulation/faults`, `POST /api/v1/simulation/faults/{id}/clear`
- **Admin:** `GET /api/v1/admin/users`, `GET /api/v1/admin/plcs`
- **WebSocket:** `GET /ws/v1/plant?token=<jwt>` — emits `telemetry.update`, `alarm.raised`, `alarm.acknowledged`, `alarm.cleared`, `command.accepted`, `command.completed`, `simulation.state_changed`.
