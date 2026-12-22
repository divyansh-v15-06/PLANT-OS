# PLANT//OS — Product Requirements Document (PRD)

## 1. Purpose
PLANT//OS is a software-only SCADA platform and 3D digital twin for a simulated dairy processing facility (`PLANT-01`). It is designed for educational and engineering demonstration of process-driven telemetry, Modbus TCP PLC supervision, alarm management, and 3D visualization.

## 2. User Roles
- **Operator:** Monitor live plant, inspect equipment, acknowledge alarms, submit permitted start/stop/setpoint commands.
- **Engineer:** All Operator permissions plus alarm shelving, simulation clock control (pause/resume/speed/reset), and fault injection/clearing.
- **Admin:** All Engineer permissions plus user directory and PLC endpoint administration.

## 3. Non-Goals
- Not certified for live physical plant control, food-safety validation, or safety-instrumented functions (SIS).
