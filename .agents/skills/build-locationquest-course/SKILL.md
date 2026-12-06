---
name: build-locationquest-course
description: LocationQuest에 새 지역 코스를 만들거나 기존 코스의 장소를 바꿀 때 쓴다. 공개 원천 자료에서 후보를 뽑아 장소를 고르고, 코스 파일(db/places)·성공 화면 이야기·코스 지도 그림을 만들고 원본과 대조한다. 지도 구역·촬영 지점·장소 그림은 build-locationquest-region, 운영 DB 등록은 register-locationquest-course가 맡는다.
---

# 공개 자료로 코스 만들기

[안내](../../../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-02](../../../PRD.md#첫-시험-범위) · 규칙: [코스 정책](../../../QUEST-COURSE-CANON.md#코스-정책) · [장소의 출처](../../../PLACE-DATA-CANON.md#공개-자료로-만든-장소의-출처) · 자료와 결과: [장소·코스 자료와 만든 과정](../../../db/places/README.md)

규칙(두 자료 15m, 뺄 시설, 정류장 비율, 촬영 지점, 거리, 제한 시간, 이야기)은 정본에 있다. 아래는 순서다. 이 스킬이 끝나면 [지도 자료 만들기](../build-locationquest-region/SKILL.md)로 지도 구역·촬영 지점·장소 그림을 만든다. `<폴더>`는 기준 폴더의 `game-map/.terrain-cache/public-data/world2`이고, 생략하면 명령이 그 자리를 찾는다. 다른 작업 폴더에서는 절대 경로를 준다.

## 1. 원천 자료를 맞춘다

```sh
python3 db/places/check_places.py <폴더> | grep '^파일'
```

- 모든 줄이 `같음`인지 본다. `없음`은 [sources.csv](../../../db/places/sources.csv)의 `get` 열로 받아 `<폴더>`에 같은 이름으로 둔다.
- 새 지역의 OpenStreetMap 구역이 없으면 `https://api.openstreetmap.org/api/0.6/map?bbox=<서>,<남>,<동>,<북>`을 `<폴더>/osm/<구역>.osm`으로 받는다.
- 새 자료를 쓰면 sources.csv에 행을 더하고 SHA-256을 적는다. 임시 폴더의 파일은 쓰지 않는다.

## 2. 후보를 뽑는다

```sh
python3 db/places/find_places.py <서> <남> <동> <북> <폴더>
```

`통과` 줄에서 다리·공원·도서관·문화유산·행정·마을회관처럼 서로 다른 종류를 고른다. `제외`, `확인 못함`은 쓰지 않는다. 정류장은 4단계에서 명령이 고르므로 여기서 적지 않는다.

## 3. 장소를 적는다

- 고른 장소를 [landmarks.csv](../../../db/places/landmarks.csv)에 한 줄씩 적는다. `entrance`는 사진에 담을 것을 `…이 보이게`로 끝낸다. 좌표는 촬영 지점 규칙대로 원본 도형에서 고른다. `record`는 원본 번호, `evidence`는 후보 줄에서 확인한 자료와 거리다.
- 새 코스면 `db/places/<파일>.json`을 같은 모양으로 만든다. `program.id`와 `course.runId`는 `python3 -c 'from uuid import uuid5, NAMESPACE_URL as N; f="<파일>"; print(uuid5(N, f"locationquest/{f}.json/program"), uuid5(N, f"locationquest/{f}.json/run"))'`로 만들고 `places`는 빈 목록으로 둔다.
- 새 코스면 `db/places/build_walks.py`의 `COURSES`에 (파일, 중심, 반경, 정류장 수, 보행로 포함이면 `"paths"`)를 더한다.

## 4. 코스 파일을 만든다

```sh
python3 db/places/build_walks.py <폴더>
git diff --stat db/places
```

코스마다 장소 수·정류장 수·거리가 출력된다. 바꾸려던 코스만 바뀌었는지 본다. 큰길 갓길 때문에 멈추면 장소를 바꾸고 다시 실행한다.

## 5. 이야기와 화면 값을 만든다

1. 확인한 사실이 있으면 [stories.csv](../../../db/places/stories.csv)에 한 줄, 출처 키, 근거 열을 적는다. 근거 열에는 숫자·하천 이름이 아닌 핵심 낱말을 이야기와 원천에 같은 글자로 `|`로 나눠 적는다. 원천이 전하는 말로 쓴 내용은 `~라고 합니다`로 끝낸다. 새 출처면 `build_notes.py`의 `SOURCES`에 더하고 원천 파일을 `sources.csv`에 적는다.
2. `python3 db/places/build_notes.py`
3. `python3 db/places/check_places.py <폴더>`가 0으로 끝나는지 본다. 새 장소는 `통과`, 새 이야기는 `확인`이어야 한다. `실패`한 이야기는 원천에 있는 낱말로 고치거나 지운다.

## 6. 코스 지도 그림을 만든다

```sh
node db/places/build_boards.mjs <폴더>
node db/places/build_share.mjs
```

새 코스 지도, 작은 그림, 촬영 지점 지도를 직접 연다. `build_share.mjs`는 코스마다 링크 미리보기 그림 `public/share/<지도>.jpg`를 만든다. 코스 화면의 공유 그림이 이 파일을 가리키므로 빠뜨리면 링크 미리보기가 깨진다. 같은 명령이 사이트 공통 그림(`public/share.jpg`)과 아이콘도 다시 쓰니, 그 파일이 바뀌었으면 되돌리고 새 코스 그림만 남긴다. 3D 지도의 촬영 지점 목록(`shots.mjs`)과 장소 그림은 [지도 자료 만들기](../build-locationquest-region/SKILL.md)의 4·5단계에서 만든다. 바꾸지 않은 코스의 그림은 `git status`에 나오지 않아야 한다. 새 동네면 [build_city.py](../../../db/places/build_city.py)의 `REGIONS`와 [동네 도장](../../../QUEST-COURSE-CANON.md#코스-정책) 목록을 함께 고친다.

## 7. 화면과 등록을 확인한다

1. 일회용 DB의 로컬 앱에서 새 코스를 열어 코스 지도, 미션 문구, 성공 화면의 이야기를 캡처해 본다.
2. 일회용 DB를 가리키고 [코스 등록](../register-locationquest-course/SKILL.md)의 2~4단계(미리 보기, `--publish`로 저장, 다시 돌리기)로 모든 장소가 `kept`, 코스의 `outcome`이 `existing`이 될 때까지 간다.
3. 코스·장소·정류장 수, 뺀 곳과 이유, 확인하지 못한 것을 [후속 기록](../../../AUDIT-FOLLOWUP.md)에, 코스 표를 [장소·코스 자료](../../../db/places/README.md#코스-17개)에 적는다.
