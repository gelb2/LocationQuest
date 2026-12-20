#!/bin/bash
# 무거운 명령을 이 맥에서 동시에 정한 수만 돌린다.
#   bash heavy.sh browser <명령...>   크롬·캡처·빌드: 동시에 2개
#   bash heavy.sh compute <명령...>   파이썬·노드 계산: 동시에 5개(LQ_COMPUTE_SLOTS로 바꾼다)
# 청량리 일(명령에 cheongnyangni, mapuse, street, st2, replaced가 있거나 HEAVY_FIRST=1)이 먼저, 나머지는 온 순서대로다.
# 이미 자리를 가진 명령이 안에서 다시 부르면 줄을 서지 않고 바로 돈다.
kind=$1; shift; case $kind in browser) n=2;; compute) n=${LQ_COMPUTE_SLOTS:-5};; *) echo "browser 또는 compute"; exit 2;; esac
D=$HOME/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/queue/slots; Q=$HOME/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/queue/line; mkdir -p "$D" "$Q"
held=" $(cat "$D/$kind".*/pid 2>/dev/null | tr '\n' ' ') "; a=$PPID
while [ -n "$a" ] && [ "$a" -gt 1 ]; do case "$held" in *" $a "*) "$@"; exit $?;; esac; a=$(ps -o ppid= -p "$a" | tr -d ' '); done
pri=1; [ "$HEAVY_FIRST" = 1 ] && pri=0; case "$*" in *cheongnyangni*|*mapuse*|*street*|*st2*|*replaced*) pri=0;; esac
t=$Q/$kind-$pri-$(date +%s)-$$; echo "$*" > "$t"; s=; trap 'rm -f "$t"; [ -n "$s" ] && rm -rf "$s"' EXIT; trap 'exit 130' INT TERM
while :; do
  for f in "$Q/$kind-"*; do [ -e "$f" ] && ! kill -0 "${f##*-}" 2>/dev/null && rm -f "$f"; done
  if [ "$(ls "$Q" | grep "^$kind-" | sort | head -1)" = "${t##*/}" ]; then for i in $(seq $n); do c=$D/$kind.$i
    if mkdir "$c" 2>/dev/null; then s=$c; echo $$ > "$s/pid"; rm -f "$t"; "$@"; exit $?; fi
    p=$(cat "$c/pid" 2>/dev/null); [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null && rm -rf "$c"
  done; fi
sleep 3; done
