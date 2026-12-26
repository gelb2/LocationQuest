#!/bin/zsh
# 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
# 이 맥에서 자치구 소식을 날마다 05:40에 받는 예약. 작업 사본이 바뀌거나 지워져도 돌도록 코드를 보관 폴더에 복사해 쓴다.
# 사용: schedule.sh install | remove | run | status
set -euo pipefail
here=${0:A:h}; label=com.locationquest.districts; home=${LQ_DISTRICTS_HOME:-$HOME/Library/Application Support/LocationQuest/districts}
plist=$HOME/Library/LaunchAgents/$label.plist; me=gui/$(id -u)
copy() {
  mkdir -p $home/code $home/data
  rm -f $home/code/*.(mjs|json)(N)
  for file in $here/*.mjs $here/sources.json; do [[ $file == *.test.mjs ]] || cp $file $home/code/; done
}
case ${1:-} in
  install)
    copy; mkdir -p ${plist:h}
    node=$(whence -p node); claude=$(whence -p claude)
    # zsh의 path 는 PATH 자체라 다른 이름을 쓴다.
    search=${node:h}:${claude:h}:/usr/bin:/bin:/usr/sbin:/sbin
    rm -f $plist; plutil -create xml1 $plist
    plutil -insert Label -string $label $plist
    plutil -insert ProgramArguments -json "[]" $plist
    for part in $home/data $home/code/daily.mjs $node; do plutil -insert ProgramArguments.0 -string $part $plist; done
    plutil -insert EnvironmentVariables -json "{}" $plist; plutil -insert EnvironmentVariables.PATH -string $search $plist
    plutil -insert StartCalendarInterval -json '{"Hour":5,"Minute":40}' $plist
    plutil -insert ProcessType -string Background $plist
    plutil -insert StandardOutPath -string $home/last.log $plist; plutil -insert StandardErrorPath -string $home/last.log $plist
    launchctl bootout $me/$label 2>/dev/null || true
    launchctl bootstrap $me $plist
    print "날마다 05:40에 받는다. 기록: $home/last.log" ;;
  remove) launchctl bootout $me/$label 2>/dev/null || true; rm -f $plist; print "예약을 뺐다. 받은 자료는 $home 에 남아 있다" ;;
  run) copy; shift; node $home/code/daily.mjs $home/data "$@" ;;
  status) launchctl print $me/$label 2>/dev/null | grep -E 'state|last exit|runs' || print "예약이 없다"; tail -n 5 $home/last.log 2>/dev/null || true ;;
  *) print -u2 "사용: schedule.sh install | remove | run | status"; exit 2 ;;
esac
