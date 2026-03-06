#!/bin/bash
# AutoDocument — Start Backend + Frontend
# Usage: bash start.sh

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "=== AutoDocument Starting ==="

# Start Backend
echo "[1/2] Starting Backend (FastAPI)..."
cd "$SCRIPT_DIR/backend"
python main.py &
BE_PID=$!

# Wait for backend to be ready
for i in {1..15}; do
  if curl -s http://localhost:8000/brochure/templates > /dev/null 2>&1; then
    echo "  ✓ Backend ready on http://localhost:8000"
    break
  fi
  sleep 1
done

# Start Frontend
echo "[2/2] Starting Frontend (Vite)..."
cd "$SCRIPT_DIR/frontend"
npm run dev &
FE_PID=$!

sleep 2
echo ""
echo "=== AutoDocument Running ==="
echo "  Frontend: http://localhost:5173"
echo "  Backend:  http://localhost:8000"
echo ""
echo "Press Ctrl+C to stop both servers."

# Trap Ctrl+C to kill both
trap "echo 'Stopping...'; kill $BE_PID $FE_PID 2>/dev/null; exit 0" SIGINT SIGTERM

wait
