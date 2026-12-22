#!/bin/sh
set -e

# Run DB migrations/seeds if DATABASE_URL is provided and psql is available
if [ -n "$DATABASE_URL" ] && command -v psql >/dev/null 2>&1; then
  psql "$DATABASE_URL" -f /app/database/migrations/001_init.sql || true
  psql "$DATABASE_URL" -f /app/database/seeds/001_seed.sql || true
fi

# Start Python Simulator in background (localhost:8090)
python3 -m simulator.api &

# Wait briefly for simulator health
sleep 2

# Start 5 Virtual PLCs in background (localhost:5021-5025)
PYTHONPATH=/app:/app/virtual-plc python3 /app/virtual-plc/runtime/server.py &

# Start Go SCADA API in foreground (listens on $PORT)
exec /app/scada-api
