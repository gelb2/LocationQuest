# revive (M2)

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · [지형 데이터 정본](../../../../design/TERRAIN-DATA-CANON.md)

멈춘 작업을 되살린 기록과 복원 자료.

- `restore/seoul-subjects.test.js`, `restore/jongno-centres.json`: gx-civic.tgz의 종로 촬영 대상 시험. 지금 코드와 맞지 않는 불러오기(`buildingLocations`, `buildings`, `heritageGate`)가 있어 `game-map/src/`에 두면 실패한다. 맞출 담당이 `src/`로 옮긴다.
- `restore/zone_landmark_pick.py.patch`: 브랜치 `feat/cms-12121438`의 `src/features/manage-sources/seoul/zone_landmark_pick.py` 변경. 고칠 파일이 M2 밖이라 패치로만 둔다.
- `sample/`: `closeups.mjs --list --settings` 시험 입력(종로타워 한 건, 사진 한 장, 빈 설정 폴더).

시험 명령: `node game-map/tools/closeups.mjs <출력> --list game-map/tools/factory/revive/sample/list.json --settings game-map/tools/factory/revive/sample/settings --photos <사진 폴더>`
