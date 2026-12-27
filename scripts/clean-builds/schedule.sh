#!/bin/zsh
# 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
# 매일 새벽 4시 30분에 앞선 빌드를 지우는 예약. 저장소 본체의 코드로 돌고, 화면 기록은 마지막 한 번 것만 남긴다.
# 사용: schedule.sh install | remove | run | status
set -euo pipefail
here=${0:A:h}; label=com.locationquest.clean-builds; plist=$HOME/Library/LaunchAgents/$label.plist; me=gui/$(id -u)
common=$(git -C $here rev-parse --path-format=absolute --git-common-dir); root=${common:h}; log=$common/team/clean-builds/schedule.log
case ${1:-} in
  install)
    [[ -f $root/scripts/clean-builds/schedule.sh ]] || { print -u2 "저장소 본체에 이 도구가 아직 없다: $root/scripts/clean-builds"; exit 1; }
    mkdir -p ${log:h} ${plist:h}
    node=$(whence -p node); python=$(whence -p python3)
    text=$(<$here/$label.plist)
    text=${text//@ROOT@/$root}; text=${text//@LOG@/$log}; text=${text//@PATH@/${node:h}:${python:h}:/usr/bin:/bin:/usr/sbin:/sbin}
    print -r -- $text | plutil -convert xml1 -o $plist -
    launchctl bootout $me/$label 2>/dev/null || true
    launchctl bootstrap $me $plist
    print "매일 04:30에 앞선 빌드를 지운다. 화면 기록: $log" ;;
  remove) launchctl bootout $me/$label 2>/dev/null || true; [[ ! -f $plist ]] || unlink $plist; print "예약을 뺐다. 보존 목록과 지난 기록은 ${log:h} 에 남아 있다" ;;
  run) mkdir -p ${log:h}; exec node $root/scripts/clean-builds.mjs --apply --why='새벽 예약' > $log 2>&1 ;;
  status) launchctl print $me/$label 2>/dev/null | grep -E 'state|last exit|runs' || print "예약이 없다"; [[ ! -f $log ]] || tail -n 5 $log ;;
  *) print -u2 "사용: schedule.sh install | remove | run | status"; exit 2 ;;
esac
