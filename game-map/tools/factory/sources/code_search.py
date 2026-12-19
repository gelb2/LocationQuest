"""Split the Seoul sources into those today's code already reads and those it never opens, by searching the code (no execution).

Usage: code_search.py [--out code-status.json]
For each registered file the search looks in the tracked code (.py .mjs .js .cjs .ts .sh) and in game-map/geodata/cities.json for
  path    the file's path (with or without the leading `seoul/`)
  name    its file name (8 characters or more), for a shapefile part its stem (cache and repository files; a team or local file is searched by its path only)
A hit in cities.json or a map tool (game-map/tools/geography, src/features/manage-sources/seoul/get_*, cut_osm) means the tile build reads it (`build`);
zone_places / zone_landmarks / zone_split mean the place lists read it (`places`); zone_layers only counts shapes (`count`); a check under
verification/ only guards its hash (`check`). Files with no hit are `never`; a Markdown rules file named only in comments is `doc`. The result carries the plan text for each group.
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import groups
import registry as R

HERE = Path(__file__).resolve().parent
TOP = HERE.parents[3]
EXT = (".py", ".mjs", ".js", ".cjs", ".ts", ".sh")
SKIP = ("node_modules/", ".next/", "records/", "game-map/tools/factory/", "evidence/", "game-map/public/", "design-review/")
TEST = re.compile(r"(^|/)(test_[^/]*|[^/]*\.test\.[a-z]+|[^/]*_test\.[a-z]+)$")

PLAN = {
    "vworld": "건물의 윤곽, 높이, 층수, 용도, 구조, 준공, 이름을 건물 층의 기준으로 쓴다. 지금 코드는 29열 가운데 10열만 읽는다.",
    "register-title": "건물의 높이, 층수, 지붕, 구조, 주소, 이름. 지금 코드는 층수·높이·지붕만 가져가고 용도·구조·사용승인일·연면적은 읽지 않는다.",
    "register-basic": "필지 단위 건물명 3,337,038행. 건물 이름이 빈 건물의 이름과 도로명주소.",
    "ngii-building": "건물의 층수, 윤곽, 이름. 높이가 추정값인 건물의 층수 하한과 이름의 두 번째 원천.",
    "ngii-sums": "연속수치지도 ZIP 64개의 SHA-256을 시작 검사가 확인한다.",
    "ngii-wall": "담장(656,076)·옹벽(156,355, 높이 있음)·절토(8,570)·도로분리대(4,508)를 시설 층의 담장·울타리·옹벽·분리대로 채운다.",
    "ngii-road": "실제 도로면(도로경계 334,961), 보도와 자전거길(129,514), 고가·다리의 이름과 폭, 터널 입구를 도로 층에 더한다.",
    "ngii-rail": "철길과 역 시설을 시설 층에 더한다.",
    "ngii-water": "하천경계 1,803, 실폭하천 683, 호수·저수지 2,018, 하천중심선 19,857, 제방 11,385를 지면 층의 물과 제방으로 더한다.",
    "ngii-facility": "시설 면과 점, 바깥 계단 39,410개를 시설 층에, 문화재·성·비석·탑 등을 명소 후보로 쓴다.",
    "ngii-land": "등고선·표고점으로 지면 높이를 교차 확인하고, 독립수(보호수)와 경지 경계를 나무·지면 층에 쓴다.",
    "ngii-name": "시도·시군구·읍면동·도곽·지명·산 이름을 지면 층의 동네 이름과 자료 범위로 쓴다.",
    "osm": "길, 자전거길, 건물 보충, 시설. 한국 전체 파일은 조각별 추출본을 자르는 입력이다.",
    "shops": "서울 상가 552,422행의 1층 업종·간판·층수 하한을 간판 층과 건물 용도에 쓴다.",
    "entrances": "출입구 자리, 문 종류, 계단, 차고, 시설 용도를 건물 층의 입구 부품과 용도에 쓴다.",
    "stops": "정류장과 표지 번호를 시설 층과 촬영 지점에 쓴다.",
    "lamps": "구별 보안등·가로등을 시설 층에 쓴다. 주소만 있는 영등포·서대문·구로 자료는 대장의 도로명·지번으로 자리를 찾는다. 도봉은 위도와 경도 열이 바뀌어 있다.",
    "street-things": "소화전, 자전거 거치대, 중앙분리대의 종류, 벤치, 분전함을 시설 층에 쓴다.",
    "trees": "가로수, 큰 나무의 높이와 수관 너비, 녹지대, 숲 종류, 가로수길의 수종을 나무 층에 쓴다.",
    "humps": "과속방지턱의 높이와 자리를 도로 층에 쓴다.",
    "slopes": "옹벽과 비탈의 높이와 자리를 시설 층에 쓴다.",
    "road-marks": "노면표시, 차선, 안전지대, 전용차로를 도로 층 도색에 쓴다.",
    "signals": "신호등의 수와 방향, 제어기, 지주, 도로표지를 시설 층에 쓴다. 신호 관련 정보 113,606행은 지금 쓰는 44,020행 파일보다 크다.",
    "crossings": "횡단보도 면, 관리대장의 크기, 면이 없는 번호의 자리와 종류를 도로 층에 쓴다.",
    "road-face": "도로면, 자동차전용도로, 고속도로 외곽선, 길 이름별 폭을 도로 층에 쓴다.",
    "bridges": "다리와 육교의 면, 폭, 길이, 통행 높이를 도로 층에 쓴다.",
    "parking": "공영주차장 2,248곳의 바닥 면과 이름을 시설 층에 쓴다.",
    "paths": "보행길, 지하도, 역 리프트와 승강기, 순성길, 둘레길, 길 관광을 도로 층과 명소 후보에 쓴다.",
    "parks": "공원과 녹지 면, 이름을 지면 층과 촬영 지점에 쓴다.",
    "water": "하천구역, 물, 제방 높이와 비탈, 유수지를 지면 층에 쓴다.",
    "contour": "지면 높이와 표고점 확인. 서울시 경사도 묶음의 등고선 13,704선은 등고선 8,570선보다 넓은 범위라 가장자리를 채운다.",
    "dem": "수면 기준과 먼 땅의 높이.",
    "admin-dong": "동네 이름과 구역 분할.",
    "landmark-lists": "명단, 시설 종류, 문화재 구역, 역 이름을 명소 단계에 쓴다.",
    "landmark-evidence": "구역별 랜드마크 후보(이름·윤곽·층수)를 명소 단계에 쓴다.",
    "place-candidates": "구역의 조각 범위와 촬영 지점으로 쓴다.",
    "photos": "명소 자료로 쓴다.",
    "team-photos": "명소 자료, 같은 건물의 이전 판 비교, 사진의 출처로 쓴다.",
    "team-captures": "남산·종로·공원 작업의 이전 캡처와 받은 기록을 명소의 이전 판 비교와 출처로 쓴다.",
    "notes": "적힌 번호의 자료가 등록부에 있는지 시작 검사가 확인한다. 보행자전용도로 15147477은 파일이 없다.",
    "forest": "숲 종류 격자(비오톱 유형도 이전판 포함).",
    "floor-reference": "남산 디오라마 하한. 완성된 지도와 같은 구도로 대조한다.",
    "user": "사용자가 싫다고 한 외곽 화면. 판정 그림.",
    "stopped-work": "멈춘 작업의 되살리기와 자료 목록.",
    "landmark-canon": "명소 모형 규칙 문서(부위 표).",
    "map-lists": "서울 명소·시설물 목록. 지도가 만드는 명소의 위치와 종류.",
    "closeups": "사진의 카메라 값(방위·거리·시야각)으로 같은 구도의 비교 그림을 만든다.",
}


def code_files():
    out = subprocess.run(["git", "-C", str(TOP), "ls-files"], capture_output=True, text=True, check=True).stdout.splitlines()
    res = []
    for f in out:
        if any(f.startswith(s) or ("/" + s) in f for s in SKIP) or TEST.search(f):
            continue
        if f == "game-map/geodata/cities.json" or f.endswith(EXT):
            res.append(f)
    return res


def kind_of(f):
    if f == "game-map/geodata/cities.json" or f.startswith("game-map/tools/geography/") or "manage-sources/seoul/get_" in f or f.endswith("cut_osm.py") or f.startswith("game-map/tools/") or f.startswith("game-map/src/"):
        return "build"
    if re.search(r"zone_(places|landmarks|split)\.py$|seoul_landmarks\.py$|build-seoul-places\.py$|db/places/", f):
        return "places"
    if f.endswith("zone_layers.py"):
        return "count"
    if f.startswith("verification/") or f.startswith(".agents/"):
        return "check"
    return "build"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()
    reg = R.load()
    rts = R.root_paths(reg)
    m = R.Matcher(reg)
    files = code_files()
    text = {f: (TOP / f).read_text(encoding="utf-8", errors="replace").splitlines() for f in files if (TOP / f).exists()}
    blobs = {f: "\n".join(ls) for f, ls in text.items()}
    status = {}
    by_group = {}
    for r, p, _ in R.walk(reg, rts):
        try:
            g = m.group_of(r, p)
        except KeyError:
            continue
        base = p.rsplit("/", 1)[-1]
        stem = base.rsplit(".", 1)[0]
        paths = {p, p[len("seoul/"):]} if p.startswith("seoul/") else {p}
        if p.startswith("game-map/"):
            paths.add(p[len("game-map/"):])
        names = ({base} | ({stem} if re.search(r"\.(shx|dbf|prj|cpg)$", p) else set())) if r in ("cache", "repo") else set()
        hits = []
        wanted = [x for x in paths if len(x) > 12] + [x for x in names if len(x) >= 8]
        for f, ls in text.items():
            if not any(x in blobs[f] for x in wanted):
                continue
            for i, line in enumerate(ls, 1):
                if any(x in line for x in paths if len(x) > 12) or any(x in line for x in names if len(x) >= 8):
                    hits.append((f, i))
        kinds = sorted({kind_of(f) for f, _ in hits})
        if not hits:
            st = "never"
        elif p.endswith(".md"):
            st = "doc"  # a rules document named in code comments is not read by the code
        elif "build" in kinds:
            st = "build"
        elif "places" in kinds:
            st = "places"
        elif "count" in kinds:
            st = "count"
        else:
            st = "check"
        status[f"{r}:{p}"] = {"group": g["id"], "status": st, "readers": [f"{f}:{i}" for f, i in hits[:4]]}
        by_group.setdefault(g["id"], {}).setdefault(st, 0)
        by_group[g["id"]][st] += 1
    out = {"v": 1, "searched": len(text), "groups": {gid: {"files": by_group.get(gid, {}), "plan": PLAN.get(gid, "")} for gid in [g["id"] for g in reg["groups"]]}, "files": status}
    path = args.out or HERE / "code-status.json"
    path.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for gid, v in out["groups"].items():
        print(f"{gid:<18}{v['files']}")


if __name__ == "__main__":
    main()
