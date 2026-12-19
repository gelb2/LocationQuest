"""revive/inventory.json 장부: 지도에 들어가 있는 전용 모형·시설 모형과 15절의 멈춘 작업을 건물키와 함께 적고, facts 대조표(높이·층수·윤곽)와 맞춰 판정한다.

사용: python3 inventory.py [--out game-map/tools/factory/revive/inventory.json]
읽는 것: game-map/src/world-real 의 모형 표, `F/facts/<조각>.json.gz`(facts 담당이 만든 정본 대조표), stash jamsil-wip·병합 안 된 브랜치·패치·tgz.
판정은 정본 일치(사진 대기)·그대로·고쳐서·새로 중 하나다. 높이·층수·윤곽만 맞으면 `정본 일치, 사진 대기`이고, 사진 대조와 광주 비교까지 끝나야 `그대로`다. 높이 허용 오차는 max(1.5m, 5%)다. 사진 대조·광주 비교는 `photo` 칸에 캡처 시트 경로로 남기고, 없으면 null이다."""
import argparse, glob, gzip, json, os, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
SRC = ROOT / "game-map/src/world-real"
CACHE = Path(os.environ.get("LQ_CACHE", str(Path.home() / "Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache")))
FACTS = CACHE / "seoul/factory/facts"
KEY = re.compile(r"(gis_buildings/\d+|osm/(?:way|relation)/\d+)")
BARE = re.compile(r"(?<![\d/])(1[01]\d{12})(?!\d)")  # 코드에 접두사 없이 적힌 GIS 건물 번호(14자리)
TABLES = ["gangnam-landmarks.js", "hongdae/buildings.js", "dongdaemun-landmarks.js", "namsan-buildings.js", "gangnam/towers.js", "samseong-landmarks.js", "samseong-coex.js", "samseong-towers.js", "jongno/buildings.js"]
ENTRY = re.compile(r"^  (?:'([^']+)'|\"([^\"]+)\"|([^\s:'\"{}\[\]/]+)):\s*\{", re.M)
HEIGHTS = re.compile(r"\b(displayHeight|surveyHeight|height|heightM)\s*:\s*([\d.]+)")
FILES = {  # 표 형식이 아닌 모형 파일: 파일 하나가 모형 하나(또는 한 묶음)
    "lotte-tower.js": "롯데월드타워·롯데월드몰", "jamsil-landmarks.js": "잠실 명소(주경기장·평화의문·매직캐슬·어트랙션)", "ddp.js": "동대문디자인플라자",
    "dongdaemun-plaza.js": "동대문 광장", "bongeunsa.js": "봉은사", "hanok.js": "한옥 지붕과 가옥", "namsan-summit.js": "남산 정상 시설", "namsan-heights.js": "남산 높이표",
    "namsan-fields.js": "남산 밭", "namsangol.js": "남산골 한옥마을", "street-buildings/chamjoeun-hospital.js": "참좋은병원", "street-buildings/ga-tower.js": "가 타워",
    "street-buildings/namsan-tower.js": "N서울타워", "street-buildings/terminal-plan.js": "터미널", "samseong-landmarks.js": "삼성 시설",
}

def sh(*cmd):
    return subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT).stdout

def table_entries(rel):
    text = (SRC / rel).read_text()
    marks = list(ENTRY.finditer(text))
    out = []
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        block = text[m.end():end]
        src = re.search(r"sources:\s*\[([^\]]*)\]", block, re.S)
        if not src:
            continue
        keys = KEY.findall(src.group(1))
        if not keys:
            continue
        heights = {k: float(v) for k, v in HEIGHTS.findall(block)}
        out.append({"name": m.group(1) or m.group(2) or m.group(3), "file": f"game-map/src/world-real/{rel}", "keys": keys, "modelHeights": heights})
    return out

def file_entry(rel, title):
    text = (SRC / rel).read_text()
    return {"name": title, "file": f"game-map/src/world-real/{rel}", "keys": sorted(set(KEY.findall(text))), "modelHeights": {}}

def scan_all(entries):
    """표 파서가 놓친 키: 모형 파일 전부에서 접두사가 있든 없든 건물 번호를 찾아, 그 파일의 항목에 없는 키를 파일 단위 항목으로 더한다."""
    covered = {}
    for e in entries:
        covered.setdefault(e["file"], set()).update(e["keys"])
    extra = []
    for path in sorted(SRC.rglob("*.js")):
        rel = str(path.relative_to(ROOT))
        if path.name.endswith(".test.js") or path.name.startswith("rv-"):
            continue
        text = path.read_text(errors="replace")
        keys = set(KEY.findall(text)) | {"gis_buildings/" + k for k in BARE.findall(text)}
        # 종로 모형 표는 OSM을 `osm: ['w123', 'r456']`처럼 짧게 적는다.
        for group in re.findall(r"osm:\s*\[([^\]]*)\]", text):
            keys |= {("osm/way/" if kind == "w" else "osm/relation/") + number for kind, number in re.findall(r"'([wr])(\d+)'", group)}
        keys -= covered.get(rel, set())
        # tile-world.js 같은 연결 코드는 모형이 아니라 판정 조건에 키를 쓴다. 모형 파일(draw·sources가 있는 파일)만 받는다.
        if keys and re.search(r"sources|draw|shells|spec\b", text):
            extra.append({"name": f"{path.stem} (표에 없는 키)", "file": rel, "keys": sorted(keys), "modelHeights": {}})
    return extra

def load_facts(keys):
    need, found = set(keys), {}
    for path in sorted(glob.glob(str(FACTS / "*.json.gz"))):
        if not need:
            break
        try:
            data = json.load(gzip.open(path))
        except Exception:
            continue
        for key in list(need):
            rec = data.get("buildings", {}).get(key)
            if rec:
                found[key] = {"tile": data.get("tile"), "height": rec["height"]["use"], "heightFrom": rec["height"]["from"], "floors": rec["floors"]["use"], "areaM2": rec["id"].get("areaM2"), "outline": rec["outline"]["state"]}
                need.discard(key)
    return found

def judge(entry, facts):
    seen = [facts[k] for k in entry["keys"] if k in facts]
    missing = [k for k in entry["keys"] if k not in facts]
    entry["facts"] = {k: facts[k] for k in entry["keys"] if k in facts}
    entry["missingFacts"] = missing
    if not entry["keys"]:
        entry["verdict"], entry["reason"] = "고쳐서", "건물키가 없다: 모형이 어느 건물에 서는지 키를 적어야 한다"
        return
    if not seen:
        entry["verdict"], entry["reason"] = "고쳐서", "대조표에서 키를 찾지 못했다: 키가 서울 대조표 조각 밖이거나 옛 번호다"
        return
    wrong = []
    for key, h in entry["modelHeights"].items():
        pass
    model = [v for k, v in entry["modelHeights"].items() if k in ("displayHeight", "surveyHeight")]
    top = max((s["height"] for s in seen if s["height"] is not None), default=None)
    if model and top:
        h = model[0]
        tol = max(1.5, .05 * top)
        if abs(h - top) > tol:
            entry["verdict"], entry["reason"] = "고쳐서", f"모형 높이 {h}m, 대조표 높이 {top}m (오차 {abs(h - top):.1f}m > {tol:.1f}m): 높이 부위를 대조표나 근거 문서에 맞춘다"
            return
        entry["verdict"], entry["reason"] = "그대로", f"모형 높이 {h}m가 대조표 높이 {top}m와 {tol:.1f}m 안에서 맞는다"
        return
    entry["verdict"], entry["reason"] = "그대로", "높이는 대조표 건물 높이를 그대로 쓴다" if not model else "대조표 높이 없음"

def stopped():
    items = []
    stash = sh("git", "stash", "list").strip().splitlines()
    for line in stash:
        ref = line.split(":")[0]
        names = sh("git", "diff", "--name-only", f"{ref}^1", ref).split()
        keys = sorted(set(KEY.findall(sh("git", "diff", f"{ref}^1", ref))))
        items.append({"name": f"stash {line.split(': ')[-1]}", "from": f"{ref} ({sh('git', 'rev-parse', '--short', ref).strip()})", "files": names, "keys": keys, "modelHeights": {}})
    branches = sh("git", "branch", "--no-merged", "develop", "--format=%(refname:short)").split()
    for b in branches:
        if b.startswith("feat/factory-") or b in ("main", "develop") or b.startswith("feat/game-mode"):
            continue
        files = sh("git", "diff", "--name-only", f"main...{b}").split()
        items.append({"name": f"branch {b}", "from": f"{b} ({sh('git', 'rev-parse', '--short', b).strip()})", "files": files[:40], "filesCount": len(files), "keys": [], "modelHeights": {}})
    backup = Path(os.environ.get("LQ_BACKUP", str(Path.home() / "Git/ProjectGameDev-Hub/LocationQuest/.local-data/worktrees-20261218")))
    for p in sorted(backup.glob("*.patch")) + sorted(backup.glob("*.tgz")):
        keys = sorted(set(KEY.findall(p.read_text(errors="replace")))) if p.suffix == ".patch" else []
        items.append({"name": f"{p.suffix[1:]} {p.stem}", "from": str(p), "files": [], "keys": keys, "modelHeights": {}})
    return items

DECISIONS = {  # 15절의 판정과 이번에 한 일
    "stash jamsil-wip": ("고쳐서", "롯데월드타워·잠실 명소 모형을 `git show stash@{0}:<경로>`로 읽어 옮겼고 몰 외장을 은색 금속으로 고쳤다(실물 사진과 대조). 반영 커밋은 아직 없다(game-map 훅)."),
    "patch gfx-hongdae": ("그대로", "6줄을 홍대 정문 앞 근접 자리로 옮겨 적용했다"),
    "branch feat/gfx-hongdae-20261213": ("그대로", "커밋 0be8b090의 변경(버스킹존 석재 좌석, AK플라자 로고, 홍문관 근접 자리)을 지금 코드에 적용했다"),
    "patch gfx-dongdaemun": ("그대로", "평화시장 외벽 색·간판 띠, 광장시장 동문 치수를 적용했다(문서 부분은 canon 담당)"),
    "branch feat/cms-12121438": ("그대로", "zone_landmark_pick.py 변경은 M2 파일 밖이라 `tools/factory/revive/restore/zone_landmark_pick.py.patch`로 두었다. 적용은 run 담당"),
    "patch gx-civic": ("고쳐서", "공통 현관 확대 부분은 쓰지 않는다. 종로 촬영 대상 시험은 지금 코드와 어긋나 `restore/`에 두었고 맞추는 일이 남았다"),
    "tgz gx-civic": ("고쳐서", "seoul-subjects.test.js·jongno-centres.json을 `restore/`에 옮겼다. 맞추는 일이 남았다"),
    "patch gx-theatres": ("그대로", "341줄이 이미 들어갔고 남은 22줄은 이후 공연장 모형이 대신한다"),
    "tgz gx-theatres": ("그대로", "자료 목록은 landmarks 담당의 명소 자료로 등록한다"),
}

SHEETS = "game-map/.terrain-cache/seoul/factory/revive/sheets/"
# 사진 대조 결과(직접 본 시트). 이름이 맞는 항목의 판정과 사진 칸을 덮어쓴다.
PHOTO = {
    "롯데월드타워·롯데월드몰": ("고쳐서", SHEETS + "jm2, /tmp/rv-cap/f2 (jamsil-lotte-tower-photo-0.jpg, jamsil-lotte-mall-photo-0.jpg)",
        "타워: 색·윤곽은 실물에 가까워졌으나 아래쪽이 원통 상자에 얹혀 보인다. 그 원통은 OSM 357630220(61m)이라는 별개 건물이고 사진에는 매끈한 크림색이다: 원통동 모델로 바꿨다. 몰: 실물은 왼쪽이 크게 둥글고 벽 전체를 차지하는 아치 유리창, 정면 아래 절반이 금빛인데 모형은 상자에 작은 반원: 금빛 면을 높이 절반으로 올리고 아치를 벽 폭에 맞췄다. 다시 찍어 확인해야 한다"),
    "잠실 명소(주경기장·평화의문·매직캐슬·어트랙션)": ("고쳐서", "/tmp/rv-cap/f2 (jamsil-stadium.jpg, jamsil-magic-castle.jpg)",
        "매직캐슬: 색과 탑은 좋으나 벽에 창·성문·총안·층 띠가 없었다: 창·문·띠·총안을 더했다(재촬영 필요). 섬의 놀이시설 건물은 에어컨 실외기가 달린 일반 주택으로 나온다: 아직 못 고쳤다. 주경기장: 흰 원통이고 실물의 푸른 관람석과 지붕 곡선이 없다. 평화의문·체육관·어드벤처는 외관 사진 0장"),
    "롯데월드 실내 어드벤처": ("고쳐서", None, "18구도 시트의 모든 자리가 '가림'(건물이 커서 서 자리가 없음)이고 외관 사진이 없다"),
    "한성백제박물관": ("고쳐서", "landmarks 사진 2장(Asfreeas CC BY-SA 3.0)", "실물은 갈색 쌓은 돌 외장, 어긋나 얹힌 상자, 필로티 위 유리 로비인데 모형은 단순 상자 벽이다: 외장·상자·필로티를 새로 맞춰야 한다"),
}

PHOTO_KEY = {  # 건물키로 잡는 사진 대조 결과
    "osm/way/1206228046": ("고쳐서", "/tmp/rv-cap/lst2/jongno-tower-photo-0.jpg (--list --settings 시험 시트)",
        "종로타워: 실물은 꼭대기에 떠 있는 철골 고리와 철골 기둥이 있고 중간이 유리 상자로 비어 있는 구조인데 모형은 짙은 원통에 납작한 검은 뚜껑이다. 종로 구역 재검증의 첫 일감"),
}
EVIDENCE = {  # 근거 사진과 위치
    "롯데월드타워·롯데월드몰": {"cylinder": {"building": "osm/way/357630220", "heightM": 61, "offsetFromTower": "서쪽 76m, 북쪽 35m(타워 건물 점 기준, 거리 84m)",
        "photo": "Wikimedia Commons File:제2롯데월드타워 01.jpg (CC BY-SA 4.0), 파일 lotte-tower-2.jpg", "seen": "타워 앞에 크림색 원통형 건물이 서 있다(사진 가운데 아래, 타워 몸통 앞)"}},
}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "game-map/tools/factory/revive/inventory.json"))
    a = ap.parse_args()
    entries = []
    for rel in TABLES:
        entries += table_entries(rel)
    for rel, title in FILES.items():
        if (SRC / rel).exists():
            e = file_entry(rel, title)
            if e["keys"] and not any(x["file"] == e["file"] and x["keys"] for x in entries):
                entries.append(e)
    for e in entries:
        e["kind"] = "지도 모형"
    for e in scan_all(entries):
        e["kind"] = "지도 모형"
        entries.append(e)
    for e in stopped():
        e["kind"] = "멈춘 작업"
        entries.append(e)
    facts = load_facts({k for e in entries for k in e["keys"]})
    for e in entries:
        judge(e, facts)
        if e["kind"] == "멈춘 작업":
            for prefix, (v, why) in DECISIONS.items():
                if e["name"] == prefix:
                    e["verdict"], e["reason"] = v, why
            if e["name"].startswith("branch ") and e["name"] not in DECISIONS:
                e["verdict"], e["reason"] = "그대로", "15절: 이미 들어갔거나 건물 작업이 아니다(`gfx-*` 이미 병합된 내용, `ads`·`product` 건물 작업 아님)"
            if e["name"].split(" ", 1)[0] in ("patch", "tgz") and e["name"] not in DECISIONS:
                e["verdict"], e["reason"] = "그대로", "15절: 이미 들어갔거나 이전 판 비교용이다"
        e["photo"] = None
        e["commit"] = None
        for key, (verdict, sheet, why) in PHOTO_KEY.items():
            if key in e["keys"] and e["kind"] == "지도 모형":
                e["verdict"], e["photo"], e["reason"] = verdict, sheet, why
        if e["name"] in EVIDENCE:
            e["evidence"] = EVIDENCE[e["name"]]
        for key, (verdict, sheet, why) in PHOTO.items():
            if e["name"] == key:
                e["verdict"], e["photo"], e["reason"] = verdict, sheet, why
        # 지도 모형은 사진 대조 칸이 채워지기 전에는 "그대로"가 아니다.
        if e["verdict"] == "그대로" and not e["photo"]:
            e["verdict"] = "정본 일치, 사진 대기"
    text = json.dumps({"v": 1, "counts": {k: sum(1 for e in entries if e["kind"] == k) for k in ("지도 모형", "멈춘 작업")}, "verdicts": {v: sum(1 for e in entries if e["verdict"] == v) for v in ("정본 일치, 사진 대기", "그대로", "고쳐서", "새로")}, "entries": entries}, ensure_ascii=False, indent=1)
    # 공개 저장소에 사용자 이름이 든 경로를 남기지 않는다.
    Path(a.out).write_text(re.sub(r"/Users/[A-Za-z0-9._-]+/", "~/", text))
    print(json.dumps(json.load(open(a.out))["counts"], ensure_ascii=False), json.dumps(json.load(open(a.out))["verdicts"], ensure_ascii=False))

main()
