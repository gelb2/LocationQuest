# landmarks: 서울 명소 명단, 면별 자료, 폴백 검색, 멈춘 작업 판정

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)

건물 자동 제작기 설계서 1.5·10.1~10.3·15·20·21절의 형식을 따른다. 산출물은 `game-map/.terrain-cache/seoul/factory/landmarks/`(깃 제외)에 쓴다.
파이썬은 작업 폴더 밖 가상환경(`venv-landmarks`)에서 `game-map/tools/geography/requirements.txt`와 `pillow`로 돌린다. 오래 걸리는 계산은 `heavy.sh compute`로 부른다.

| 명령 | 하는 일 | 산출 |
| --- | --- | --- |
| `gis_scan.py` | GIS건물통합정보 69만 동에서 이름 있는 30m 이상·문화시설·90m 이상 건물을 뽑는다 | `gis-candidates.jsonl` |
| `osm_scan.py` | OSM 서울 추출본에서 이름 있는 건물·명소 도형을 뽑는다 | `osm-named.jsonl` |
| `canon_scan.py` | `design/` 정본 6편에서 이름·OSM·GIS 번호·공용 사진 주소를 읽는다 | `canon.json` |
| `heritage.py list`, `details` | 국가유산청 열린 API로 서울 국가유산 목록과 상세를 받는다 | `khs-seoul-list.json`, `khs-detail.jsonl` |
| `roster.py` | 모든 원천을 합쳐 명단을 만든다. 항목마다 들어온 이유(`reasons`)와 건물 번호(OSM, GIS)를 남긴다 | `roster.json`(등급 1·2), `roster-tier3.jsonl` |
| `export_list.py` | 명단을 설계 1.5의 `list.json`으로 내보낸다 | `list.json` |
| `join_keys.py` | 구역의 명소를 명단에서 새로 읽고 건물번호를 바로잡는다. 실행기의 "명소 번호 잇기" 단계 | `list.json` |
| `linking.mjs` | 명소와 건물의 이름·용도·층수·거리를 견준다 | |
| `instances.mjs` | 규칙을 지난 건물에만 명소 모형을 세운다. 안 맞는 연결이 남으면 종료 코드 1 | `models/<구역>/`, `models/links-<구역>.json` |
| `photo_inventory.py` | 가진 사진을 모두 찾아 해시·크기를 적는다 | `photos-index.json` |
| `photo-annotations.json` | 사진을 직접 열어 건물·면·같은 건물 근거(간판·주소·길 모양·옆 건물 가운데 둘)를 적은 것(저장소에 커밋). `missing`은 사진 파일이 없어진 날이고, 그 사진은 근거로 쓰지 않는다 | |
| `refs.py run --zone <구역>` | 1~7단계를 면마다 차례로 찾고 장부에 적는다 | `searches.jsonl`, `references.json`, `photos/<명소>/` |
| `review.py apply` | 열어 본 판정(reviews.json: 면·같은 건물 근거·거절 사유)을 장부에 적는다 | `references.json` |
| `migrate_ids.py` | 명단을 다시 만들어 번호가 바뀐 뒤 장부·사진 폴더·판정의 옛 번호를 새 번호로 옮긴다 | |
| `find_category.py` | 위키미디어 공용 분류의 사진을 받아 열어 볼 후보로 모은다 | `find-<이름>.json`, `photos/find/` |
| `photo_tasks.py` | facts의 find 칸에서 일반 건물 사진 작업을 만들고 공개 사진을 격자로 찾는다 | `photo-tasks/` |
| `faces.py` | 장부에서 명소별 면 현황을 센다 | `faces.json` |
| `stopped.py` | 멈춘 작업을 읽기만 해서 적용 가능성을 판정한다 | `stopped-work.json` |
| `test_landmarks.py` | 장부 규칙·면 판정·형식 시험 | |

규칙: 앞 단계 기록이 없으면 다음 단계 자료 등록을 거절한다. 같은 건물 확인이 ok가 아니거나 카메라 시선이 옆 건물에 먼저 닿는 자료는 면을 채운 것으로 세지 않는다. 호출 오류는 `blocked`로 적는다. 받은 사진은 캐시에만 둔다.
