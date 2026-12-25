"""구역 하나를 자료 읽기부터 지도에 넣기까지 명령 하나로 만든다: npm run factory -- run --zone <구역>.

차례는 modules.json의 `line`이다. 앞의 다섯 단계(read, tiles, facts, correct, join)와 마지막 검사(check)는 이 파일의 함수이고 나머지는 `line`에 적힌 명령이다.
- 이미 지도에 서 있는 조각은 조각 파일을 바꾸지 않고 설정·명소만 더한다. 지도에 없는 조각은 원자료에서 만든다(tiles.py). --fresh는 구역의 조각을 원자료에서 다시 만든다.
- 조각마다 돌리는 단계는 한꺼번에 부르고, 실패하면 조각 하나씩 다시 부른다. 그래도 안 되는 조각만 빼고 나머지는 끝까지 간다.
- --failed는 앞 실행에서 안 된 조각만 다시 만든다.
- 사람이나 AI를 기다리는 단계는 없다. 빈 값은 대조표의 사다리와 이웃 투표, 지도 조각의 값으로 채우고 무엇으로 채웠는지 장부(F/run/line/<구역>.json)에 적는다.
- look은 구역 안의 설정을 최대 세 번 고친다. screen은 지도 전체의 공용 벽 설정을 바꾸지 않는다.
- 안 된 조각과 겉모습에서 남은 것이 하나도 없을 때만 0으로 끝난다."""
import gzip
import json
import os
import shutil
import subprocess
import sys
import time
from collections import Counter
from contextlib import ExitStack
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import jsonio
import tiles as tilemod
import zones
from zone_lock import ZoneLock
from paths import CACHE, F, HERE, MODULES, PUBLIC_TILES, REPO, RUN

sys.path.insert(0, str(HERE.parent))
from facts.letters import steps_known  # noqa: E402

FACTORY = HERE.parent
COLLECTED = tilemod.COLLECTED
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


def retry_tiles(tiles, before):
    """중단 뒤에는 미기록 조각을 포함한다. 범위를 알 수 없으면 구역 전체를 검사한다."""
    if not before:
        return list(tiles)
    done = set(before.get("tiles", {}))
    pending = set(before.get("failed", {})) | set(before.get("pending", []))
    pending.update(row.get("조각") for row in before.get("left", []))
    pending.update(set(tiles) - done)
    if not pending <= set(tiles) or (not pending and before.get("complete") is not True):
        return list(tiles)
    return [tile for tile in tiles if tile in pending]


class Line:
    def __init__(self, zone, log=print, failed=False, fresh=False):
        self.zone, self.log, self.fresh = zone, log, fresh
        self.file = RUN / "line" / f"{zone}.json"
        self.retry = failed
        self.all = zones.tiles_of(zone)
        self.lock = ZoneLock(RUN / f"lock-{zone}.pid")
        self.bad, self.steps, self.notes, self.left = {}, [], {}, []
        self.work = tilemod.work_dir(zone)
        self.text = RUN / "line" / f"{zone}.log"
        self.facts_dir = RUN / "line" / "facts" / zone
        self.verified_inputs = None
        self.jobs, self.rows, self.joined, self.near, self.halted, self.began = 8, {}, {}, [], None, time.time()
        self.env = {"LQ_FACTORY_CACHE": str(CACHE), "FACTORY_CACHE": str(CACHE), "LQ_TERRAIN_CACHE": str(CACHE), "LQ_CITY": "seoul", "PYTHONWARNINGS": "ignore",
                           "LQ_FACTORY": str(F), "LQ_SOURCES": str(FACTORY / "sources"), "LQ_HEAVY": str(HERE / "heavy.sh"), "LQ_FACTORY_HEAVY": str(HERE / "heavy.sh"), "LQ_PYTHON": venv("layers"), "LQ_FACTORY_PY": venv("run"),
                           "LQ_TILES_DIRS": f"{self.work / 'public' / 'tiles'}:{PUBLIC_TILES}", "FACTORY_FACTS_DIR": str(self.facts_dir)}
        os.environ.update({name: value for name, value in self.env.items() if name not in ("LQ_TILES_DIRS", "FACTORY_FACTS_DIR")})

    @property
    def good(self):
        return [t for t in self.wanted if t not in self.bad]

    def fail(self, tile, step, why):
        self.bad[tile] = {"단계": step, "이유": str(why)[-400:]}
        self.log(f"    {tile} 실패({step}): {str(why)[-200:]}")

    def call(self, command, cwd=FACTORY, env=None, heavy=True, codes=(0,)):
        """명령 하나. (됐는지, 나온 글)"""
        command = tilemod.heavy([str(c) for c in command]) if heavy else [str(c) for c in command]
        done = subprocess.run(command, cwd=cwd, env={**os.environ, **self.env, **(env or {})}, capture_output=True, text=True)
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
            # 조각을 하나씩 검사하면 서로 다른 조각에 같은 모형이 있어도 놓친다.
            if tiles == self.good and len(tiles) > 1:
                fine, said = self.call(make(tiles), **options)
                if not fine:
                    raise RuntimeError(f"{name} 묶음 검사 실패 " + said[-400:])
        for tile in self.good:
            missing = [str(path) for path in outputs(tile) if not path.is_file()]
            if missing:
                self.fail(tile, name, "나온 파일 없음: " + Path(missing[0]).name)
        return said

    # -- 단계 ---------------------------------------------------------------------------------------------------------------------
    def read(self):
        """자료 등록부와 다르면 해당 구역의 조각 생성과 지도 반영을 중단한다."""
        ok, said = self.call(["python3", FACTORY / "sources" / "sources.py", "scan"], cwd=REPO, env={"FACTORY_DIR": str(F), "LQ_REPO_ROOT": str(CACHE.parents[1])}, heavy=False)
        self.notes["등록부와 다른 파일"] = [] if ok else said.splitlines()[:200]
        if ok:
            return "등록부와 같다"
        self.left.append({"조각": "구역 자료", "무엇": "자료 등록 검사 실패", "값": said[-400:]})
        raise RuntimeError(said or "자료 등록 검사 실패")

    def tiles(self):
        """서 있는 조각은 지도에서 가져오고, 없는 조각은 원자료에서 만든다."""
        # 층까지 합친 조각만 다 만든 조각이다: 층을 넣다가 끊긴 조각은 다시 만든다.
        index, built, layered = map_index(), tilemod.steps(self.zone).get("built", {}), set(tilemod.steps(self.zone).get("layered", []))
        out = self.work / "public" / "tiles"
        held = json.loads((out / "index.json").read_text()) if (out / "index.json").is_file() else None
        made = [t for t in self.wanted if t not in index["tiles"] and built.get(t) == "whole" and t in layered and held and t in held["tiles"]]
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
        if not todo:
            return
        raw = self.work / "raw"
        raw.mkdir(parents=True, exist_ok=True)
        say = lambda text: self.log("  " + text)
        try:
            facts, tools = tilemod.facts_hashes(todo), tilemod.tool_hash()
            kept = tilemod.steps(self.zone).get("collect", {})
            if not tilemod.reusable(raw, kept, todo, tools):
                tilemod.mark(self.zone, "collect", {})
                box = tilemod.box_of(todo, tilemod.CONFIG["collectMarginM"])
                tilemod.run([tilemod.python(), str(tilemod.GEOGRAPHY / "collect_city.py"), str(raw), "--bbox", *map(str, box), "--cache", str(CACHE)], self.work / "log.txt", {"LQ_CITY": "seoul", "PYTHONWARNINGS": "ignore"})
                tilemod.mark(self.zone, "collect", {"tiles": sorted(todo), "bbox": box, "tools": tools, "files": tilemod.collected_hashes(raw)})
            jsonio.write(raw / "removed-buildings.json", {"v": 1, "keys": tilemod.removed_keys(todo), "factsHash": facts})
        except (RuntimeError, OSError, subprocess.CalledProcessError) as error:
            for tile in todo:
                self.fail(tile, "자료 자르기", error)
            return
        try:
            # 층을 넣다가 멈춘 조각은 땅과 건물이 이미 있다: 층부터 한다.
            whole, stood = tilemod.steps(self.zone).get("built", {}), self.work / "public" / "tiles" / "index.json"
            stood = json.loads(stood.read_text())["tiles"] if stood.is_file() else {}
            fresh = [t for t in todo if self.fresh or whole.get(t) != "whole" or t not in stood]
            if fresh:
                tilemod.build(self.zone, fresh, raw, 2, say, {t: facts[t] for t in fresh})
        except (RuntimeError, OSError) as error:
            self.log(f"    조각 만들기가 멈춰 하나씩 만든다: {str(error)[-200:]}")
            for tile in fresh:
                try:
                    tilemod.build(self.zone, [tile], raw, 1, say, {tile: facts[tile]})
                except (RuntimeError, OSError) as single:
                    self.fail(tile, "조각 만들기", single)
        todo = [t for t in todo if t not in self.bad]
        if not todo:
            return
        base = self.work / "public" / "tiles"
        layers = lambda some, steps: self.call(["bash", "run_set.sh", self.zone, base, ",".join(some), "2", raw], cwd=FACTORY / "layers", heavy=False, env={"LQ_STEPS": steps})
        ok, why = layers(todo, "collect,ingest")
        if not ok:
            raise RuntimeError("층 원본 읽기 실패 " + why[-400:])
        ok, why = layers(todo, "build")
        if not ok and len(todo) > 1:
            # 조각 하나의 자료 때문에 구역이 다 멈추지 않게, 하나씩 해 보고 되는 조각만 모은다.
            self.log(f"    층 넣기가 멈춰 조각 하나씩 다시 한다 ({why.splitlines()[-1][:120] if why else ''})")
            for tile in todo:
                fine, single = layers([tile], "build")
                if not fine:
                    self.fail(tile, "층 넣기", single)
            todo = [t for t in todo if t not in self.bad]
            if not todo:
                return
            ok = True
        if ok:
            ok, why = layers(todo, "track,assemble")
        merged = tilemod.merge_layers(self.zone, todo) if ok else None
        if not merged or merged.get("stale"):
            for tile in todo:
                self.fail(tile, "층 합치기", why if not ok else "층 폴더가 지금 조각으로 만든 것이 아니다")
            return
        tilemod.pack(self.zone, base)
        tilemod.mark(self.zone, "layered", sorted(set(tilemod.steps(self.zone).get("layered", [])) | set(todo)))
        dangling = tilemod.dangling_refs(self.zone, todo)["dangling"]
        self.notes["없는 건물을 가리키는 층"] = {name: keys[:50] for name, keys in dangling.items()}
        fine, said = self.call(["node", HERE / "tile_check.mjs", base, ",".join(todo)], heavy=False)
        if not fine:
            for tile in todo:
                single, why = self.call(["node", HERE / "tile_check.mjs", base, tile], heavy=False)
                if not single:
                    self.fail(tile, "조각 검사", why)

    def resolve(self, tiles):
        if not tiles:
            return 0
        if self.verified_inputs is None:
            ok, said = self.call([venv("facts"), "-m", "facts.inputs"])
            if not ok:
                raise RuntimeError("대조표 원본 확인 실패 " + said[-400:])
            self.verified_inputs = json.loads(said.splitlines()[-1])
            if not self.verified_inputs:
                raise ValueError("대조표 원본 해시 없음")
        def current(tile):
            try:
                data = jsonio.read(F / "facts" / f"{tile}.json.gz")
                return (isinstance(data, dict) and data.get("tile") == tile and data.get("inputs") == self.verified_inputs
                        and isinstance(data.get("buildings"), dict) and steps_known(data))
            except (OSError, ValueError, EOFError, KeyError, TypeError, AttributeError):
                return False
        lacking = [t for t in tiles if not current(t)]
        if lacking:
            make = lambda some: [venv("facts"), "-m", "facts", "tiles", "--only=" + ",".join(some), "--jobs", "4"]
            ok, _ = self.call(make(lacking))
            for tile in [] if ok else lacking:
                fine, why = self.call(make([tile]))
                if not fine:
                    self.fail(tile, "대조표", why)
        for tile in lacking:
            if tile not in self.bad and not current(tile):
                self.fail(tile, "대조표", "새로 만든 파일 또는 원본 해시 불일치")
        return len(lacking)

    def facts(self):
        near = {f"{e + de}_{s + ds}" for e, s in map(tilemod.parse, self.good) for de in (-1, 0, 1) for ds in (-1, 0, 1)} - set(self.good)
        made = self.resolve(self.good)
        self.near = sorted(t for t in near if (F / "facts" / f"{t}.json.gz").is_file())
        made += self.resolve(self.near)
        if set(self.near) & self.bad.keys():
            raise RuntimeError("이웃 조각의 원본 대조 실패")
        return f"대조표 {len(self.good)}조각과 이웃 {len(self.near)}조각, 이번에 만든 것 {made}"

    def correct(self):
        """확인해 고친 건물과 해체를 마친 정비구역(corrections.json)을 조각에 건다. 빠진 건물과 다시 지은 건물은 옛 대조표 줄을 버린다."""
        out, done = self.work / "public" / "tiles", {"대조표에서뺄것": [], "바꾼층": [], "해체구역": {}, "남긴새건물": []}
        if self.good:
            ok, said = self.call(["node", HERE / "corrections.mjs", out, ",".join(self.good)], heavy=False)
            if not ok:
                raise RuntimeError(said)
            done = json.loads(said.splitlines()[-1])
        self.env["LQ_FACTS_DROP"] = json.dumps(done["대조표에서뺄것"])
        self.notes["해체를 마친 구역에서 뺀 건물"] = done["해체구역"]
        self.notes["해체 구역에 남긴 새 건물"] = done["남긴새건물"]
        return f"바꾼 층 {len(done['바꾼층'])}개, 해체 구역에서 뺀 건물 {sum(done['해체구역'].values())}채, 남긴 새 건물 {len(done['남긴새건물'])}채"

    def join(self):
        """대조표를 서 있는 조각에 맞춘다(standing.py). shape와 verify는 이 대조표를 읽는다."""
        self.facts_dir.mkdir(parents=True, exist_ok=True)
        make = lambda some: [tilemod.python(), HERE / "standing.py", F / "facts", self.facts_dir, self.env["LQ_TILES_DIRS"], ",".join(some)]
        if self.near:
            ok, said = self.call(make(self.near))
            if not ok:
                raise RuntimeError("이웃 대조표 맞추기 실패 " + said)
        said = self.each("대조표 맞추기", make, lambda t: [self.facts_dir / f"{t}.json.gz"])
        try:
            self.joined = json.loads(said.splitlines()[-1])["tiles"]
        except (ValueError, IndexError, KeyError):
            self.joined = {}
        return f"대조표에 없어 지도 값으로 채운 건물 {sum(i['filled'] for i in self.joined.values())}채, 지도의 대장 층수·높이를 지킨 건물 {sum(i['kept'] for i in self.joined.values())}채"

    def command(self, spec):
        """modules.json의 line에 적힌 명령. level이 tile이면 조각 단위로 다시 부를 수 있다."""
        if not (FACTORY / spec["present"]).is_file():
            raise RuntimeError("명령 파일이 없다: " + spec["present"])
        words = {"node": "node", "py": venv(spec["py"]) if spec.get("py") else tilemod.python(), "zone": self.zone, "work": str(self.work), "factory": str(F), "facts": str(self.facts_dir), "jobs": str(self.jobs), "changed": str(getattr(self, "changed", 0))}
        make = lambda some: [word.format(**words, tiles=",".join(some)) for word in spec["cmd"]]
        outputs = lambda tile: [F / path.format(tile=tile, zone=self.zone) for path in spec.get("outputs", [])]
        if spec["level"] == "tile":
            said = self.each(spec["name"], make, outputs, heavy=spec.get("heavy", True))
        else:
            env = {}
            if spec["id"] in ("looks", "landmarks", "publish"):
                env.update(LQ_LOOKS_TILES=str(self.work / "public" / "tiles"), LQ_LOOKS_SELECTION=",".join(self.good))
            ok, said = self.call(make(self.good), env=env, heavy=spec.get("heavy", True), codes=spec.get("codes", (0,)))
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

    def shoot(self):
        """빌드된 지도에서 길가 벽을 찍고 운영판에서 잰 값(look-baseline.json)과 견준다. 나쁜 것의 이름을 돌려준다."""
        baseline, shots = json.loads((HERE / "look-baseline.json").read_text()), RUN / "line" / f"{self.zone}.screen.json"
        ok, said = self.call(["node", HERE / "screen.mjs", "--zone", self.zone, "--write", shots, "--folder", RUN / "line" / "screens" / self.zone], cwd=HERE, heavy=False)
        if not ok:
            raise RuntimeError(said)
        found = json.loads(shots.read_text())
        # 나무나 이웃에 가려 벽이 거의 안 보이는 자리는 뺀다. 운영판에서 잰 같은 자리끼리 견주고, 같은 자리가 세 곳이 안 되는 구역은 운영판 전체 평균과 견준다.
        views = [view for view in found["views"] if view["벽화소"] >= 20000]
        if not views:
            if len(self.rows) != len(self.good) or any(row["건물"] for row in self.rows.values()) or found["draft"]:
                raise RuntimeError("화면 미측정. 보이는 벽이 2만 화소 이상인 자리가 없다")
            self.shown = "건물 0채. 검사할 벽이 없다"
            return []
        same = [view for view in views if view["name"] in baseline["views"]]
        views = same if len(same) >= 3 else views
        found |= {name: round(sum(view[name] for view in views) / len(views), 4) for name in ("sharp", "grain", "pale")}
        known = [baseline["views"].get(view["name"], baseline["all"]) for view in views]
        want = {name: round(sum(row[name] for row in known) / len(known), 4) for name in ("sharp", "grain", "pale")}
        wrong = [name for name, bad in (("흐림", found["sharp"] < want["sharp"] or found["grain"] < want["grain"]), ("하얗게 뜸", found["pale"] > want["pale"]), ("임시 무늬", found["draft"] > 0)) if bad]
        self.notes.setdefault("화면", []).append({"선명도": found["sharp"], "맨벽의 결": found["grain"], "하얀 벽": found["pale"], "임시 무늬": found["draft"], "운영판": want, "문제": wrong, "같은 자리": len(same), "전체 평균 사용": len(views) - len(same)})
        self.shown = f"선명도 {found['sharp']}(운영판 {want['sharp']}), 맨벽의 결 {found['grain']}(운영판 {want['grain']}), 하얀 벽 {found['pale']}(운영판 {want['pale']}), 임시 무늬 {found['draft']}"
        return wrong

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
            facts = json.loads(gzip.open(self.facts_dir / f"{tile}.json.gz").read())["buildings"]
            facts = {key: each for key, each in facts.items() if key in shown}
            verified = {key: each for key, each in jsonio.read(F / "verify" / f"{tile}.json.gz")["buildings"].items() if key in shown}
            if len(verified) != item["건물"] or any(each.get("state") != "통과" or not each.get("checks")
                                                or any(test and test.get("ok") is False for test in each["checks"].values())
                                                for each in verified.values()):
                self.fail(tile, "지도에 넣기", "지도 건물과 검증을 통과한 건물이 다르다")
                continue
            rows[tile] = {"건물": item["건물"], "설정": item["설정"], "손으로 만든 모형": item["손모형"], "측량 교정을 지킨 건물": item["측량교정"], "한옥": item["한옥"],
                          "외벽을 정한 단계": dict(sorted(Counter(rung(each["facade"]) for each in why.values() if each.get("facade")).items())),
                          "층수의 출처": dict(Counter((each.get("floors") or {}).get("from") or "없음" for each in facts.values())), "높이의 출처": dict(Counter((each.get("height") or {}).get("from") or "없음" for each in facts.values())),
                          "지도 값으로 채운 건물": self.joined.get(tile, {}).get("filled", 0), "검사에서 남은 문제": dict(Counter(name for each in verified.values() for name, result in (each.get("checks") or {}).items() if result and result.get("ok") is False))}
        self.rows = rows
        ok, said = self.call(["node", HERE / "tile_check.mjs", PUBLIC_TILES, ",".join(self.good)], heavy=False) if self.good else (True, "")
        if not ok:
            raise RuntimeError(said)
        links = json.loads((F / "landmarks" / "models" / f"links-{self.zone}.json").read_text())
        # 건물 하나가 오류를 내면 지도에서 그 조각이 통째로 빈다: 지도와 같은 함수로 세워 본다.
        ok, said = self.call(["node", HERE / "stand_check.mjs", site, ",".join(self.good)], heavy=False, codes=(0, 1)) if self.good else (True, "")
        if not ok:
            raise RuntimeError(said)
        for tile, why in json.loads(said.splitlines()[-1])["안서는조각"] if said else []:
            self.fail(tile, "지도에서 세워 보기", why)
        self.notes["명소"] = {"이은 건물": len(links["made"]), "잇지 않은 명소": len(links["lost"]), "안 맞는 연결": len(links["wrong"]), "모형": len(published["models"]), "모형이 이 구역 건물이 아닌 것": len(published["modelsWithoutBuilding"])}
        total = Counter()
        for row in rows.values():
            total.update(row["외벽을 정한 단계"])
        return f"조각 {len(rows)}개, 건물 {sum(r['건물'] for r in rows.values())}채, 설정 {sum(r['설정'] for r in rows.values())}채 · " + ", ".join(f"{k} {v}" for k, v in sorted(total.items()))

    # -- 실행 ---------------------------------------------------------------------------------------------------------------------
    def step(self, spec, action=None):
        """단계 하나. 구역 단위 단계가 멈추면 남은 조각을 모두 실패로 적고 이 구역은 더 가지 않는다."""
        if self.halted or not self.good:
            return False
        start, prior = time.time(), (len(self.bad), len(self.left))
        try:
            if spec["id"] == "publish" and (self.bad or self.left):
                raise RuntimeError("선행 단계에 실패 또는 미확인 항목이 남아 구역을 반영하지 않음")
            said = action() if action else self.command(spec) if spec.get("cmd") else getattr(self, spec["id"])()
            if spec["id"] == "publish":
                self.changed = json.loads(said)["바뀐조각파일"]
            result = "끝" if prior == (len(self.bad), len(self.left)) else "실패"
        except Exception as error:
            said, result = str(error)[-600:], "실패"
            self.halted = {"단계": spec["name"], "이유": said}
            for tile in self.good:
                self.bad[tile] = self.halted
        seconds = round(time.time() - start)
        self.steps.append({"id": spec["id"], "단계": spec["name"], "결과": result, "초": seconds, "내용": said[:600]})
        self.log(f"  [{self.zone}] {spec['name']}: {result}, {seconds}초 · {said[:300]}")
        return result == "끝"

    def reserve(self):
        self.lock.acquire()
        try:
            self.before = jsonio.read(self.file) if self.file.is_file() else {}
            self.wanted = retry_tiles(self.all, self.before) if self.retry else list(self.all)
        except BaseException:
            self.lock.release()
            raise

    def open(self):
        self.file.parent.mkdir(parents=True, exist_ok=True)
        history = self.file.parent / "before" / f"{self.zone}-{time.time_ns()}"
        for path in (self.file, self.text, self.file.with_suffix(".look.json"), self.file.with_suffix(".screen.json")):
            if path.is_file():
                history.mkdir(parents=True, exist_ok=True)
                shutil.copy2(path, history / path.name)
        self.kept = {t: row for t, row in self.before.get("tiles", {}).items() if t in self.all and t not in self.wanted}
        jsonio.write(self.file, {"v": 2, "zone": self.zone, "complete": False, "pending": self.wanted, "tiles": self.kept})
        self.text.write_text("")
        self.log(f"구역 {self.zone} · 조각 {len(self.wanted)}개")

    def close(self, codes):
        tiles = self.kept | self.rows
        seconds = sum(step["초"] for step in self.steps)
        finished = any(step.get("id") == "screen" and step["결과"] == "끝" for step in self.steps)
        if not finished and not self.left:
            for tile in self.good:
                self.fail(tile, "마감", "화면 검사까지 끝내지 못했다")
        for tile in self.good:
            if tile not in tiles:
                self.fail(tile, "마감", "지도에 실린 건물의 확인 기록이 없다")
        complete = finished and not self.bad and not self.left and set(tiles) == set(self.all)
        command = f"npm run factory -- run --zone {self.zone}" + (" --failed" if self.retry else "") + (" --fresh" if self.fresh else "")
        jsonio.write(self.file, {"v": 2, "zone": self.zone, "complete": complete, "command": command, "seconds": seconds, "steps": self.steps, "notes": self.notes, "failed": self.bad, "left": self.left, "tiles": tiles})
        code = 0 if complete else 1
        codes.append(code)
        self.log(f"구역 {self.zone}: 지도 확인 {len([t for t in tiles if t not in self.bad])}/{len(self.all)}, 안 된 조각 {len(self.bad)}, 남은 항목 {len(self.left)}, {seconds}초, 종료 코드 {code} · 장부 {self.file}" + (f"\n  다시 실행: npm run factory -- run --zone {self.zone} --failed" if code else ""))


# 메모리(GB). 2026-12-20에 잰 값: 외벽 설정은 24조각에 1.2, 검증은 작업 하나에 0.54. 구역의 최댓값은 둘 가운데 큰 쪽이다.
ZONE_GB, JOB_GB, KEEP_FREE = 1.9, .55, .12


def zone_gb(jobs):
    return max(ZONE_GB, .2 + jobs * JOB_GB)


def free_share():
    """남은 메모리의 비율. 맥이 아니면 반으로 본다."""
    try:
        said = subprocess.run(["memory_pressure", "-Q"], capture_output=True, text=True).stdout
        return int(said.rsplit("percentage:", 1)[1].strip().rstrip("%")) / 100
    except (OSError, ValueError, IndexError):
        return .5


def total_gb():
    return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1e9


def alongside(count):
    """나란히 돌릴 구역 수와 구역마다 줄 검증 작업 수. 다 돌 때도 메모리의 12%가 남아야 한다(24GB 맥에서 쟀다: 한 구역이 층 자료를 읽을 때 가장 많이 2GB쯤 쓴다)."""
    spare, cores = (free_share() - KEEP_FREE) * total_gb(), os.cpu_count() or 4
    for width in range(min(count, 4), 1, -1):
        for jobs in range(max(2, (cores - 2) // width), 1, -1):
            if width * zone_gb(jobs) <= spare:
                return width, jobs
    return 1, max(2, min(8, int((spare - .2) / JOB_GB)))


def run_zones(names, log=print, failed=False, fresh=False):
    """구역 여럿을 한 번에: 조각부터 명소까지는 나란히, 저장소 파일을 함께 고치는 지도에 넣기·구역 목록·고가도로와 지도 빌드는 모아서 한 번, 화면은 그 한 판에서 찍는다."""
    began, lines = time.time(), [Line(name, log, failed, fresh) for name in names]
    specs, codes = {spec["id"]: spec for spec in MODULES["line"]}, []
    alone = [spec for spec in MODULES["line"] if spec.get("phase", "zone") == "zone"]
    with ExitStack() as stack:
        for line in lines:
            line.reserve()
            stack.callback(line.lock.release)
        lines = [line for line in lines if line.wanted]
        if not lines:
            log("안 된 조각이 없다")
            return 0
        for line in lines:
            line.open()
            stack.callback(line.close, codes)
        width, jobs = alongside(len(lines))
        log(f"구역 {len(lines)}개를 {width}개씩 나란히 돌린다(검증 작업 {jobs}개씩, 남은 메모리 {free_share():.0%})")

        def make(line):
            line.jobs = jobs
            for spec in alone:
                if not line.step(spec) and line.halted:
                    break

        with ThreadPoolExecutor(width) as pool:
            futures = []
            for line in lines:
                # 앞 구역들이 메모리를 쓰기 시작한 뒤에도 KEEP_FREE가 남을 때만 다음 구역을 시작한다.
                while futures and any(not future.done() for future in futures) and free_share() < KEEP_FREE + zone_gb(jobs) / total_gb():
                    time.sleep(3)
                futures.append(pool.submit(make, line))
            for future in futures:
                future.result()
        log(f"조각부터 명소까지 {round(time.time() - began)}초")
        for line in lines:
            line.step(specs["publish"])
        for line in lines:
            line.step(specs["names"])
        standing = [line for line in lines if not line.halted and line.good]
        if standing:
            # 고가도로는 명령 하나가 지도 전체의 파일을 다시 쓴다: 구역이 여럿이어도 한 번만 부른다.
            first, spec = standing[0], specs["viaducts"]
            first.step(spec, None if len(standing) == 1 else lambda: first.command({**spec, "cmd": [*spec["cmd"][:spec["cmd"].index("--zone")], "--all"]}))
            if first.halted:
                for line in standing[1:]:
                    line.halted = first.halted
                    line.bad |= {tile: first.halted for tile in line.good}
        for line in lines:
            line.step(specs["check"])
        screens(lines, specs["screen"], log)
    log(f"구역 {len(lines)}개, 모두 {round(time.time() - began)}초, 종료 코드 {max(codes)}")
    return max(codes)


def screens(lines, spec, log):
    """공용 벽 설정은 그대로 둔다. 한 구역의 결함을 다른 구역에 전파하지 않는다."""
    todo = [line for line in lines if not line.halted and line.good]
    if not todo:
        return
    start = time.time()
    ok, said = todo[0].call(["npm", "run", "-s", "build:map"], cwd=REPO, heavy=False)
    log(f"  지도 빌드: {'끝' if ok else '실패'}, {round(time.time() - start)}초")

    def measure(line):
        if not ok:
            raise RuntimeError(said)
        wrong = line.shoot()
        if wrong:
            line.left.append({"조각": "구역 화면", "무엇": "화면 " + ", ".join(wrong), "값": line.notes["화면"][-1]})
        return line.shown

    for line in todo:
        line.step(spec, lambda: measure(line))
