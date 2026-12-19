"""구역 하나를 자료 읽기부터 지도에 넣기까지 명령 하나로 만든다: npm run factory -- run --zone <구역>.

차례는 modules.json의 `line`이다. 앞의 다섯 단계(read, tiles, facts, correct, join)와 마지막 검사(check)는 이 파일의 함수이고 나머지는 `line`에 적힌 명령이다.
- 이미 지도에 서 있는 조각은 조각 파일을 바꾸지 않고 설정·명소만 더한다. 지도에 없는 조각은 원자료에서 만든다(tiles.py). --fresh는 구역의 조각을 원자료에서 다시 만든다.
- 조각마다 돌리는 단계는 한꺼번에 부르고, 실패하면 조각 하나씩 다시 부른다. 그래도 안 되는 조각만 빼고 나머지는 끝까지 간다.
- --failed는 앞 실행에서 안 된 조각만 다시 만든다.
- 사람이나 AI를 기다리는 단계는 없다. 빈 값은 대조표의 사다리와 이웃 투표, 지도 조각의 값으로 채우고 무엇으로 채웠는지 장부(F/run/line/<구역>.json)에 적는다.
- 흐린 벽, 쏠린 외벽, 옆집과 같은 외벽, 항공 사진과 다른 지붕은 look과 screen이 찾아 최대 세 번 고친다.
- 안 된 조각과 겉모습에서 남은 것이 하나도 없을 때만 0으로 끝난다."""
import gzip
import json
import os
import shutil
import subprocess
import time
from collections import Counter
from pathlib import Path

import jsonio
import tiles as tilemod
import zones
from paths import CACHE, F, GAME_MAP, HERE, MODULES, PUBLIC_TILES, REPO, RUN

FACTORY = HERE.parent
FACTS = RUN / "line" / "facts"
# 외벽을 정한 줄(shape의 why.facade)을 사다리 단계로 묶는다. 앞이 가장 믿을 자료다.
LADDER = (("1", "1 OSM 벽 재료·색"), ("2", "2 대장의 외벽 낱말"), ("2b", "2 대장의 벽돌 구조"), ("14a", "5 둘레 60m 건물의 투표"), ("14b", "6 상가 여부만 보고 정함"))


def rung(rule):
    rule = rule.split("/")[0]
    for name, text in LADDER:
        if rule == name:
            return text
    return "4 구조·연도·층수로 용도를 어림" if rule.endswith("i") else "3 대장의 용도·구조·연도·층수"


def venv(name):
    path = F / "venvs" / f"venv-{name}" / "bin" / "python"
    return str(path) if path.is_file() else tilemod.python()


def map_index():
    return json.loads((PUBLIC_TILES / "index.json").read_text())


class Line:
    def __init__(self, zone, log=print, failed=False, fresh=False):
        self.zone, self.log, self.fresh = zone, log, fresh
        self.file = RUN / "line" / f"{zone}.json"
        self.before = json.loads(self.file.read_text()) if self.file.is_file() else {}
        self.all = zones.tiles_of(zone)
        self.wanted = [t for t in self.all if t in self.before.get("failed", {})] if failed else list(self.all)
        self.bad, self.steps, self.notes, self.left = {}, [], {}, []
        self.work = tilemod.work_dir(zone)
        self.text = RUN / "line" / f"{zone}.log"
        os.environ.update({"LQ_FACTORY_CACHE": str(CACHE), "FACTORY_CACHE": str(CACHE), "LQ_TERRAIN_CACHE": str(CACHE), "LQ_CITY": "seoul", "PYTHONWARNINGS": "ignore",
                           "LQ_FACTORY": str(F), "LQ_SOURCES": str(FACTORY / "sources"), "LQ_HEAVY": str(HERE / "heavy.sh"), "LQ_FACTORY_HEAVY": str(HERE / "heavy.sh"), "LQ_PYTHON": venv("layers"), "LQ_FACTORY_PY": venv("run"),
                           "LQ_TILES_DIRS": f"{self.work / 'public' / 'tiles'}:{PUBLIC_TILES}"})

    @property
    def good(self):
        return [t for t in self.wanted if t not in self.bad]

    def fail(self, tile, step, why):
        self.bad[tile] = {"단계": step, "이유": str(why)[-400:]}
        self.log(f"    {tile} 실패({step}): {str(why)[-200:]}")

    def call(self, command, cwd=FACTORY, env=None, heavy=True, codes=(0,)):
        """명령 하나. (됐는지, 나온 글)"""
        command = tilemod.heavy([str(c) for c in command]) if heavy else [str(c) for c in command]
        done = subprocess.run(command, cwd=cwd, env={**os.environ, **(env or {})}, capture_output=True, text=True)
        with open(self.text, "a") as stream:
            stream.write("$ " + " ".join(command)[:2000] + f"\n{done.stdout}{done.stderr}\n종료 코드 {done.returncode}\n")
        ok = done.returncode in codes
        return ok, (done.stdout if ok else done.stderr or done.stdout).strip()

    def each(self, name, make, outputs, **options):
        """조각 단계: 한꺼번에 부르고, 안 되면 하나씩. 나와야 할 파일이 없으면 그 조각이 실패다."""
        tiles = self.good
        if not tiles:
            return ""
        ok, said = self.call(make(tiles), **options)
        if not ok:
            self.log(f"    {name}: 한꺼번에 부른 것이 멈춰 조각 하나씩 다시 부른다 ({said.splitlines()[-1][:160] if said else ''})")
            for tile in tiles:
                fine, why = self.call(make([tile]), **options)
                if not fine:
                    self.fail(tile, name, why)
        for tile in self.good:
            missing = [str(path) for path in outputs(tile) if not path.is_file()]
            if missing:
                self.fail(tile, name, "나온 파일 없음: " + Path(missing[0]).name)
        return said

    # -- 단계 ---------------------------------------------------------------------------------------------------------------------
    def read(self):
        """자료 등록부를 훑는다. 등록부와 다른 파일은 장부에 적고, 만드는 데 꼭 필요한 파일이 없으면 그 단계에서 조각이 실패한다."""
        ok, said = self.call(["python3", FACTORY / "sources" / "sources.py", "scan"], cwd=REPO, env={"FACTORY_DIR": str(F), "LQ_REPO_ROOT": str(CACHE.parents[1])}, heavy=False)
        lines = said.splitlines()
        self.notes["등록부와 다른 파일"] = [] if ok else lines[:200]
        return "등록부와 같다" if ok else f"등록부와 다른 파일 {len(lines)}개(장부에 적음)"

    def tiles(self):
        """서 있는 조각은 지도에서 가져오고, 없는 조각은 원자료에서 만든다."""
        index, built = map_index(), tilemod.steps(self.zone).get("built", {})
        out = self.work / "public" / "tiles"
        held = json.loads((out / "index.json").read_text()) if (out / "index.json").is_file() else None
        made = [t for t in self.wanted if t not in index["tiles"] and built.get(t) == "whole" and held and t in held["tiles"]]
        todo = [t for t in self.wanted if self.fresh or (t not in index["tiles"] and t not in made)]
        seed = [t for t in self.wanted if t in index["tiles"] and t not in made and t not in todo]
        if seed:
            out.mkdir(parents=True, exist_ok=True)
            held = held or {**index, "tiles": {}}
            for tile in seed:
                if held["tiles"].get(tile) != index["tiles"][tile] or not (out / tile).is_dir():
                    shutil.rmtree(out / tile, ignore_errors=True)
                    shutil.copytree(PUBLIC_TILES / tile, out / tile)
                    held["tiles"][tile] = index["tiles"][tile]
            (out / "index.json").write_text(json.dumps(held, ensure_ascii=False, separators=(",", ":")))
        if todo:
            self.make(todo)
        return f"지도에 서 있는 조각 {len(seed)}개는 그대로, 앞서 원자료로 만든 조각 {len([t for t in made if t not in todo])}개, 이번에 원자료로 만든 조각 {len([t for t in todo if t not in self.bad])}개"

    def make(self, todo):
        """원자료 → 조각 → 층 → 합치기 → 묶기. 대조표가 먼저 있어야 한다(건물 목록이 대조표에서 온다)."""
        self.resolve(todo)
        todo = [t for t in todo if t not in self.bad]
        raw = self.work / "raw"
        raw.mkdir(parents=True, exist_ok=True)
        say = lambda text: self.log("  " + text)
        try:
            facts, tools = tilemod.facts_hashes(todo), tilemod.tool_hash()
            kept = tilemod.steps(self.zone).get("collect", {})
            if not set(todo) <= set(kept.get("tiles", [])) or kept.get("tools") != tools:
                box = tilemod.box_of(todo, tilemod.CONFIG["collectMarginM"])
                tilemod.run([tilemod.python(), str(tilemod.GEOGRAPHY / "collect_city.py"), str(raw), "--bbox", *map(str, box), "--cache", str(CACHE)], self.work / "log.txt", {"LQ_CITY": "seoul", "PYTHONWARNINGS": "ignore"})
                tilemod.mark(self.zone, "collect", {"tiles": sorted(todo), "bbox": box, "tools": tools})
            jsonio.write(raw / "removed-buildings.json", {"v": 1, "keys": tilemod.removed_keys(todo), "factsHash": facts})
        except (RuntimeError, OSError, subprocess.CalledProcessError) as error:
            for tile in todo:
                self.fail(tile, "자료 자르기", error)
            return
        try:
            tilemod.build(self.zone, todo, raw, 2, say, facts)
        except (RuntimeError, OSError) as error:
            self.log(f"    조각 만들기가 멈춰 하나씩 만든다: {str(error)[-200:]}")
            for tile in todo:
                try:
                    tilemod.build(self.zone, [tile], raw, 1, say, {tile: facts[tile]})
                except (RuntimeError, OSError) as single:
                    self.fail(tile, "조각 만들기", single)
        todo = [t for t in todo if t not in self.bad]
        if not todo:
            return
        base = self.work / "public" / "tiles"
        ok, why = self.call(["bash", "run_set.sh", self.zone, base, ",".join(todo), "2", raw], cwd=FACTORY / "layers", heavy=False)
        merged = tilemod.merge_layers(self.zone, todo) if ok else None
        if not merged or merged.get("stale"):
            for tile in todo:
                self.fail(tile, "층 합치기", why if not ok else "층 폴더가 지금 조각으로 만든 것이 아니다")
            return
        tilemod.pack(self.zone, base)
        dangling = tilemod.dangling_refs(self.zone, todo)["dangling"]
        self.notes["없는 건물을 가리키는 층"] = {name: keys[:50] for name, keys in dangling.items()}
        fine, said = self.call(["node", HERE / "tile_check.mjs", base, ",".join(todo)], heavy=False)
        if not fine:
            for tile in todo:
                single, why = self.call(["node", HERE / "tile_check.mjs", base, tile], heavy=False)
                if not single:
                    self.fail(tile, "조각 검사", why)

    def resolve(self, tiles):
        lacking = [t for t in tiles if not (F / "facts" / f"{t}.json.gz").is_file()]
        if lacking:
            make = lambda some: [venv("facts"), "-m", "facts", "tiles", "--only=" + ",".join(some), "--jobs", "4"]
            ok, _ = self.call(make(lacking))
            for tile in [] if ok else lacking:
                fine, why = self.call(make([tile]))
                if not fine:
                    self.fail(tile, "대조표", why)
        for tile in tiles:
            if tile not in self.bad and not (F / "facts" / f"{tile}.json.gz").is_file():
                self.fail(tile, "대조표", "나온 파일 없음")
        return len(lacking)

    def facts(self):
        near = {f"{e + de}_{s + ds}" for e, s in map(tilemod.parse, self.good) for de in (-1, 0, 1) for ds in (-1, 0, 1)} - set(self.good)
        made = self.resolve(self.good)
        self.near = sorted(t for t in near if (F / "facts" / f"{t}.json.gz").is_file())
        return f"대조표 {len(self.good)}조각과 이웃 {len(self.near)}조각, 이번에 만든 것 {made}"

    def correct(self):
        """확인해 고친 건물과 해체를 마친 정비구역(corrections.json)을 조각에 건다. 빠진 건물과 다시 지은 건물은 옛 대조표 줄을 버린다."""
        out, done = self.work / "public" / "tiles", {"대조표에서뺄것": [], "바꾼층": [], "해체구역": {}, "남긴새건물": []}
        if self.good:
            ok, said = self.call(["node", HERE / "corrections.mjs", out, ",".join(self.good)], heavy=False)
            if not ok:
                raise RuntimeError(said)
            done = json.loads(said.splitlines()[-1])
        os.environ["LQ_FACTS_DROP"] = json.dumps(done["대조표에서뺄것"])
        self.notes["해체를 마친 구역에서 뺀 건물"] = done["해체구역"]
        self.notes["해체 구역에 남긴 새 건물"] = done["남긴새건물"]
        return f"바꾼 층 {len(done['바꾼층'])}개, 해체 구역에서 뺀 건물 {sum(done['해체구역'].values())}채, 남긴 새 건물 {len(done['남긴새건물'])}채"

    def join(self):
        """대조표를 서 있는 조각에 맞춘다(standing.py). shape와 verify는 이 대조표를 읽는다."""
        FACTS.mkdir(parents=True, exist_ok=True)
        make = lambda some: [tilemod.python(), HERE / "standing.py", F / "facts", FACTS, os.environ["LQ_TILES_DIRS"], ",".join(some)]
        self.call(make(self.near)) if self.near else None
        said = self.each("대조표 맞추기", make, lambda t: [FACTS / f"{t}.json.gz"])
        os.environ["FACTORY_FACTS_DIR"] = str(FACTS)
        try:
            self.joined = json.loads(said.splitlines()[-1])["tiles"]
        except (ValueError, IndexError, KeyError):
            self.joined = {}
        return f"대조표에 없어 지도 값으로 채운 건물 {sum(i['filled'] for i in self.joined.values())}채, 지도의 대장 층수·높이를 지킨 건물 {sum(i['kept'] for i in self.joined.values())}채"

    def command(self, spec):
        """modules.json의 line에 적힌 명령. level이 tile이면 조각 단위로 다시 부를 수 있다."""
        if not (FACTORY / spec["present"]).is_file():
            raise RuntimeError("명령 파일이 없다: " + spec["present"])
        words = {"node": "node", "py": venv(spec["py"]) if spec.get("py") else tilemod.python(), "zone": self.zone, "work": str(self.work), "factory": str(F), "facts": str(FACTS), "changed": str(getattr(self, "changed", 0))}
        make = lambda some: [word.format(**words, tiles=",".join(some)) for word in spec["cmd"]]
        outputs = lambda tile: [F / path.format(tile=tile, zone=self.zone) for path in spec.get("outputs", [])]
        if spec["level"] == "tile":
            before = dict(self.bad)
            said = self.each(spec["name"], make, outputs, heavy=spec.get("heavy", True))
            if spec.get("optional") and self.bad != before:
                # 없어도 다음 단계의 폴백이 채우는 자료다: 조각을 실패로 두지 않고 장부에 적는다.
                self.notes[spec["name"] + " 못 한 조각"] = {t: why for t, why in self.bad.items() if t not in before}
                self.bad = before
        else:
            ok, said = self.call(make(self.good), heavy=spec.get("heavy", True), codes=spec.get("codes", (0,)))
            if not ok:
                raise RuntimeError(said)
        return said.splitlines()[-1] if said else ""

    def look(self):
        """외벽 쏠림, 옆집과 같은 외벽, 항공 사진과 다른 지붕색을 세고 저절로 고친다(shape/look.mjs). 세 번 고쳐도 남은 것은 장부에 적고 종료 코드를 0으로 두지 않는다."""
        ledger = RUN / "line" / f"{self.zone}.look.json"
        ok, said = self.call(["node", FACTORY / "shape" / "look.mjs", "--tiles=" + ",".join(self.good), "--write", ledger])
        if not ok:
            raise RuntimeError(said)
        found = jsonio.read(ledger)
        self.notes["겉모습"] = {name: found[name] for name in ("처음 잡힌 수", "저절로 고친 수", "남은 수", "rounds")}
        self.left += [{"조각": fault["tile"], "무엇": fault["kind"], "수": fault["count"], "값": fault["value"], "기준": fault["want"], "건물": fault["keys"]} for fault in found["left"]]
        return ", ".join(f"{name} {found[name]}" for name in ("처음 잡힌 수", "저절로 고친 수", "남은 수"))

    def screen(self):
        """지도를 빌드해 길가 벽을 찍고 운영판에서 잰 값(look-baseline.json)과 견준다. 흐리거나 하얗게 뜨면 벽 무늬의 대비를 올려(wall-look.json) 다시 본다."""
        baseline = json.loads((HERE / "look-baseline.json").read_text())
        knobs, shots, history = GAME_MAP / "src" / "world-real" / "factory" / "wall-look.json", RUN / "line" / f"{self.zone}.screen.json", []
        for attempt in range(4):
            ok, said = self.call(["npm", "run", "-s", "build:map"], cwd=REPO, heavy=False)
            if ok:
                ok, said = self.call(["node", HERE / "screen.mjs", "--zone", self.zone, "--write", shots, "--folder", RUN / "line" / "screens" / self.zone], cwd=HERE, heavy=False)
            if not ok:
                raise RuntimeError(said)
            found = json.loads(shots.read_text())
            # 나무나 이웃에 가려 벽이 거의 안 보이는 자리는 뺀다.
            views = [view for view in found["views"] if view["벽화소"] >= 20000]
            if not views:
                raise RuntimeError("벽이 보이는 자리가 없다")
            # 운영판에서 잰 같은 자리끼리 견준다. 같은 자리가 세 곳이 안 되는 구역은 운영판 전체 평균과 견준다.
            same = [view for view in views if view["name"] in baseline["views"]]
            views = same if len(same) >= 3 else views
            found |= {name: round(sum(view[name] for view in views) / len(views), 4) for name in ("sharp", "grain", "pale")}
            known = [baseline["views"].get(view["name"], baseline["all"]) for view in views]
            want = {name: round(sum(row[name] for row in known) / len(known), 4) for name in ("sharp", "grain", "pale")}
            wrong = [name for name, bad in (("흐림", found["sharp"] < want["sharp"] or found["grain"] < want["grain"]), ("하얗게 뜸", found["pale"] > want["pale"]), ("임시 무늬", found["draft"] > 0)) if bad]
            history.append({"선명도": found["sharp"], "맨벽의 결": found["grain"], "하얀 벽": found["pale"], "임시 무늬": found["draft"], "운영판": want, "문제": wrong})
            if not wrong or attempt == 3 or wrong == ["임시 무늬"]:
                break
            now = json.loads(knobs.read_text())
            if "흐림" in wrong:
                now["detail"], now["window"] = round(now["detail"] + .25, 2), round(min(.95, now["window"] + .08), 2)
            if "하얗게 뜸" in wrong:
                now["limit"] = round(now["limit"] * .88, 3)
            knobs.write_text(json.dumps(now, indent=1) + "\n")
        self.notes["화면"] = history
        if wrong:
            self.left.append({"조각": sorted({view["tile"] for view in found["views"]}), "무엇": "화면 " + ", ".join(wrong), "값": history[-1], "기준": want})
        return f"선명도 {found['sharp']}(운영판 {want['sharp']}), 맨벽의 결 {found['grain']}(운영판 {want['grain']}), 하얀 벽 {found['pale']}(운영판 {want['pale']}), 임시 무늬 {found['draft']}, 고친 횟수 {len(history) - 1}"

    # -- 장부 ---------------------------------------------------------------------------------------------------------------------
    def check(self):
        """지도에 실린 것을 다시 읽어 조각마다 확인하고 무엇으로 채웠는지 센다."""
        site, published = PUBLIC_TILES.parent, json.loads((RUN / "published" / f"{self.zone}.json").read_text())
        current, index, rows = json.loads((site / "buildings" / "current.json").read_text())["tiles"], map_index()["tiles"], {}
        for tile in self.good:
            item = published["ledger"].get(tile)
            if tile not in index or not item or current.get(tile) != published["tiles"].get(tile) or not (site / "buildings" / "tiles" / f"{tile}-{current.get(tile)}.json.gz").is_file():
                self.fail(tile, "지도에 넣기", "지도에 실린 설정이 없거나 이번 것이 아니다")
                continue
            if item["설정없음"]:
                self.fail(tile, "지도에 넣기", f"설정 없는 건물 {len(item['설정없음'])}채: " + ", ".join(item["설정없음"][:3]))
                continue
            shown = set(jsonio.read(site / "buildings" / "tiles" / f"{tile}-{current[tile]}.json.gz")["buildings"])
            why = {key: each for key, each in jsonio.read(F / "shape" / f"{tile}.why.json.gz").items() if key in shown}
            facts = json.loads(gzip.open(FACTS / f"{tile}.json.gz").read())["buildings"]
            facts = {key: each for key, each in facts.items() if key in shown}
            verified = {key: each for key, each in jsonio.read(F / "verify" / f"{tile}.json.gz")["buildings"].items() if key in shown}
            rows[tile] = {"건물": item["건물"], "설정": item["설정"], "손으로 만든 모형": item["손모형"], "측량 교정을 지킨 건물": item["측량교정"], "한옥": item["한옥"],
                          "외벽을 정한 단계": dict(sorted(Counter(rung(each["facade"]) for each in why.values() if each.get("facade")).items())),
                          "층수의 출처": dict(Counter((each.get("floors") or {}).get("from") or "없음" for each in facts.values())), "높이의 출처": dict(Counter((each.get("height") or {}).get("from") or "없음" for each in facts.values())),
                          "지도 값으로 채운 건물": self.joined.get(tile, {}).get("filled", 0), "검사에서 남은 문제": dict(Counter(name for each in verified.values() for name, result in (each.get("checks") or {}).items() if result and result.get("ok") is False))}
        self.rows = rows
        ok, said = self.call(["node", HERE / "tile_check.mjs", PUBLIC_TILES, ",".join(self.good)], heavy=False) if self.good else (True, "")
        if not ok:
            raise RuntimeError(said)
        links = json.loads((F / "landmarks" / "models" / f"links-{self.zone}.json").read_text())
        self.notes["명소"] = {"이은 건물": len(links["made"]), "잇지 않은 명소": len(links["lost"]), "안 맞는 연결": len(links["wrong"]), "모형": len(published["models"]), "모형이 이 구역 건물이 아닌 것": len(published["modelsWithoutBuilding"])}
        total = Counter()
        for row in rows.values():
            total.update(row["외벽을 정한 단계"])
        return f"조각 {len(rows)}개, 건물 {sum(r['건물'] for r in rows.values())}채, 설정 {sum(r['설정'] for r in rows.values())}채 · " + ", ".join(f"{k} {v}" for k, v in sorted(total.items()))

    def run(self):
        self.file.parent.mkdir(parents=True, exist_ok=True)
        self.text.write_text("")
        if not self.wanted:
            self.log(f"구역 {self.zone}: 안 된 조각이 없다")
            return 0
        lock = RUN / f"lock-{self.zone}.pid"
        if lock.is_file():
            try:
                os.kill(int(lock.read_text()), 0)
                raise SystemExit(f"구역 {self.zone}은 다른 실행(프로세스 {lock.read_text()})이 돌고 있다")
            except (ProcessLookupError, ValueError):
                pass
        lock.write_text(str(os.getpid()))
        self.rows, self.joined, self.near, zone_error, began = {}, {}, [], None, time.time()
        self.log(f"구역 {self.zone} · 조각 {len(self.wanted)}개")
        try:
            for spec in MODULES["line"]:
                start = time.time()
                try:
                    said = self.command(spec) if spec.get("cmd") else getattr(self, spec["id"])()
                    if spec["id"] == "publish":
                        self.changed = json.loads(said)["바뀐조각파일"]
                    result = "끝"
                except Exception as error:
                    said, result, zone_error = str(error)[-600:], "실패", {"단계": spec["name"], "이유": str(error)[-600:]}
                seconds = round(time.time() - start)
                self.steps.append({"단계": spec["name"], "결과": result, "초": seconds, "내용": said[:600]})
                self.log(f"  {spec['name']}: {result}, {seconds}초 · {said[:300]}")
                if result == "실패" and not spec.get("optional"):
                    # 구역 단위 단계가 멈추면 뒤 단계가 읽을 것이 없다. 남은 조각은 모두 그 단계에서 실패한 것으로 적는다.
                    for tile in self.good:
                        self.bad[tile] = zone_error
                    break
        finally:
            lock.unlink(missing_ok=True)
        tiles = {t: row for t, row in self.before.get("tiles", {}).items() if t in self.all and t not in self.wanted} | self.rows
        jsonio.write(self.file, {"v": 1, "zone": self.zone, "command": f"npm run factory -- run --zone {self.zone}", "seconds": round(time.time() - began), "steps": self.steps, "notes": self.notes, "failed": self.bad, "left": self.left, "tiles": tiles})
        code = 0 if not self.bad and not self.left and set(tiles) == set(self.all) else 1
        self.log(f"구역 {self.zone}: 된 조각 {len(tiles)}/{len(self.all)}, 안 된 조각 {len(self.bad)}, 겉모습에서 남은 것 {len(self.left)}, {round(time.time() - began)}초, 종료 코드 {code} · 장부 {self.file}" + (f"\n  안 된 조각만 다시: npm run factory -- run --zone {self.zone} --failed" if self.bad else ""))
        return code
