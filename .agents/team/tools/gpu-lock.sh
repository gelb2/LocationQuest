#!/bin/bash
# The GPU measuring lock every project on this Mac shares (user instruction 2026-12-12). A frame or GPU measurement takes it first.
#   take:    bash gpu-lock.sh take <project> $$    waits up to 30 minutes; 0 when held, 75 when another project kept it
#   release: bash gpu-lock.sh release $$
# The lock is the folder ~/.gpu-measure.lock (GPU_MEASURE_LOCK elsewhere) holding pid, project and started. A holder whose pid has ended,
# or a folder without a pid for 10 seconds, is cleared. [GPU 측정 잠금](../../../INFRASTRUCTURE-MIGRATION-CANON.md#gpu-측정-잠금)
LOCK=${GPU_MEASURE_LOCK:-$HOME/.gpu-measure.lock}
case "$1" in
  take)
    [ -n "$2" ] && [ -n "$3" ] || { echo "usage: gpu-lock.sh take <project> <pid>"; exit 2; }
    for _ in $(seq "${GPU_MEASURE_PATIENCE:-1800}"); do
      if mkdir "$LOCK" 2>/dev/null; then
        echo "$3" > "$LOCK/pid"; echo "$2" > "$LOCK/project"; date -u +%FT%TZ > "$LOCK/started"; exit 0
      fi
      owner=$(cat "$LOCK/pid" 2>/dev/null)
      if [ -n "$owner" ]; then kill -0 "$owner" 2>/dev/null || rm -rf "$LOCK"
      elif [ -d "$LOCK" ] && [ $(( $(date +%s) - $(stat -f %m "$LOCK") )) -gt 10 ]; then rm -rf "$LOCK"; fi
      sleep 1
    done
    echo "GPU 측정 잠금을 $(cat "$LOCK/project" 2>/dev/null)(PID $(cat "$LOCK/pid" 2>/dev/null))이 놓지 않았습니다."; exit 75;;
  release)
    [ "$(cat "$LOCK/pid" 2>/dev/null)" = "$2" ] && rm -rf "$LOCK"; exit 0;;
  *) echo "usage: gpu-lock.sh take <project> <pid> | release <pid>"; exit 2;;
esac
