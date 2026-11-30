#!/bin/zsh

setopt NO_NOMATCH

SCRIPT_DIR="${0:A:h}"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

BACKEND_DIR="$SCRIPT_DIR/backend"
FRONTEND_DIR="$SCRIPT_DIR/frontend"
BACKEND_PORT=3001
FRONTEND_PORT=4702
BACKEND_PID=""
FRONTEND_PID=""
STOPPING=0

pause_before_exit() {
  echo
  read -r "?กด Enter เพื่อปิดหน้าต่าง..."
}

fail() {
  echo "[FDC] ERROR: $1"
  pause_before_exit
  exit 1
}

port_owner() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN 2>/dev/null
}

stop_process_tree() {
  local pid="$1"
  local children

  [[ -z "$pid" ]] && return
  kill -0 "$pid" 2>/dev/null || return

  children=($(pgrep -P "$pid" 2>/dev/null))
  kill -TERM "$pid" 2>/dev/null || true

  local child
  for child in $children; do
    stop_process_tree "$child"
  done
}

cleanup() {
  (( STOPPING )) && return
  STOPPING=1

  echo
  echo "[FDC] กำลังปิด Frontend และ Backend..."
  stop_process_tree "$FRONTEND_PID"
  stop_process_tree "$BACKEND_PID"
  wait 2>/dev/null || true
  echo "[FDC] ปิดระบบแล้ว"
}

trap 'cleanup; pause_before_exit; exit 130' INT TERM

[[ -d "$BACKEND_DIR" ]] || fail "ไม่พบโฟลเดอร์ $BACKEND_DIR"
[[ -d "$FRONTEND_DIR" ]] || fail "ไม่พบโฟลเดอร์ $FRONTEND_DIR"
command -v npm >/dev/null 2>&1 || fail "ไม่พบ npm ใน PATH"

if port_owner "$BACKEND_PORT" >/dev/null; then
  echo "[FDC] Port $BACKEND_PORT ถูกใช้งานอยู่:"
  port_owner "$BACKEND_PORT"
  fail "Backend อาจรันอยู่แล้ว"
fi

if port_owner "$FRONTEND_PORT" >/dev/null; then
  echo "[FDC] Port $FRONTEND_PORT ถูกใช้งานอยู่:"
  port_owner "$FRONTEND_PORT"
  fail "Frontend อาจรันอยู่แล้ว"
fi

clear
echo "========================================"
echo " Fire Direction Center — Development"
echo "========================================"
echo "Backend : http://localhost:$BACKEND_PORT"
echo "Frontend: http://localhost:$FRONTEND_PORT"
echo "Public  : http://artillery7.ddns.net:$FRONTEND_PORT"
echo
echo "กด Ctrl+C เพื่อปิดทั้ง Frontend และ Backend"
echo "========================================"
echo

(
  cd "$BACKEND_DIR" || exit 1
  npm run dev
) &
BACKEND_PID=$!

(
  cd "$FRONTEND_DIR" || exit 1
  npm run dev -- --host
) &
FRONTEND_PID=$!

wait
EXIT_STATUS=$?
cleanup

if (( EXIT_STATUS != 0 && EXIT_STATUS != 130 )); then
  echo "[FDC] Process จบด้วย status $EXIT_STATUS"
fi

pause_before_exit
exit "$EXIT_STATUS"
