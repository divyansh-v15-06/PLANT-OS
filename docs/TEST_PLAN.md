# PLANT//OS — Test Plan

1. **Simulator Unit & Process Tests (`simulator/tests/test_simulator.py`):**
   - 15-unit registry validation
   - Deterministic replay
   - Tank mass balance & capacity clamping
   - Filter blockage differential pressure & flow drop
   - Heating loss -> diversion valve actuation
   - CIP / Product mutual exclusion interlock
2. **Virtual PLC Modbus Tests (`virtual-plc/tests/test_plc.py`):**
   - Register scaling & signed `int16` encoding
   - Live Modbus TCP read/write round-trip
3. **Go SCADA Backend Tests (`apps/scada-api/internal/*_test.go`):**
   - Argon2id + JWT authentication & RBAC
   - Alarm hysteresis trigger/acknowledge/clear lifecycle
4. **Frontend Verification (`apps/web/`):**
   - TypeScript type-check, ESLint, and Next.js production build
5. **Live Stack E2E Verification (`tests/integration/test_e2e_api.py`):**
   - Login -> Machine list -> Telemetry polling -> Command submission -> Fault injection & clear against running Docker Compose stack.
