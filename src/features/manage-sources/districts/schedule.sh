#!/bin/zsh
# 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
# [DEPRECATED] 운영 정기 실행은 GitHub Actions 서버 워크플로(.github/workflows/seoul-districts-*.yml)로 이전했다.
# 맥 launchd 예약(install/status)은 폐기 예정이며, 로컬 디버깅용 `schedule.sh run <일>`만 유지한다.
# 사용: schedule.sh install | remove | run <일> [선택 …] | status
set -euo pipefail
here=${0:A:h}; base=com.locationquest.districts; home=${LQ_DISTRICTS_HOME:-$HOME/Library/Application Support/LocationQuest/districts}
agents=$HOME/Library/LaunchAgents; me=gui/$(id -u)
# 시각은 daily.mjs의 times와 같다. 요일은 일요일이 0이다.
typeset -A at=(
  collect '{"Hour":3,"Minute":0}'
  publish '{"Hour":4,"Minute":30}'
  recover '{"Hour":6,"Minute":0}'
  check '{"Hour":7,"Minute":0}'
  search '{"Weekday":1,"Hour":0,"Minute":0}'
  backup '{"Weekday":0,"Hour":9,"Minute":0}'
)
# 장소의 자리를 찾는 주소록. 저장소에 넣기에는 커서(103MB) 이 맥의 깃 폴더에 두고, 설치할 때마다 새 것이면 옮긴다.
book() {
  local kept=$(git -C $here rev-parse --path-format=absolute --git-common-dir)/locationquest/address-book.sqlite used=$home/data/address-book.sqlite
  if [[ -s $kept ]]; then [[ -s $used && ! $kept -nt $used ]] || { mkdir -p $home/data; cp $kept $used.part; mv $used.part $used; }
  elif [[ ! -s $used ]]; then print -u2 "주소록이 없어 설치를 멈춘다: $kept\naddress_book.py로 만들어 그 자리에 둔 뒤 다시 부른다. 앞의 예약은 그대로 있다."; exit 1; fi
}
copy() {
  mkdir -p $home/code $home/data
  rm -f $home/code/*.(mjs|json)(N)
  for file in $here/*.mjs $here/sources.json $here/place-link-review.json; do [[ $file == *.test.mjs ]] || cp $file $home/code/; done
}
# 하루 한 번 받던 옛 예약도 함께 뺀다.
drop() { for label in $base $base.${^${(k)at}}; do launchctl bootout $me/$label 2>/dev/null || true; rm -f $agents/$label.plist; done }
case ${1:-} in
  install)
    book; drop; copy; mkdir -p $agents
    node=$(whence -p node)
    # zsh의 path 는 PATH 자체라 다른 이름을 쓴다.
    search=${node:h}:/usr/bin:/bin:/usr/sbin:/sbin
    for name in ${(k)at}; do
      plist=$agents/$base.$name.plist; plutil -create xml1 $plist
      plutil -insert Label -string $base.$name $plist
      plutil -insert ProgramArguments -json "[]" $plist
      for part in $home/data $name $home/code/daily.mjs --no-warnings $node; do plutil -insert ProgramArguments.0 -string $part $plist; done
      plutil -insert EnvironmentVariables -json "{}" $plist; plutil -insert EnvironmentVariables.PATH -string $search $plist
      plutil -insert StartCalendarInterval -json $at[$name] $plist
      plutil -insert ProcessType -string Background $plist
      plutil -insert StandardOutPath -string $home/$name.log $plist; plutil -insert StandardErrorPath -string $home/$name.log $plist
      launchctl bootstrap $me $plist
    done
    print "03:00 수집, 04:30 화면, 06:00 되살리기, 07:00 점검, 월 00:00 검색 점검, 일 09:00 백업. 기록: $home/<일>.log" ;;
  remove) drop; print "예약을 뺐다. 받은 자료는 $home 에 남아 있다" ;;
  run) copy; shift; name=${1:?할 일을 적으세요}; shift; node --no-warnings $home/code/daily.mjs $name $home/data "$@" ;;
  status)
    # 예약은 설치할 때 복사한 코드로 돈다. 저장소를 고친 뒤 다시 설치하지 않으면 옛 코드가 화면을 만든다.
    old=(); for file in $here/*.mjs $here/sources.json $here/place-link-review.json; do [[ $file == *.test.mjs ]] || cmp -s $file $home/code/${file:t} || old+=${file:t}; done
    (( $#old )) && print "예약이 쓰는 코드가 이 저장소와 다르다. schedule.sh install로 다시 설치한다: $old" || print "예약이 쓰는 코드는 이 저장소와 같다"
    for name in ${(k)at}; do print "$name: $(launchctl print $me/$base.$name 2>/dev/null | grep -E 'last exit|runs' | tr -s '\t\n' ' ' || true)"; tail -n 2 $home/$name.log 2>/dev/null || true; done ;;
  *) print -u2 "사용: schedule.sh install | remove | run <일> | status"; exit 2 ;;
esac
