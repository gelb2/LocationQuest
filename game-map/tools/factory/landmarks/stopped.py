# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""멈춘 작업(병합 안 된 브랜치·stash·보관 patch·tgz)의 현재 판 적용 가능성을 읽기만 해서 판정한다.

현재 판 = 작업 폴더의 HEAD. 실제 파일은 건드리지 않고 git show·임시 색인(GIT_INDEX_FILE)·임시 폴더로만 연다.
  addedLines    patch가 더한 줄(공백만 있는 줄 제외)
  missingLines  그 가운데 같은 파일의 현재 판에 없는 줄(앞뒤 공백을 뺀 같은 줄이 없다)
  applies       git apply --check --cached(임시 색인)가 그대로 통과하는가
  conflicts     브랜치는 git merge-tree --write-tree의 충돌 파일 수
판정(decision): missingLines 0 → 이미 들어갔다 / applies true → 되살린다(그대로 적용) / 충돌 → 되살린다(손으로 합친다: 겹친 줄을 지금 판 기준으로 다시 옮긴다) /
               건물 작업이 아니면 → 건물 작업 아님. note에 이유를 적는다. 사람이 읽고 고친 판정은 JUDGE에 있다.
사용: stopped.py   → seoul/factory/landmarks/stopped-work.json"""
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

from common import HUB, OUT, compact, input_hashes, write_bundle

HEAD = os.environ.get("STOPPED_BASE", "327f75cb")
KEPT = HUB / ".local-data/worktrees-20261218"
BRANCHES = ["feat/ads-12121504", "feat/cms-12121438", "feat/gfx-forest-12131523", "feat/gfx-gwanghwamun-12131754", "feat/gfx-hongdae-20261213",
            "feat/gfx-jongno-20261213", "feat/gfx-samseong-20261213", "feat/product-12121438"]
# 코드를 읽고 정한 판정(건물 작업이 아닌 것, 다시 만들 것 등). 숫자는 위 계산이 낸다.
JUDGE = {
    "feat/ads-12121504": {"decision": "건물 작업 아님(광고 자리). 결과와 대조", "note": "강남·동대문 지상 광고 자리 4,475줄. 충돌은 game-map/public/ads/seoul-ground-sites.json 하나. 광고 자리는 P2의 ground-sites.mjs가 다시 만들므로 브랜치의 자리를 그 결과와 대조한다"},
    "feat/cms-12121438": {"decision": "되살림(그대로 적용됨)", "note": "zone_landmark_pick.py(40구역 대상 고르기) 126줄과 근거표 문서. 충돌 0. 이 명단 도구가 읽는 *-landmarks.json의 238곳을 만든 명령이다"},
    "feat/gfx-forest-12131523": {"decision": "이미 들어갔다(남은 10줄은 검사 기록 문장)", "note": "남은 줄은 evidence/verification.md 문장. 충돌 6파일은 develop이 같은 숲 코드를 뒤에 고쳤기 때문"},
    "feat/gfx-gwanghwamun-12131754": {"decision": "이미 들어갔다(남은 3줄은 검사 기록 문장)", "note": "충돌 3파일(JONGNO-LANDMARKS-CANON.md, closeups/jongno.json, hanok.js)은 develop이 광화문을 뒤에 다시 고친 것"},
    "feat/gfx-hongdae-20261213": {"decision": "되살림(그대로 적용됨)", "note": "버스킹존 석재 좌석 3단, AK플라자 노란 로고판, 홍문관 근접 자리. 충돌 0, 21줄 모두 현재 판에 없다"},
    "feat/gfx-jongno-20261213": {"decision": "이미 들어갔다", "note": "6줄 모두 현재 판에 있다(교보 색·보신각 근접 거리). 충돌 closeups/jongno.json은 같은 줄을 뒤에 고친 것"},
    "feat/gfx-samseong-20261213": {"decision": "이미 들어갔다", "note": "병합 커밋 둘뿐, 내용 차이 0"},
    "feat/product-12121438": {"decision": "건물 작업 아님(첫 화면 글)", "note": "서울 구역 이름을 지도 목록에서 읽는 첫 화면 문구 16줄. 충돌 4파일"},
    "stash jamsil-wip": {"decision": "되살림(손으로 합침)", "note": "롯데월드타워 모형(lotte-tower.js 184줄)과 잠실 명소(jamsil-landmarks.js 206줄), landmarks.json 80줄, gangnam-landmarks.js 53줄. 새 파일 둘은 그대로 옮기고 겹치는 파일(seoul-landmarks.js 등)은 지금 판 기준으로 다시 옮긴다"},
    "gfx-cityhall.patch": {"note": "남은 1줄은 city-hall.js의 중앙 칸 반폭 상수 한 줄"},
    "gfx-dongdaemun.patch": {"decision": "되살림(그대로 적용됨)", "note": "동대문 32줄이 모두 현재 판에 없다"},
    "gfx-forest.patch": {"decision": "이미 들어갔다(남은 6줄은 검사 기록 문장)", "note": "남은 6줄은 검사 기록 문장"},
    "gfx-gangnam.patch": {"note": "남은 5줄: 국립중앙도서관 근접 항목 1개, explorer.js 한 줄, seoul-landmarks.js 두 줄, capture-slot.mjs 한 줄"},
    "gfx-gwanghwamun.patch": {"decision": "이미 들어갔다(남은 6줄은 검사 기록 문장)", "note": "남은 6줄은 검사 기록 문장"},
    "gfx-hongdae.patch": {"decision": "되살림(그대로 적용됨)", "note": "6줄(홍대 근접 자리)"},
    "gfx-jongno.patch": {"decision": "이미 들어갔다(남은 7줄은 검사 기록 문장)", "note": "남은 7줄은 검사 기록 문장"},
    "gfx-look2.patch": {"decision": "빛·필름 조정. 광주 기준판 비교에서 나아질 때만", "note": "lighting-profile.json 1줄, film.js·static-cache.js·map.js의 측정용 상태 함수 12줄"},
    "gfx-samseong.patch": {"note": "남은 3줄은 explorer.js 한 줄과 seoul-landmarks.js 두 줄"},
    "graphics.patch": {"note": "남은 17줄은 보드 보기·주거 지붕 시험 줄. 같은 주제를 develop이 뒤에 다시 고쳤다"},
    "gx-board.patch": {"decision": "건물 작업 아님(보드 보기 보조)", "note": "tile-world.js·map.js의 보드 보기 줄. 지금 판과 구조가 달라 그대로 쓰지 않는다"},
    "gx-civic.patch": {"decision": "일부만 되살림", "note": "공통 현관을 넓힌 줄은 쓰지 않는다(공통 모형 금지). tgz의 seoul-subjects.test.js와 jongno-centres.json은 종로 촬영 대상 시험으로 되살린다"},
    "gx-roofs.patch": {"note": "남은 6줄은 주거 지붕 시험 import와 조건 줄"},
    "gx-theatres.patch": {"decision": "이미 들어갔다(남은 22줄은 뒤에 다시 만든 공연장이 대신)", "note": "namsan-buildings.js 16줄은 현재 판이 같은 공연장을 다른 코드로 가지고 있다(해오름극장 있음)"},
    "hd-before.patch": {"decision": "비교용 이전 판", "note": "홍문관 부위 15줄은 gfx-hongdae 이전 판이다. 이전 판 비교 그림의 입력으로만 쓴다"},
    "server.patch": {"decision": "건물 작업 아님(훅 설치)", "note": ".agents/team/ship.sh, install-git-workflow.py 훅 설치 스크립트"},
    "gx-civic.tgz": {"decision": "일부만 되살림(jongno-centres.json, seoul-subjects.test.js 두 파일)", "note": "20개 가량의 종로 건물 파일은 현재 판이 뒤에 다시 쓴 것(다름). 되살릴 것은 game-map/src/mapped/jongno-centres.json과 seoul-subjects.test.js"},
    "gx-theatres.tgz": {"decision": "되살림(namsan-theatres.test.js 한 파일)", "note": "namsan-theatres.test.js가 현재 판에 없다. 나머지는 작업 중 임시 파일"},
    "gfx-forest-before.tgz": {"decision": "비교용 이전 판", "note": "forest-shots.mjs 하나. 숲 이전 판 비교용"},
    "hd-before.tgz": {"decision": "비교용 이전 판", "note": "node_modules 링크뿐"},
    "gx-board.tgz": {"decision": "건물 작업 아님", "note": "node_modules 링크뿐"},
    "gx-roofs.tgz": {"decision": "건물 작업 아님", "note": "node_modules 링크뿐"},
    "server.tgz": {"decision": "건물 작업 아님(훅 설치)", "note": "refresh-hooks.sh"},
}


def git(*a, input_=None, env=None, check=False):
    r = subprocess.run(["git", "-C", str(HUB), *a], input=input_, capture_output=True, text=True, env={**os.environ, **(env or {})})
    return r


def added_lines(patch):
    cur, out = None, {}
    for ln in patch.splitlines():
        if ln.startswith("+++ b/"):
            cur = ln[6:]
        elif ln.startswith("+++ "):
            cur = None
        elif ln.startswith("+") and cur and not ln.startswith("+++"):
            t = ln[1:].strip()
            if t:
                out.setdefault(cur, []).append(t)
    return out


def head_lines(path, cache={}):
    if path not in cache:
        r = git("show", f"{HEAD}:{path}")
        cache[path] = {l.strip() for l in r.stdout.splitlines()} if r.returncode == 0 else None
    return cache[path]


def measure(patch):
    add = added_lines(patch)
    total = missing = 0
    files = []
    for f, ls in add.items():
        have = head_lines(f)
        m = len(ls) if have is None else sum(1 for l in ls if l not in have)
        total += len(ls)
        missing += m
        files.append({"path": f, "added": len(ls), "missing": m, "exists": have is not None})
    return total, missing, files


def applies(patch):
    with tempfile.TemporaryDirectory() as td:
        idx = os.path.join(td, "index")
        env = {"GIT_INDEX_FILE": idx}
        git("read-tree", HEAD, env=env)
        r = git("apply", "--cached", "--check", "-", input_=patch, env=env)
        return r.returncode == 0, r.stderr.strip().splitlines()[:3]


def entry(name, patch, kind, **extra):
    total, missing, files = measure(patch)
    ok, why = applies(patch)
    d = {"name": name, "kind": kind, "addedLines": total, "missingLines": missing, "applies": ok, "files": [f["path"] for f in files if f["missing"]],
         "filesDetail": files[:40], "applyError": [] if ok else why, **extra}
    if missing == 0:
        d["decision"] = "이미 들어갔다"
    elif missing <= max(5, 0.05 * total) and not ok:
        d["decision"] = f"이미 들어갔다(남은 {missing}줄은 note)"
    elif ok:
        d["decision"] = "되살림(그대로 적용됨)"
    else:
        d["decision"] = "되살림(손으로 합침)"
    d.update(JUDGE.get(name, {}))
    return d


def main():
    out = []
    for b in BRANCHES:
        patch = git("diff", f"origin/develop...{b}", "--binary").stdout
        mt = git("merge-tree", "--write-tree", "--name-only", HEAD, b)
        conflicts = [l for l in mt.stdout.splitlines() if l.startswith("CONFLICT")] if mt.returncode else []
        e = entry(b, patch, "브랜치", conflicts=len(conflicts), conflictFiles=[re.sub(r"^CONFLICT \([^)]*\): Merge conflict in ", "", c) for c in conflicts],
                  commits=len(git("rev-list", f"origin/develop..{b}").stdout.split()))
        out.append(e)
    st = git("stash", "show", "-p", "stash@{0}").stdout
    out.append(entry("stash jamsil-wip", st, "stash", base=git("log", "-1", "--format=%h %s", "stash@{0}^1").stdout.strip()))
    for p in sorted(KEPT.glob("*.patch")):
        out.append(entry(p.stem + ".patch", p.read_text(errors="replace"), "patch"))
    for t in sorted(KEPT.glob("*.tgz")):
        with tarfile.open(t) as tf:
            real = []
            for m in tf.getmembers():
                base = Path(m.name).name
                if not m.isfile() or base.startswith("._") or "node_modules" in m.name or ("/" not in m.name.lstrip("./") and base.startswith(".")) or base.startswith(".") and Path(m.name).suffix in (".log", ".pid", ".jpg", ".py", ".mjs", ".json", ""):
                    continue
                real.append(m)
            rows = []
            for m in real:
                data = tf.extractfile(m).read()
                name = re.sub(r"^\./", "", m.name)
                r = git("show", f"{HEAD}:{name}")
                rows.append({"path": name, "state": "현재 판에 없음" if r.returncode else ("같음" if r.stdout == data.decode("utf-8", "replace") else "다름")})
            new = [r["path"] for r in rows if r["state"] == "현재 판에 없음"]
            diff = [r["path"] for r in rows if r["state"] == "다름"]
            same = [r for r in rows if r["state"] == "같음"]
            out.append({"name": t.name, "kind": "tgz", "addedLines": None, "missingLines": None, "applies": None, "members": rows, "sameAsNow": len(same), "missingNow": len(new), "differsNow": len(diff),
                        "files": new + diff, "decision": "이미 들어갔다" if not new and not diff else ("되살림(없는 파일을 옮긴다)" if new else "이전 판(현재 판과 다름)"), **JUDGE.get(t.name, {})})
    ins = input_hashes([KEPT / "README.md"] if (KEPT / "README.md").exists() else [])
    write_bundle(OUT / "stopped-work.json", out, {"base": HEAD, **ins})
    for e in out:
        print(f"{e['kind']:6} {e['name']:34} added={e['addedLines']} missing={e['missingLines']} applies={e['applies']} {e['decision']}")


if __name__ == "__main__":
    sys.exit(main())
