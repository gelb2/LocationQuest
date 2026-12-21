"""One zone from the first to the seventh stage with nobody to ask (design chapter 3 and 20).

Every unit of work is a module call on one tile (or on the zone) that is written down with the hash of everything it read. A run that stops goes on under the same
number and skips the units whose hash is unchanged. A module that is not connected yet is stood in for by the test files of fixture/fixture.py (chapter 1's formats),
and every check decided with them says so. A check without a row is `안 함`."""
import hashlib
import json
import os
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import edges
import grid
import ledger
import workqueue
import jsonio
import tiles as tilemod
import zones
from paths import CACHE, CHECKS, CONFIG, GAME_MAP, HERE, MODULES, REPO, RUN, python
import layout
from layout import F
from store import Store, now, rel

THRESHOLDS = json.loads((HERE / "thresholds.json").read_text())
FAULT = "실패"
ROUND_CAUSE = {"자료를 안 읽음": ["layers"], "값이 빔": ["facts"], "규칙이 부품을 안 붙임": ["shape"], "명소가 남음": ["landmarks", "agents"], "그림이 나쁨": ["stills"]}


def limit(name):
    return THRESHOLDS[name]["value"]


def code_hash():
    """Hash of this run's own code and thresholds, written into the run record."""
    digest = hashlib.sha256()
    for path in sorted(HERE.glob("*.py")) + sorted(HERE.glob("*.json")):
        digest.update(path.read_bytes())
    return digest.hexdigest()[:12]


class Stop(Exception):
    """A start check refused the run (exit code 2)."""


class Zone:
    limit = staticmethod(lambda name: limit(name))

    def __init__(self, zone, opts, log=print, store=None):
        self.zone, self.opts, self.say = zone, opts, log
        self.store = store or Store()
        self.tiles = opts.get("tiles") or zones.tiles_of(zone)
        self.mode = opts.get("modules", "auto")
        self.run_id = None
        self.origin = {}
        self.missing = set()
        self.units_done = 0
        self.argv = opts.get("argv", ["run", "--zone", zone])
        self.where = {}
        self.blocked = False
        self.said = set()
        self.resumed = False
        self.workers = max(1, min(CONFIG["tileWorkers"], int(os.environ.get("LQ_FACTORY_MAX_PROCS", CONFIG["processCap"]))))

    # -- plumbing -----------------------------------------------------------------------------------------------------------------
    def log(self, text):
        self.say(text)

    def note(self, check, data):
        """A note file of this run for a check: what it looked at, so a result without module output still rests on a file."""
        path = F / "run" / "evidence" / self.run_id / f"{check}.note.json"
        jsonio.write(path, {"zone": self.zone, "check": check, **data})
        return path

    def manifest(self, check, paths):
        """One evidence file that lists many files with their hashes."""
        from store import evidence_of
        path = F / "run" / "evidence" / self.run_id / f"{check}.json"
        jsonio.write(path, {"files": evidence_of([p for p in paths if Path(p).is_file()])})
        return path

    def record(self, stage, check, result, value, files, origin_note=True):
        if origin_note and any(self.origin.get(name) == "fixture" for name in self.check_modules.get(check, ())):
            value = f"{value} · 시험 파일" if value is not None else "시험 파일"
        self.store.record(self.run_id, self.zone, stage, check, result, value, [*files, self.note(check, {"result": result, "value": value, "origin": {n: self.origin.get(n) for n in self.check_modules.get(check, ())}})])
        self.counts[result] = self.counts.get(result, 0) + 1

    check_modules = {"P1": ("sources",), "C1": (), "L1": ("layers",), "L2": ("layers",), "F1": ("facts",), "F2": ("facts", "layers"), "F3": ("facts",), "H1": ("shape",),
                     **{name: ("verify",) for name in ("V1", "V2", "V3", "V4", "V5", "V6", "V7", "T1", "T2", "T3", "T4", "T5")}, "T6": ("sheets",), "T7": ("sheets",), "T8": ("sheets",), "W1": ("sheets",),
                     "A1": ("audit",), "M1": ("landmarks",), "M2": ("landmarks",), "M3": ("agents",), "M4": ("agents",), "M5": ("agents",), "D1": ("viaducts",), "K1": ("stills",), "K2": ("stills",),
                     **{name: ("baseline",) for name in ("B1", "B2", "B3", "B4", "B5", "B6")}, "N1": ("publish",), "N3": ("use",)}

    def paths(self, patterns, tile=None):
        out = []
        for pattern in patterns:
            if "{tiles}" in pattern:
                out += [F / pattern.format(tiles=t, zone=self.zone) for t in self.tiles]
            elif "{tile}" in pattern and tile is None:
                out += [F / pattern.format(tile=t, zone=self.zone) for t in self.tiles]
            else:
                out.append(F / pattern.format(tile=tile, zone=self.zone))
        return out

    # -- modules ------------------------------------------------------------------------------------------------------------------
    def adapter(self, name):
        """The real module's call definition (modules.json `real`) when its folder is there: LQ_FACTORY_<NAME>_DIR, else the repository's own."""
        block = MODULES["modules"][name].get("real")
        if not block:
            return None
        folder = Path(os.environ.get(block["dirEnv"]) or REPO / block["dir"])
        return {**block, "folder": folder} if (folder / block["present"]).is_file() else None

    def resolve(self, name):
        spec = MODULES["modules"][name]
        if self.mode in ("auto", "real"):
            block = self.adapter(name)
            if block:
                cwd = {"dir": block["folder"], "parent": block["folder"].parent}.get(block.get("cwd", "dir"), block["folder"])
                return "real", {"adapter": block}, cwd
            real = bool(spec.get("cmd")) and bool(spec.get("present")) and (Path(os.environ.get(spec.get("dirEnv", "")) or REPO) / spec["present"]).is_file()
            if real:
                return "real", [c.replace("{py}", python()) for c in spec["cmd"]], REPO / spec.get("cwd", ".")
        if self.mode in ("auto", "fixture"):
            return "fixture", [python(), str(HERE / "fixture" / "fixture.py"), name], REPO
        return None, None, None

    def level_of(self, name, origin):
        block = self.adapter(name) if origin == "real" else None
        return (block or {}).get("level") or MODULES["modules"][name]["level"]

    def local_only(self, name, op, origin):
        # 오프라인 명소 모형 생성은 실행한다. Claude를 부르는 보충·검수는 명시한 경우만 실행한다.
        return name == "agents" and origin == "real" and op != "run" and os.environ.get("LQ_FACTORY_ALLOW_CLAUDE") != "1"

    def can(self, name, op):
        """Whether the connected module (real or test file) has this command."""
        origin, cmd, _ = self.resolve(name)
        if not cmd or self.local_only(name, op, origin):
            return False
        if origin == "real":
            block = self.adapter(name)
            return bool(block and op in block["ops"]) if isinstance(cmd, dict) else False
        return op in MODULES["modules"][name].get("fixtureOps", [])

    def code_of(self, name, origin):
        if origin == "fixture":
            env = "".join(f"{k}={v};" for k, v in sorted(os.environ.items()) if k.startswith("LQ_FIXTURE_"))
            return jsonio.file_hash(HERE / "fixture" / "fixture.py") + hashlib.sha256(env.encode()).hexdigest()[:6]
        spec = MODULES["modules"][name]
        block = self.adapter(name)
        folder = block["folder"] if block else (REPO / spec["present"]).parent
        digest = hashlib.sha256()
        for path in sorted(folder.rglob("*")):
            if path.is_file() and path.suffix in (".py", ".mjs", ".js", ".json", ".sh") and "__pycache__" not in path.parts and "node_modules" not in path.parts and "tests" not in path.parts:
                digest.update(path.read_bytes())
        return digest.hexdigest()[:12]

    def tile_hash(self, tile):
        root = tilemod.root_of(tile)
        if not root:
            return "-"
        entry = json.loads((Path(root) / "index.json").read_text())["tiles"][tile]
        return hashlib.sha256(json.dumps(entry["layers"], sort_keys=True).encode()).hexdigest()[:12]

    def input_hash(self, name, tile, origin):
        spec = MODULES["modules"][name]
        parts = [name, origin, self.code_of(name, origin), THRESHOLDS_HASH]
        if spec["level"] == "tile" and tile is not None:
            parts.append(self.tile_hash(tile))
        else:
            parts += [self.tile_hash(t) for t in self.tiles]
        for path in self.paths(spec["inputs"], tile if spec["level"] == "tile" else None):
            parts.append(str(jsonio.file_hash(path)) if path.suffix in (".gz",) or path.suffix == ".json" else str(jsonio.file_hash(path)))
        for upstream in spec["after"]:
            if self.origin.get(upstream):
                parts.append(upstream + ":" + self.origin[upstream])
        return hashlib.sha256("|".join(parts).encode()).hexdigest()[:16]

    def outputs_of(self, name, tile):
        spec = MODULES["modules"][name]
        block = self.adapter(name) if self.origin.get(name) == "real" else None
        return self.paths((block or {}).get("outputs", spec["outputs"]), tile)

    def outputs_ok(self, name, tile):
        return [rel(p) for p in self.outputs_of(name, tile) if not p.is_file()]

    OPS = {"--read": "read", "--assign": "assign", "--empty-tasks": "empty", "--recheck": "recheck", "--fix": "fix", "--apply": "apply"}

    def argv_of(self, block, op, extra, tiles_arg, name=None):
        """The adapter's command for an operation: the words of modules.json with the zone, tiles, folders and files put in."""
        template = block["ops"].get(op)
        if not template:
            return None
        work = tilemod.work_dir(self.zone)
        folder = tilemod.layer_input(self.zone, self.tiles) if "{tilesFolder}" in template else work / "public" / "tiles"
        ts = sorted(self.tiles, key=lambda t: tuple(map(int, t.split("_"))))
        east, south = [int(t.split("_")[0]) for t in ts], [int(t.split("_")[1]) for t in ts]
        values = {"py": os.environ.get(block.get("pyEnv", "")) or python(), "node": "node", "zone": self.zone, "tiles": tiles_arg, "run": self.run_id, "out": str(F / (name or "layers")),
                  "bbox": f"{min(east)}:{min(south)}:{max(east)}:{max(south)}", "tilesFolder": str(folder), "raw": str(work / "raw"),
                  "orders": next((e.split("=", 1)[1] for e in extra if e.startswith("--orders=")), ""),
                  "job": next((e.split("=", 1)[1] for e in extra if e.split("=")[0] in ("--recheck", "--fix", "--apply")), ""),
                  "assign": next((e.split("=", 1)[1] for e in extra if e.startswith("--assign=")), ""), "tasks": next((e.split("=", 1)[1] for e in extra if e.startswith("--empty-tasks=")), ""),
                  "step": next((e.split("=", 1)[1] for e in extra if e.startswith("--step=")), "")}
        return [word.format(**values) for word in template]

    def call(self, name, tile, cmd, cwd, origin, extra=(), whole=False):
        spec = MODULES["modules"][name]
        level = self.level_of(name, origin)
        tiles_arg = tile if level == "tile" and not whole else ",".join(self.tiles)
        out = F / name
        env = {**os.environ, "LQ_ORIGINS": json.dumps(self.where | self.origin), "LQ_CITY": "seoul", "LQ_ZONE": self.zone, "LQ_FACTORY_CACHE": str(CACHE), "FACTORY_CACHE": str(CACHE), "LQ_TERRAIN_CACHE": str(CACHE), "LQ_FACTORY": str(layout.REAL), "LQ_CACHE": str(CACHE), "LQ_THRESHOLDS": str(self.thresholds_path), "LQ_FACTORY_CONFIG": str(HERE / "config.json"), "FACTORY_RUN": self.run_id,
               "FACTORY_DIR": str(CACHE / "seoul" / "factory"), "LQ_TILES_DIRS": ":".join(tilemod.cache_roots()), "LQ_AGENT_CALLS_PER_RUN": str(limit("agentCallsPerRun")), "PYTHONWARNINGS": "ignore",
               "LQ_FACTS_HASH": hashlib.sha256(json.dumps(tilemod.facts_hashes(self.tiles), sort_keys=True).encode()).hexdigest()[:16]}
        if isinstance(cmd, dict):
            block = cmd["adapter"]
            op = next((self.OPS[e.split("=")[0]] for e in extra if e.split("=")[0] in self.OPS), "read" if "--read" in extra else "run")
            if self.local_only(name, op, origin):
                return False, "외부 호출을 사용하지 않는 실행"
            try:
                command = self.argv_of(block, op, extra, tiles_arg, name)
            except FileNotFoundError as exc:
                return False, str(exc)
            if not command:
                return False, f"{name} 모듈에 {op} 명령이 없다"
            if name == "agents" and op == "run" and getattr(self, "skip_file", None):
                command += ["--skip", str(self.skip_file)]
            heavy = block.get("heavy")
            script = Path(os.environ.get("LQ_FACTORY_HEAVY", CONFIG["heavyScript"])).expanduser()
            if heavy and script.is_file():
                command = ["bash", str(script), heavy, *command]
            done = subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True)
            if done.returncode:
                tail = (done.stderr or done.stdout).strip().splitlines()[-3:]
                return False, f"종료 코드 {done.returncode}: " + " | ".join(tail)
            if op != "run":
                return True, None
            missing = [rel(p) for pattern in block.get("outputs", spec["outputs"]) for p in self.paths([pattern], None) if not p.is_file()]
            return (False, "출력 없음: " + ", ".join(missing[:3])) if missing else (True, None)
        skip = [f"--skip={self.skip_file}"] if name == "agents" and not extra and getattr(self, "skip_file", None) else []
        command = [*cmd, *extra, *skip, f"--tiles={tiles_arg}", "--run", self.run_id, "--out", str(out)] + (["--zone", self.zone] if level == "zone" or whole else [])
        done = subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True)
        if done.returncode:
            tail = (done.stderr or done.stdout).strip().splitlines()[-3:]
            return False, f"종료 코드 {done.returncode}: " + " | ".join(tail)
        missing = [] if extra else self.outputs_ok(name, tile)
        return (False, "출력 없음: " + ", ".join(missing)) if missing else (True, None)

    def run_module(self, name, tiles=None, force=False):
        """Runs the module on the zone's tiles (or the zone) that are not done with the same inputs. Returns False when the module is not connected."""
        spec = MODULES["modules"][name]
        if name in self.blocked_modules():
            if name not in self.said:
                self.said.add(name)
                self.log(f"  {name}: 읽기 장부에 빈칸이나 반려가 있어 부르지 않는다")
            return False
        origin, cmd, cwd = self.resolve(name)
        if cmd and name in ("layers", "shape", "agents"):
            self.stamp("makeStartedAt")
        if cmd and name == "audit" and self.audit_dir():
            return False  # the audit is called when making is over, after the run is closed (wrap_up)
        if not cmd:
            if name not in self.missing:
                self.log(f"  {name}: 모듈이 연결되지 않았고 시험 파일도 쓰지 않는다. 이 일은 안 함으로 남는다")
            self.missing.add(name)
            return False
        self.origin[name] = origin
        self.sync()
        units = [(t, t) for t in (tiles or self.tiles)] if self.level_of(name, origin) == "tile" else [("*", None)]
        pending, skipped, deferred = [], 0, 0
        for key, tile in units:
            digest = self.input_hash(name, tile, origin)
            row = self.store.one("SELECT * FROM units WHERE zone=? AND module=? AND tile=?", self.zone, name, key)
            if row and row["input_hash"] == digest and not force:
                if row["state"] == "끝" and not self.outputs_ok(name, tile):
                    skipped += 1
                    continue
                if row["state"] == "뒤로 보냄":
                    deferred += 1
                    continue
            pending.append((key, tile, digest, row))
        started = time.time()
        failed = []

        def work(item):
            key, tile, digest, row = item
            began = time.time()
            ok, why = self.call(name, tile, cmd, cwd, origin)
            seconds = round(time.time() - began, 2)
            with self.store.lock:
                previous = row["reason"] if row else None
                count = (row["reason_count"] if row and previous == why else 0) + (0 if ok else 1)
                state = "끝" if ok else ("뒤로 보냄" if count >= limit("failuresBeforeDefer") else "깨짐")
                out_hash = hashlib.sha256("".join(str(jsonio.file_hash(p)) for p in self.outputs_of(name, tile)).encode()).hexdigest()[:12] if ok else None
                self.store.do("INSERT OR REPLACE INTO units(zone,module,tile,input_hash,state,attempts,reason,reason_count,output_hash,origin,at,seconds) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                              self.zone, name, key, digest, state, (row["attempts"] if row else 0) + 1, why, count, out_hash, origin, now(), seconds)
                self.units_done += 1
                crash = os.environ.get("LQ_FACTORY_CRASH_AFTER")
                if crash and self.units_done >= int(crash):
                    os._exit(137)
            if not ok:
                failed.append((key, why))

        width = 1 if spec["level"] == "zone" else self.workers
        with ThreadPoolExecutor(width) as pool:
            list(pool.map(work, pending))
        tag = "" if origin == "real" else " (시험 파일)"
        self.log(f"  {name}{tag}: {len(pending) - len(failed)}개 함, {skipped}개 건너뜀" + (f", 뒤로 보낸 {deferred}개" if deferred else "") + (f", 깨진 {len(failed)}개" if failed else "") + f", {round(time.time() - started)}초")
        for key, why in failed[:3]:
            self.log(f"    {key}: {why}")
        self.failed_units = getattr(self, "failed_units", {}) | {name: failed}
        return True

    def sync(self):
        """Tells the file layout which modules are test files: every module's origin, whether or not it ran in this run yet."""
        layout.set_origins(self.where | self.origin)

    # -- the queue of what was made before (EDITOR-PLAN.md 22) -------------------------------------------------------------------------
    def zone_of_key(self, key):
        """The zone a building key belongs to, from the landmark list, else None (the job is then taken by whichever zone runs first)."""
        if not key:
            return None
        listing = F / "landmarks" / "list.json"
        if listing.is_file():
            data = jsonio.read(listing)
            for item in (data if isinstance(data, list) else data.get("landmarks", data.get("entries", []))):
                if isinstance(item, dict) and key in item.get("keys", []) and item.get("zone"):
                    return item["zone"]
        if not hasattr(self, "_key_tiles"):
            self._key_tiles = {}
            ids = F / "facts" / "ids.tsv.gz"
            if ids.is_file():
                import gzip
                with gzip.open(ids, "rt") as stream:
                    for line in stream:
                        parts = line.rstrip("\n").split("\t")
                        if len(parts) >= 2:
                            self._key_tiles[parts[0]] = parts[1]
        tile = self._key_tiles.get(key)
        for name, tiles in zones.manifest_zones().items():
            if tile in tiles:
                return name
        return None

    def job_call(self, flag, job, name):
        path = F / "run" / "queue" / self.run_id / f"{job['id']}-{flag}.json"
        jsonio.write(path, job)
        origin, cmd, cwd = self.resolve("agents")
        ok, why = self.call("agents", None, cmd, cwd, origin, extra=[f"--{flag}={path}"], whole=True)
        result = F / "agents" / name / f"{job['id']}.json"
        if not ok:
            return None, why
        if not result.is_file():
            return None, f"출력 없음: agents/{name}/{job['id']}.json"
        return jsonio.read(result), None

    def finish_job(self, job, state, verdict=None, reason=None, **fields):
        sets = {"state": state, "verdict": verdict, "reason": reason, "updated": workqueue.now(), **fields}
        self.store.do("UPDATE queue SET " + ", ".join(f"{k}=?" for k in sets) + " WHERE id=?", *sets.values(), job["id"])
        self.units_done += 1
        crash = os.environ.get("LQ_FACTORY_CRASH_AFTER")
        if crash and self.units_done >= int(crash):
            os._exit(137)

    def record_in_ledger(self, job, verdict, commit, check):
        """The verdict, the comparison result and the commit are kept in F/run/inventory-verdicts.json (the ledger reads them back), and written into the inventory itself when that file is
        in the cache. The tracked inventory of the revive module is not edited by the run."""
        verdicts = workqueue.verdicts_path()
        data = json.loads(verdicts.read_text()) if verdicts.is_file() else {}
        data[job["ident"]] = {"verdict": verdict, "check": check, "commit": commit}
        jsonio.write(verdicts, data)
        path = workqueue.inventory_path()
        if not path.is_file() or CACHE not in path.resolve().parents:
            return
        content = json.loads(path.read_text())
        items = (content.get("entries") or content.get("items") or []) if isinstance(content, dict) else content
        for item in items:
            if workqueue.ident_of(item) == job["ident"]:
                item.update({"verdict": verdict, "check": check, "commit": commit})
        temp = path.with_name(path.name + f".{os.getpid()}.part")
        temp.write_text(json.dumps(content, ensure_ascii=False, indent=1) + "\n")
        os.replace(temp, path)

    def apply_job(self, job, verdict, check):
        result, why = self.job_call("apply", {**job, "verdict": verdict}, "apply")
        if result is None or not result.get("recorded"):
            self.finish_job(job, "실패", reason=f"지도·장부·서버 반영 실패: {why or result}")
            return False
        self.record_in_ledger(job, verdict, result.get("commit"), check)
        self.finish_job(job, "끝", verdict=verdict, commit_ref=result.get("commit"))
        return True

    def run_job(self, job):
        self.store.do("UPDATE queue SET state='진행', attempts=attempts+1, updated=? WHERE id=?", workqueue.now(), job["id"])
        job = {**job, "zone": self.zone}
        if job["kind"] == "fix":
            result, why = self.job_call("fix", job, "fix")
            if result is None or not result.get("ok"):
                self.finish_job(job, "실패", reason=f"{job['part']} 고치기 실패: {why or result.get('why')}")
            else:
                self.finish_job(job, "끝", verdict="고쳐서")
            return
        children = self.store.all("SELECT * FROM queue WHERE parent=?", job["id"])
        after_fix = bool(children)
        result, why = self.job_call("recheck", {**job, "afterFix": after_fix}, "recheck")
        if result is None:
            return self.finish_job(job, "실패", reason=f"대조 실패: {why}")
        if result.get("waiting") or any(p["ok"] is None for p in result["parts"]):
            # The photograph or the Gwangju comparison is not there yet: the reference check may match, but that is not a verdict.
            check = {"steps": result.get("steps", {}), "waiting": [p.get("why") for p in result["parts"] if p["ok"] is None]}
            self.store.do("UPDATE queue SET state='대기', verdict=?, reason=?, steps=?, updated=? WHERE id=?", "정본 일치, 사진 대기", "사진 대조 대기: " + "; ".join(str(w) for w in check["waiting"])[:300],
                          json.dumps(result.get("steps", {}), ensure_ascii=False), workqueue.now(), job["id"])
            self.record_in_ledger(job, "정본 일치, 사진 대기", None, check)
            self.units_done += 1
            return
        wrong = [p for p in result["parts"] if not p["ok"]]
        steps = json.dumps(result.get("steps", {}), ensure_ascii=False)
        check = {"steps": result.get("steps", {}), "wrongParts": [p["part"] for p in wrong]}
        self.store.do("UPDATE queue SET steps=?, wrong=? WHERE id=?", steps, json.dumps(wrong, ensure_ascii=False), job["id"])
        if not wrong:
            self.apply_job(job, "고쳐서" if after_fix else "그대로", check)
        elif after_fix:
            self.finish_job(job, "실패", reason="고친 뒤에도 틀린 부위: " + ", ".join(f"{p['part']}({p['why']})" for p in wrong))
        elif len(wrong) * 2 > len(result["parts"]):
            # More than half of the parts are wrong: a new model, and the parts and why are written down.
            reason = "고칠 부위가 절반을 넘음: " + ", ".join(f"{p['part']}({p['why']})" for p in wrong)
            self.finish_job(job, "끝", verdict="새로", reason=reason)
            self.record_in_ledger(job, "새로", None, check)
        else:
            for part in wrong:
                self.store.do("INSERT OR IGNORE INTO queue(kind, ident, name, key, zone, origin, part, parent, state, created, updated) VALUES('fix',?,?,?,?,?,?,?, '대기',?,?)",
                              f"fix|{job['id']}|{part['part']}", job["name"], job["key"], job["zone"], job["origin"], part["part"], job["id"], workqueue.now(), workqueue.now())
            self.finish_job(job, "수리", reason="고칠 부위: " + ", ".join(p["part"] for p in wrong))

    def process_queue(self):
        """Takes every open job of this zone out of the queue, one after the other, before anything is made new in the zone. A failed job is written down and the next one goes on."""
        queue = workqueue.Queue(self.store)
        queue.reset_interrupted()
        added = queue.sync(self.zone_of_key)
        origin, cmd, cwd = self.resolve("agents")
        if not cmd or not self.can("agents", "recheck"):
            self.skip_file = None
            counts = queue.counts(self.zone)
            if counts["남은"]:
                self.log(f"  재검증 큐: 남은 {counts['남은']}건. 일감을 꺼낼 agents 모듈이 연결되지 않았다")
            return
        self.origin.setdefault("agents", origin)
        self.sync()
        done = 0
        taken = set()
        for _ in range(100000):
            jobs = [j for j in queue.pending(self.zone) if j["id"] not in taken and (j["kind"] == "fix" or not self.store.one("SELECT 1 FROM queue WHERE parent=? AND state IN ('대기','진행')", j["id"]))]
            if not jobs:
                break
            taken.add(jobs[0]["id"])
            self.run_job(jobs[0])
            if self.store.one("SELECT state FROM queue WHERE id=?", jobs[0]["id"])["state"] == "수리":
                taken.discard(jobs[0]["id"])  # its mended parts are checked again when the fix jobs are done
            done += 1
        counts = queue.counts(self.zone)
        skip = F / "run" / "queue" / self.run_id / "skip.json"
        jsonio.write(skip, {"v": 1, "zone": self.zone, "keys": queue.open_keys()})
        self.skip_file = skip
        self.log(f"  재검증 큐: 새로 들어온 {added}건, 이번에 꺼낸 {done}건 · 남은 {counts['남은']}, 끝난 {counts['끝난']}, 실패 {counts['실패']} · 판정 " + ", ".join(f"{k} {v}" for k, v in counts["판정"].items()))

    def blocked_modules(self):
        """While the reading ledger has a blank or a rejection, the writers (layers, shape, agents) and what depends on them are not called (EDITOR-PLAN.md 21)."""
        if not self.blocked:
            return set()
        out, changed = {"layers", "shape", "agents"}, True
        while changed:
            changed = False
            for name, spec in MODULES["modules"].items():
                if name not in out and any(a in out for a in spec["after"]):
                    out.add(name)
                    changed = True
        return out

    def run_read(self, name, orders):
        """The module's own reading command with the work orders; False when it has none, is not connected or did nothing new."""
        spec = MODULES["modules"][name]
        origin, cmd, cwd = self.resolve(name)
        if not cmd or not self.can(name, "read"):
            return False
        digest = hashlib.sha256("|".join([name, origin, self.code_of(name, origin), THRESHOLDS_HASH, hashlib.sha256(json.dumps(jsonio.read(orders)["orders"], sort_keys=True).encode()).hexdigest()[:12], *[self.tile_hash(t) for t in self.tiles]]).encode()).hexdigest()[:16]
        row = self.store.one("SELECT * FROM units WHERE zone=? AND module=? AND tile='*'", self.zone, name + ":read")
        if row and row["input_hash"] == digest and row["state"] == "끝":
            return False
        tried = getattr(self, "read_tried", set())
        if (name, digest) in tried:
            return False  # the same orders were just given and did not settle it: the count of rejections moves it on
        tried.add((name, digest))
        self.read_tried = tried
        self.origin.setdefault(name, origin)
        self.sync()
        began = time.time()
        ok, why = self.call(name, None, cmd, cwd, origin, extra=["--read", f"--orders={orders}"], whole=True)
        self.store.do("INSERT OR REPLACE INTO units(zone,module,tile,input_hash,state,attempts,reason,reason_count,output_hash,origin,at,seconds) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                      self.zone, name + ":read", "*", digest, "끝" if ok else "깨짐", (row["attempts"] if row else 0) + 1, why, 0, None, origin, now(), round(time.time() - began, 2))
        self.log(f"  {name} 읽기{'' if origin == 'real' else ' (시험 파일)'}: {'끝' if ok else '깨짐 ' + str(why)}")
        return ok

    def assign(self, orders):
        """Gives the sources rejected three times to the agent path (a Claude call) instead of skipping them."""
        origin, cmd, cwd = self.resolve("agents")
        if not cmd or not self.can("agents", "assign"):
            self.log("  반려가 세 번 된 자료를 맡길 에이전트 실행 경로가 연결되지 않았다")
            return False
        self.origin.setdefault("agents", origin)
        self.sync()
        ok, why = self.call("agents", None, cmd, cwd, origin, extra=[f"--assign={orders}"], whole=True)
        self.log(f"  반려가 세 번 된 자료를 에이전트 실행 경로에 다시 배정함{'' if origin == 'real' else ' (시험 파일)'}: {'끝' if ok else '깨짐 ' + str(why)}")
        return ok

    def fill_empty(self):
        """EDITOR-PLAN.md 21.2: items facts left empty, and items it filled with a computed value, go on to step 9 (public and aerial photographs) and step 10 (street photographs)
        through the agent path. A building with a found value is made again. Computed values are shown as `찾는 중` until a photograph gives the value."""
        if "facts" not in self.origin:
            return
        agents_origin = self.resolve("agents")[0]
        if agents_origin:
            self.origin.setdefault("agents", agents_origin)
            self.sync()
        found_file = F / "agents" / "found" / f"{self.zone}.json"
        for _ in range(limit("emptySteps") + 1):
            tasks, tiles_with = [], set()
            found = {(x["key"], x["item"]) for x in jsonio.read(found_file)["found"]} if found_file.is_file() else set()
            for tile in self.tiles:
                path = F / "facts" / f"{tile}.json.gz"
                if not path.is_file():
                    continue
                for key, entry in jsonio.read(path)["buildings"].items():
                    for item in entry.get("empty", []) + entry.get("computed", []):
                        if (key, item) not in found:
                            tasks.append({"key": key, "tile": tile, "item": item, "why": "빈 항목" if item in entry.get("empty", []) else "계산값"})
            if not tasks:
                break
            order = F / "run" / "tasks" / self.run_id / f"empty-{len(tasks)}.json"
            jsonio.write(order, {"v": 1, "zone": self.zone, "tasks": tasks})
            origin, cmd, cwd = self.resolve("agents")
            if not cmd or not self.can("agents", "empty"):
                break
            self.origin.setdefault("agents", origin)
            self.sync()
            before = len(found)
            for step in (9, 10):
                ok, why = self.call("agents", None, cmd, cwd, origin, extra=[f"--empty-tasks={order}", f"--step={step}"], whole=True)
                if not ok:
                    self.log(f"  빈 항목 찾기 {step}단계 깨짐: {why}")
                    break
            found_now = {(x["key"], x["item"]) for x in jsonio.read(found_file)["found"]} if found_file.is_file() else set()
            self.log(f"  빈 항목과 계산값 항목 {len(tasks)}개를 사진에서 찾는다: 새로 나온 값 {len(found_now) - before}개")
            if len(found_now) == before:
                break
            for tile in {t["tile"] for t in tasks if (t["key"], t["item"]) in found_now}:
                for module in ("facts", "shape", "verify"):
                    self.store.do("DELETE FROM units WHERE zone=? AND module=? AND tile=?", self.zone, module, tile)
            self.run_module("facts")
        remaining = []
        for tile in self.tiles:
            path = F / "facts" / f"{tile}.json.gz"
            if path.is_file():
                for key, entry in jsonio.read(path)["buildings"].items():
                    remaining += [(key, item) for item in entry.get("empty", []) + entry.get("computed", [])]
        files = [p for p in [found_file if found_file.exists() else None, *[F / "facts" / f"{t}.json.gz" for t in self.tiles if (F / "facts" / f"{t}.json.gz").is_file()]] if p]
        if files:
            self.record(2, "F4", "대기" if remaining else "통과", f"찾는 중 {len(remaining)}항목(건물 {len({k for k, _ in remaining})}채)" if remaining else "빈 항목과 계산값 항목이 모두 사진에서 값을 얻음", [self.manifest("F4", files)])

    def module_ok(self, name):
        """True when the module is connected and every unit of it ended."""
        if name in self.missing or name not in self.origin:
            return False
        rows = self.store.all("SELECT state FROM units WHERE zone=? AND module=?", self.zone, name)
        expected = len(self.tiles) if self.level_of(name, self.origin[name]) == "tile" else 1
        return len(rows) >= expected and all(r["state"] == "끝" for r in rows)

    def sources_dir(self):
        """The sources module's folder (registry, scan, report, Tracker) when it is connected; LQ_FACTORY_SOURCES_DIR points at one that is not merged yet."""
        if self.mode == "fixture":
            return None
        for candidate in (os.environ.get("LQ_FACTORY_SOURCES_DIR"), str(REPO / "game-map/tools/factory/sources")):
            if candidate and (Path(candidate) / "sources.py").is_file():
                return Path(candidate)
        return None

    def sources_env(self):
        from paths import F as real
        return {**os.environ, "FACTORY_DIR": str(real), "FACTORY_RUN": self.run_id, "LQ_REPO_ROOT": str(CACHE.parents[1])}

    def start_check(self):
        """EDITOR-PLAN.md 4.1: sources.py scan names every unregistered or doubly registered file, every missing or changed file and every rejected group; exit 2 refuses the run."""
        folder = self.sources_dir()
        if not folder:
            return False
        done = subprocess.run([sys.executable, str(folder / "sources.py"), "scan"], capture_output=True, text=True, env=self.sources_env())
        text = (done.stdout + done.stderr).strip()
        path = F / "run" / "evidence" / self.run_id / "P1.scan.txt"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text + "\n")
        self.origin["sources"] = "real"
        ok = done.returncode == 0
        self.record(1, "P1", "통과" if ok else "실패", text.splitlines()[-1] if ok else f"거절 {len(text.splitlines())}줄: " + " | ".join(text.splitlines()[:3]), [path], origin_note=False)
        if not ok:
            raise Stop("자료 등록부 시작 검사(sources.py scan)가 거절했다: " + (text.splitlines() or [""])[0])
        return True

    # -- start ----------------------------------------------------------------------------------------------------------------------
    def start(self):
        thresholds = F / "run" / "thresholds" / f"{self.run_id}.json"
        thresholds.parent.mkdir(parents=True, exist_ok=True)
        thresholds.write_bytes((HERE / "thresholds.json").read_bytes())
        self.thresholds_path = thresholds
        self.counts = {}
        self.where = {name: self.resolve(name)[0] for name in MODULES["modules"] if self.resolve(name)[0]}
        self.sync()

    def stage1(self):
        self.log("1단계 구역 경계")
        if self.start_check():
            pass
        elif self.run_module("sources"):
            data = F / "sources" / "check.json"
            result = jsonio.read(data) if data.is_file() else {}
            ok = result.get("ok") is True
            self.record(1, "P1", "통과" if ok else "실패", "등록부 통과" if ok else "빠진 파일: " + ", ".join(result.get("missing", [])[:5]), [data if data.is_file() else HERE / "modules.json"])
            if not ok:
                raise Stop("자료 등록부 시작 검사가 거절했다")
        baseline = REPO / "game-map/tools/factory/baseline/baseline.json"
        if not baseline.is_file() and self.mode != "real":
            baseline = HERE / "fixture" / "baseline.json"
        if baseline.is_file():
            self.record(1, "P2", "통과", "기준판 " + str(jsonio.file_hash(baseline)) + ("" if "fixture" not in str(baseline) else " · 시험 파일"), [baseline], origin_note=False)
        left = self.store.all("SELECT module, tile, state FROM units WHERE zone=? AND state!='끝'", self.zone)
        self.record(1, "P3", "통과", ("이어 함, 끝나지 않은 일 %d개" % len(left)) if self.resumed else "남은 것 없음", [HERE / "thresholds.json"], origin_note=False)
        spec = zones.PLACES / f"{self.zone}-manifest.json"
        evidence = spec if spec.is_file() else RUN / "zones" / "seoul-tiles.json"
        if self.tiles and evidence.is_file():
            self.record(1, "Z1", "통과", f"{len(self.tiles)}조각", [evidence], origin_note=False)
            self.track_zone_file(spec)
            out = []
            wanted = set(self.tiles)
            for place in zones.landmarks_of(self.zone):
                lon, lat = place.get("lonlat", [None, None])
                if lon is None or grid.tile_of(lon, lat) not in wanted:
                    out.append(place["name"])
            ledger = zones.PLACES / f"{self.zone}-landmarks.json"
            self.record(1, "Z2", "통과" if not out else "실패", "명소 %d곳 모두 구역 안" % len(zones.landmarks_of(self.zone)) if not out else "구역 밖: " + ", ".join(out[:5]), [ledger if ledger.is_file() else evidence], origin_note=False)

    def track_zone_file(self, manifest, force=False):
        """The zone's tile list is a source file the run opens itself, so the run reads it through the Tracker."""
        folder = self.sources_dir()
        if not folder or not manifest.is_file():
            return
        marker = F / "run" / "evidence" / self.run_id / "zone-file.tracked"
        if marker.is_file() and not force:
            return
        os.environ.update({"FACTORY_DIR": str(CACHE / "seoul" / "factory"), "FACTORY_RUN": self.run_id})
        sys.path.insert(0, str(folder))
        from track import Tracker
        with Tracker(reader="run", run=self.run_id).read(manifest, "명소") as read:
            read.row()
            read.in_zone(len(self.tiles))
            read.adopt("tiles_east", 1)
            read.adopt("tiles_south", 1)
        marker.parent.mkdir(parents=True, exist_ok=True)
        marker.write_text("1")

    def emit_tile_reads(self):
        """What the map's tools read while the zone's tiles were made, written for the sources report (tile_reads.py)."""
        folder = self.sources_dir()
        if not folder:
            return
        work = tilemod.work_dir(self.zone)
        built = [t for t, how in tilemod.steps(self.zone).get("built", {}).items() if how == "whole"]
        marker = work / "reads.done"
        version = hashlib.sha256((HERE / "tile_reads.py").read_bytes() + (HERE / "zone_scan.py").read_bytes()).hexdigest()[:12]
        if not built or (marker.is_file() and marker.read_text().split()[0] == version) or not (work / "raw").is_dir():
            return
        # The zone's earlier lines of the run reader go, so a second reading does not count twice.
        mine = {r["run_id"] for r in self.store.all("SELECT run_id FROM runs WHERE zone=?", self.zone)}
        old = CACHE / "seoul" / "factory" / "run" / "reads.jsonl"
        if old.is_file():
            keep = [line for line in old.read_text().splitlines() if line.strip() and json.loads(line).get("run") not in mine]
            old.write_text("".join(line + "\n" for line in keep))
        arguments = {"zone": self.zone, "run_id": self.run_id, "raw": str(work / "raw"), "tiles_folder": str(work / "public" / "tiles"), "built": built, "cache": str(CACHE),
                     "sources_dir": str(folder), "factory_dir": str(CACHE / "seoul" / "factory"), "geodata": str(GAME_MAP / "geodata")}
        done = subprocess.run([python(), str(HERE / "tile_reads.py"), json.dumps(arguments)], capture_output=True, text=True, env={**os.environ, "PYTHONWARNINGS": "ignore"})
        if done.returncode:
            self.log("  읽기 기록을 쓰지 못했다: " + " | ".join(done.stderr.strip().splitlines()[-2:]))
            return
        for line in done.stderr.strip().splitlines():
            if line.startswith("읽지 못함"):
                self.log("  " + line)
        count = int(done.stdout.strip().splitlines()[-1])
        self.track_zone_file(zones.PLACES / f"{self.zone}-manifest.json", force=True)
        marker.write_text(f"{version} {count}")
        self.log(f"  조각을 만들며 읽은 자료 {count}곳을 읽기 기록에 적었다")

    # -- stage 2 ----------------------------------------------------------------------------------------------------------------------
    def stage2(self):
        self.log("2단계 조각 → 층 → 대조 → 모양")
        roots = tilemod.cache_roots()
        built = None
        if self.opts.get("build", True):
            try:
                built = tilemod.ensure(self.zone, self.tiles, log=self.log, workers=max(1, min(self.workers, 3)))
                if self.mode == "real":
                    tilemod.layer_input(self.zone, self.tiles)
            except RuntimeError as error:
                self.log(f"  조각 만들기 실패: {error}")
                self.record(2, "C1", "실패", str(error)[:200], [HERE / "config.json"], origin_note=False)
        have = [t for t in self.tiles if tilemod.root_of(t)]
        index_files = sorted({Path(tilemod.root_of(t)) / "index.json" for t in have})
        if index_files and not (built is None and self.opts.get("build", True)):
            note = "" if not built else f" · 새로 만든 {len(built['built'])}, 없던 {len(built['missing'])}, 모자라던 {len(built['thin'])}"
            self.record(2, "C1", "통과" if len(have) == len(self.tiles) else "실패", f"{len(have)}/{len(self.tiles)}조각{note}", index_files, origin_note=False)
        work = tilemod.work_dir(self.zone)
        if self.opts.get("check_map", True) and index_files:
            ok, lines = tilemod.check(self.zone, self.tiles)
            files = [work / "public" / "tiles" / "index.json"] if (work / "public" / "tiles" / "index.json").is_file() else index_files
            self.record(2, "C2", "통과" if ok else "실패", " / ".join(lines), files, origin_note=False)
        if built:
            self.record_coverage(built["coverage"])
        self.emit_tile_reads()
        self.check_edges(index_files)
        self.check_registration(built)
        clean, _ = ledger.phase(self)
        self.blocked = not clean
        version, discarded = tilemod.facts_version(self.zone)
        if discarded:
            self.blocked = True
            self.log(f"  대조표 판 {version}은 버린 목록에 있어 만들기를 시작하지 않는다")
        if clean:
            self.stamp("readFinishedAt")
        if self.blocked:
            self.log("  읽기 장부가 깨끗하지 않아 만들기를 시작하지 않는다")
        for name in ("layers", "facts"):
            self.run_module(name)
        self.fill_empty()
        if (F / "facts" / "replaced.json").is_file() and self.opts.get("build", True) and tilemod.steps(self.zone).get("coverageKey"):
            self.record_coverage(tilemod.coverage(self.zone, self.tiles))
        self.run_module("shape")
        self.update_buildings()
        self.check_layers()
        self.merge_layers_into_tiles()
        self.check_dangling()
        self.check_duplicates()
        self.check_sites()
        self.check_facts()

    def record_coverage(self, cov):
        """C3: the zone's tiles hold every building of the original data, except what the list of pulled-down buildings (facts) explains and the slivers nothing can draw."""
        work = tilemod.work_dir(self.zone)
        gaps = {t: c["missing"] for t, c in cov.items() if c["missing"]}
        raw = sum(c["raw"] for c in cov.values())
        gone = [dict(item, tile=t) for t, c in cov.items() for item in c.get("replaced", [])]
        if gone:
            jsonio.write(work / "replaced-buildings.json", {"v": 1, "zone": self.zone, "items": gone})
        sliver = [dict(item, tile=t) for t, c in cov.items() for item in c.get("invisible", [])]
        if sliver:
            jsonio.write(work / "invisible-buildings.json", {"v": 1, "zone": self.zone, "items": sliver})
        left = [dict(item, tile=t) for t, c in cov.items() for item in (c.get("keys") or []) if isinstance(item, dict)]
        if left:
            jsonio.write(work / "missing-buildings.json", {"v": 1, "zone": self.zone, "items": left})
        self.record(2, "C3", "통과" if sum(gaps.values()) <= limit("tileMissingMax") else "실패",
                    f"원본 {raw}채 가운데 빠진 {sum(gaps.values())}채(조각 {len(gaps)}개)" + (f" · 넓이 1㎡ 미만이라 그릴 것이 없는 도형 {len(sliver)}개는 건물키와 넓이를 invisible-buildings.json에 적음" if sliver else "") + (f" · 대장에 더 늦은 본동이 있어 뺀 헐린 건물 {len(gone)}채는 근거와 함께 replaced-buildings.json에 적음" if gone else ""),
                    [work / "coverage.json", *([work / "invisible-buildings.json"] if sliver else []), *([work / "replaced-buildings.json"] if gone else []), *([work / "missing-buildings.json"] if left else [])], origin_note=False)

    def check_registration(self, built):
        """The zone must be in the region list, the tile list's region origins and the area names, put there by the run (tiles.register), never by hand."""
        registered = tilemod.steps(self.zone).get("registered")
        if not registered:
            return
        work = tilemod.work_dir(self.zone)
        folder = work / "public" / "tiles"
        regions = jsonio.read(work / "register" / "regions.json") if (work / "register" / "regions.json").is_file() else []
        index = json.loads((folder / "index.json").read_text())
        areas = json.loads((folder / "areas.json").read_text()) if (folder / "areas.json").is_file() else {"names": [], "tiles": {}}
        problems = []
        if not any(region["id"] == self.zone for region in regions):
            problems.append("구역 목록에 없음")
        if self.zone not in index.get("regions", {}):
            problems.append("조각 목록의 구역 원점에 없음")
        if registered["title"] not in areas["names"]:
            problems.append("구역 이름 자료에 구역 이름이 없음")
        if set(areas["tiles"]) != set(index["tiles"]):
            problems.append("구역 이름 자료의 조각이 조각 목록과 다름")
        files = [p for p in (work / "register" / "regions.json", work / "register" / f"{self.zone}.json", folder / "index.json", folder / "areas.json") if p.is_file()]
        self.record(2, "Z3", "실패" if problems else "통과", ", ".join(problems) or f"구역 이름 {registered['title']} · 구역 {registered['regions']}개 · 이름 {registered['areaNames']}개", files, origin_note=False)

    def check_edges(self, index_files):
        if not index_files or not any(tilemod.root_of(t) for t in self.tiles):
            return
        zone_of = {}
        for z, ts in zones.manifest_zones().items():
            if z != self.zone:
                for t in ts:
                    zone_of.setdefault(t, []).append(z)
        result, path = edges.check(self.zone, self.tiles, zone_of, limit("edgeHeightM"), limit("edgeRoadM"), limit("edgeRoadMatch"))
        touching = ", ".join(result["neighbourZones"]) or "없음"
        self.record(2, "E1", "통과" if result["ok"] else "실패",
                    f"맞닿는 변 {result['edges']}개(이웃 구역: {touching}) · 높이 차 최대 {result['worstHeightDiffM']}m · 도로 {result['roadCrossings']}곳 가운데 어긋난 {result['unmatchedRoads']}곳",
                    [path, *index_files], origin_note=False)

    def keys_of(self, tile):
        sys.path.insert(0, str(HERE / "fixture"))
        import fixture as fx
        return fx.buildings(tile)[0]

    def update_buildings(self):
        rows = []
        for tile in self.tiles:
            facts = F / "facts" / f"{tile}.json.gz"
            shape = F / "shape" / f"{tile}.json.gz"
            if not facts.is_file():
                continue
            have = set(self.store_keys(tile))
            digest = self.store.one("SELECT input_hash h FROM units WHERE zone=? AND module='facts' AND tile=?", self.zone, tile)
            for key in jsonio.read(facts)["buildings"]:
                if key not in have:
                    rows.append((key, tile, self.zone, "일반", "대조", digest["h"] if digest else None, 0, None, 0, None, now()))
        if rows:
            self.store.many("INSERT OR IGNORE INTO buildings VALUES(?,?,?,?,?,?,?,?,?,?,?)", rows)
        for tile in self.tiles:
            shape = F / "shape" / f"{tile}.json.gz"
            if shape.is_file():
                self.store.many("UPDATE buildings SET state='결정', updated=? WHERE key=? AND state='대조'", [(now(), key) for key in jsonio.read(shape)["buildings"]])

    def store_keys(self, tile):
        return [r["key"] for r in self.store.all("SELECT key FROM buildings WHERE tile=?", tile)]

    def check_sites(self):
        """C7: every site of the facts files with an outline (building site, vacant lot) is a street record of role `site` in its tile."""
        if not all(tilemod.root_of(t) for t in self.tiles) or not all((F / "facts" / f"{t}.json.gz").is_file() for t in self.tiles):
            return
        import gzip
        wanted = held = 0
        short = []
        for tile in self.tiles:
            sites = [s for s in jsonio.read(F / "facts" / f"{tile}.json.gz").get("sites", []) if len(s.get("outline") or []) >= 4]
            root = Path(tilemod.root_of(tile))
            entry = json.loads((root / "index.json").read_text())["tiles"][tile]
            base = root / tile / f"street-{entry['layers']['street'][0][:12]}.json"
            path = base.with_name(base.name + ".gz") if base.with_name(base.name + ".gz").is_file() else base
            raw = path.read_bytes()
            records = json.loads(gzip.decompress(raw) if path.suffix == ".gz" else raw)["data"].get("records", [])
            mine = [r for r in records if r.get("role") == "site"]
            wanted += len(sites)
            held += len(mine)
            if len(mine) != len(sites):
                short.append(tile)
        path = tilemod.work_dir(self.zone) / "public" / "tiles" / "index.json"
        self.record(2, "C7", "통과" if wanted == held and not short else "실패", f"대조표의 공사장·빈 땅 {wanted}곳, 조각의 site 기록 {held}개" + (f" · 다른 조각: {', '.join(short[:6])}" if short else ""), [path], origin_note=False)

    def check_duplicates(self):
        """C6: a building key stands in one tile only, and the facts version in use is not on the list of discarded versions."""
        if not all(tilemod.root_of(t) for t in self.tiles):
            return
        seen, twice = {}, []
        for tile in self.tiles:
            for key in self.keys_of(tile):
                if key in seen and seen[key] != tile:
                    twice.append(key)
                seen.setdefault(key, tile)
        version, discarded = tilemod.facts_version(self.zone)
        work = tilemod.work_dir(self.zone)
        path = work / "duplicate-buildings.json"
        jsonio.write(path, {"v": 1, "zone": self.zone, "twice": sorted(twice), "factsVersion": version, "discarded": discarded})
        problems = ([f"두 조각에 있는 건물 {len(twice)}채"] if twice else []) + ([f"대조표 판 {version}은 버린 목록에 있다: {discarded}"] if discarded else [])
        self.record(2, "C6", "실패" if problems else "통과", ", ".join(problems) or f"같은 건물키가 두 조각에 있는 것 0, 대조표 판 {version}", [path, work / "public" / "tiles" / "index.json"], origin_note=False)

    def check_dangling(self):
        """C5: a shop, an entrance, a fence or an open space that names a building must name one the tiles hold."""
        if not all(tilemod.root_of(t) for t in self.tiles):
            return
        result = tilemod.dangling_refs(self.zone, self.tiles)
        work = tilemod.work_dir(self.zone)
        path = work / "dangling-references.json"
        jsonio.write(path, {"v": 1, "zone": self.zone, **result})
        total = sum(len(v) for v in result["dangling"].values())
        index = work / "public" / "tiles" / "index.json"
        self.record(2, "C5", "통과" if total == 0 else "실패",
                    f"층 파일 {result['files']}개에서 건물키 {result['checked']}개를 가리킴, 없는 건물을 가리키는 것 {total}개" + (": " + ", ".join(f"{k} {len(v)}" for k, v in result["dangling"].items()) if total else ""),
                    [path, index if index.is_file() else path], origin_note=False)

    def merge_layers_into_tiles(self):
        """L3: the layers module's new layers go into the zone's tile folder (tiles.merge_layers), then the tile check runs over the merged folder."""
        if "layers" not in self.origin or self.origin["layers"] != "real":
            return
        if not self.module_ok("layers"):
            self.record(2, "L3", "실패", "층 제작 실패로 지난 결과를 섞지 않음", [], origin_note=False)
            return
        result = tilemod.merge_layers(self.zone, self.tiles)
        work = tilemod.work_dir(self.zone)
        index = work / "public" / "tiles" / "index.json"
        if result is None or result.get("stale"):
            why = "layers의 합친 조각 폴더(F/layers-set)가 지금 조각(건물 목록·표고)으로 만든 것이 아니다. run_set.sh를 지금 조각으로 다시 돌려야 한다" if result else "layers의 합친 조각 폴더(F/layers-set)가 없거나 구역의 조각이 모자라다"
            self.record(2, "L3", "실패", why, [index] if index.is_file() else [], origin_note=False)
            return
        ok, lines = tilemod.check(self.zone, self.tiles)
        self.record(2, "L3", "통과" if ok else "실패", f"새 층이 든 조각 {result['merged']}개, 층 {', '.join(result.get('layers', [])) or '변화 없음'} · " + " / ".join(lines), [index], origin_note=False)

    def check_layers(self):
        """L1, L2 from the layers reports: one report.json for the zone (the real module) or one per tile (the test files)."""
        if "layers" not in self.origin:
            return
        single = F / "layers" / "report.json"
        per_tile = [F / "layers" / t / "report.json" for t in self.tiles]
        done = [single] if single.is_file() else [p for p in per_tile if p.is_file()]
        ok = self.module_ok("layers") and bool(done)
        if not done:
            return
        absent, bad = 0, []
        for path in done:
            for item in jsonio.read(path).get("absent", []):
                absent += 1
                if item.get("found", 0) != 0:
                    bad.append(item["layer"])
        tiles_in = len(jsonio.read(single).get("tiles", {})) if single.is_file() else len(done)
        self.record(2, "L1", "통과" if ok else "실패", f"보고 {tiles_in}/{len(self.tiles)}조각", [self.manifest("L1", done)])
        self.record(2, "L2", "통과" if not bad else "실패", f"원천에 남은 것이 0인 층 {absent}건" if not bad else "원천에 남은 것이 있는 층: " + ", ".join(sorted(set(bad))), [self.manifest("L2", done)])

    def check_facts(self):
        if "facts" in self.origin or all((F / "facts" / f"{t}.json.gz").is_file() for t in self.tiles):
            facts = [F / "facts" / f"{t}.json.gz" for t in self.tiles]
            done = [p for p in facts if p.is_file()]
            lost, absent_in_tile = 0, {}
            for tile, path in zip(self.tiles, facts):
                if path.is_file():
                    have = jsonio.read(path)["buildings"]
                    in_tile = set(self.keys_of(tile))
                    lost += len(in_tile - set(have))
                    for key in set(have) - in_tile:
                        absent_in_tile.setdefault(key.split("/")[0], []).append(key)
            if done:
                self.record(2, "F1", "통과" if lost == 0 and len(done) == len(facts) else "실패", f"조각 {len(done)}/{len(facts)}, 대조표에 없는 건물 {lost}채", [self.manifest("F1", done)])
                removed = set(tilemod.removed_keys(self.tiles))
                standing = sorted(removed & {k for t in self.tiles for k in self.keys_of(t)})
                if standing:
                    absent_in_tile["빼야 하는데 서 있는 건물"] = standing
                total = sum(len(v) for v in absent_in_tile.values())
                self.record(2, "C4", "통과" if total == 0 else "실패", f"대조표의 건물 가운데 조각에 없는 {total}채" + (" (" + ", ".join(f"{k} {len(v)}" for k, v in sorted(absent_in_tile.items())) + ")" if total else ""), [self.manifest("C4", done)])
            summaries = [F / "facts" / "summary" / f"{t}.json" for t in self.tiles] if (F / "facts" / "summary").is_dir() else ([F / "facts" / "summary.json"] if (F / "facts" / "summary.json").is_file() else [])
            if summaries:
                self.record(2, "F3", "통과" if len(summaries) in (1, len(self.tiles)) else "실패", f"요약 {len(summaries)}개", [self.manifest("F3", summaries)])
        self.check_reads()
        if "shape" in self.origin:
            shapes = [F / "shape" / f"{t}.json.gz" for t in self.tiles]
            done = [p for p in shapes if p.is_file()]
            lost = bad = 0
            for tile, path in zip(self.tiles, shapes):
                if path.is_file():
                    data = jsonio.read(path)["buildings"]
                    lost += len(set(self.keys_of(tile)) - set(data))
                    bad += sum(1 for v in data.values() if v.get("v") != 1 or "facts" not in v)
            if done:
                self.record(2, "H1", "통과" if lost == 0 and bad == 0 and len(done) == len(shapes) else "실패", f"조각 {len(done)}/{len(shapes)}, 설정 없는 건물 {lost}채, 형식이 틀린 {bad}채", [self.manifest("H1", done)])

    def check_reads_real(self):
        """EDITOR-PLAN.md 4.1 end check by sources.py report: every used Seoul source has rows read, every (reader, layer) use has rows, rows in the zone were adopted,
        and a Seoul source named without a file counts as missing. What it fails on is written as it is."""
        folder = self.sources_dir()
        done = subprocess.run([sys.executable, str(folder / "sources.py"), "report", "--json"], capture_output=True, text=True, env=self.sources_env())
        path = F / "run" / "evidence" / self.run_id / "F2.sources-report.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(done.stdout or done.stderr)
        try:
            data = json.loads(done.stdout)
        except json.JSONDecodeError:
            self.record(2, "F2", "실패", "읽기 보고를 읽지 못함: " + (done.stderr or done.stdout)[:200], [path], origin_note=False)
            return
        kinds = {}
        for line in data["fails"]:
            head = line.split(":")[0] if line.startswith(("읽은 행 0", "없는 서울 자료")) else "구역 안 행이 있으나 채택 0"
            kinds[head] = kinds.get(head, 0) + 1
        absent = [line.split(":", 1)[1].strip().split(" ")[0] for line in data["fails"] if line.startswith("없는 서울 자료")]
        text = f"실패 {len(data['fails'])}건 · " + ", ".join(f"{k} {v}건" for k, v in kinds.items()) + (f" · 없는 서울 자료 {', '.join(absent)}" if absent else "") if data["fails"] else f"서울 자료 모두 읽고 채택함(읽기 기록 {len(data['rows'])}곳)"
        files = [path, *layout.glob_all("*/reads.jsonl")] if False else [path, *[p for p in sorted((CACHE / "seoul" / "factory").glob("*/reads.jsonl"))]]
        self.record(2, "F2", "통과" if done.returncode == 0 else "실패", text, files, origin_note=False)

    def registry(self):
        real = REPO / "game-map/tools/factory/sources/registry.json"
        if self.mode == "fixture":
            return HERE / "fixture" / "registry.json", "fixture"
        return (real, "real") if real.is_file() else (None, None)

    def check_reads(self):
        if self.sources_dir():
            return self.check_reads_real()
        path, kind = self.registry()
        if not path:
            return
        registry = json.loads(path.read_text())
        runs = {r["run_id"] for r in self.store.all("SELECT run_id FROM runs WHERE zone=?", self.zone)}
        files = layout.glob_all("*/reads.jsonl")
        rows = {}
        for file in files:
            for line in jsonio.read_lines(file):
                if line.get("run") in runs:
                    item = rows.setdefault(line["source"], {"rows": 0, "inZone": 0, "adopted": 0})
                    item["rows"] += line.get("rows", 0)
                    item["inZone"] += line.get("inZone", 0)
                    item["adopted"] += sum(line.get("adopted", {}).values())
        self.store.do("DELETE FROM source_use WHERE run_id=?", self.run_id)
        for source, item in rows.items():
            self.store.do("INSERT OR REPLACE INTO source_use VALUES(?,?,?,?,?,?)", self.run_id, source, "", item["rows"], item["inZone"], item["adopted"])
        zero, none_in_zone, unused = [], [], []
        for group in registry["groups"]:
            if not group.get("use"):
                continue
            item = rows.get(group["id"], {"rows": 0, "inZone": 0, "adopted": 0})
            if item["rows"] < limit("sourceRowsMin"):
                zero.append(group["id"])
            elif item["inZone"] == 0:
                none_in_zone.append(group["id"])
            elif item["adopted"] < limit("inZoneAdoptedMin"):
                unused.append(group["id"])
        bad = zero + unused
        text = ("읽은 행 0: " + ", ".join(zero) if zero else "") + (" · 구역 안에 행이 있는데 채택 0: " + ", ".join(unused) if unused else "")
        text = text.strip(" ·") or f"서울 자료 {sum(1 for g in registry['groups'] if g.get('use'))}개 모두 읽고 채택함"
        if none_in_zone:
            text += " · 구역 안 0: " + ", ".join(none_in_zone)
        self.record(2, "F2", "실패" if bad else "통과", text, [path, *files], origin_note=True)

    # -- stage 3 ----------------------------------------------------------------------------------------------------------------------
    def stage3(self):
        self.log("3단계 생성 → 검증 → 시트")
        self.run_module("verify")
        self.update_after_verify()
        files = [F / "verify" / f"{t}.json.gz" for t in self.tiles if (F / "verify" / f"{t}.json.gz").is_file()]
        if files and "verify" in self.origin:
            totals = {}
            for path in files:
                for entry in jsonio.read(path)["buildings"].values():
                    for name in ("V1", "V2", "V3", "V4", "V5", "V6", "V7", "T1", "T2", "T3", "T4", "T5"):
                        item = totals.setdefault(name, [0, 0])
                        item[1] += 1
                        item[0] += bool(entry["checks"].get(name, {}).get("ok"))
            held = self.store.one("SELECT COUNT(*) c FROM buildings WHERE zone=? AND reason_count>=?", self.zone, limit("failuresBeforeDefer"))["c"]
            manifest = self.manifest("verify", files)
            for name, (ok, total) in totals.items():
                self.record(3, name, "통과" if ok == total and len(files) == len(self.tiles) else "실패", f"{ok}/{total}채" + (f" · 뒤로 보낸 {held}채" if ok != total else ""), [manifest])
        self.run_module("sheets")
        sheet = F / "run" / "sheets" / f"{self.zone}.json"
        if sheet.is_file() and "sheets" in self.origin:
            data = jsonio.read(sheet)
            for name in ("T6", "T7", "T8"):
                self.record(3, name, "통과" if data["checks"].get(name, {}).get("ok") else "실패", None, [sheet])
            self.record(3, "W1", "통과" if data["verdict"] == "pass" else "실패", f"판정 항목 {len(data['items'])}개", [sheet])

    def update_after_verify(self):
        for tile in self.tiles:
            path = F / "verify" / f"{tile}.json.gz"
            unit = self.store.one("SELECT input_hash h, state s FROM units WHERE zone=? AND module='verify' AND tile=?", self.zone, tile)
            if not path.is_file() or not unit or unit["s"] != "끝":
                continue
            marker = F / "run" / "ingested" / f"{self.zone}-{tile}.hash"
            if marker.is_file() and marker.read_text() == unit["h"] + str(jsonio.file_hash(path)):
                continue
            data = jsonio.read(path)["buildings"]
            order = (self.store.one("SELECT COALESCE(MAX(order_no),0) m FROM buildings WHERE zone=?", self.zone)["m"])
            with self.store.lock:
                for key, entry in data.items():
                    row = self.store.one("SELECT * FROM buildings WHERE key=?", key)
                    if not row:
                        continue
                    self.store.do("DELETE FROM attempts WHERE key=?", key)
                    for number, item in enumerate(entry.get("attempts", []), 1):
                        self.store.do("INSERT INTO attempts VALUES(?,?,?,?,?)", key, number, item["reason"], item["change"], now())
                    failed = [a for a in entry.get("attempts", []) if not a.get("ok")]
                    if entry["state"] == "통과":
                        self.store.do("UPDATE buildings SET state='검증', attempts=?, reason=NULL, reason_count=0, order_no=NULL, updated=? WHERE key=?", len(entry.get("attempts", [])), now(), key)
                    else:
                        reason = failed[-1]["reason"] if failed else "검증 실패"
                        count = len(failed)
                        if row["reason"] and row["reason"].split(":")[0] == reason and row["reason_count"] and row["state"] == "생성" and marker.is_file():
                            count += row["reason_count"]
                        order += 1
                        text = f"{reason}: " + " / ".join(a["change"] for a in failed)
                        self.store.do("UPDATE buildings SET state='생성', attempts=?, reason=?, reason_count=?, order_no=?, updated=? WHERE key=?",
                                      len(entry.get("attempts", [])), text, count, order if count >= limit("failuresBeforeDefer") else None, now(), key)
            marker.parent.mkdir(parents=True, exist_ok=True)
            marker.write_text(unit["h"] + str(jsonio.file_hash(path)))

    # -- stage 4 ----------------------------------------------------------------------------------------------------------------------
    def stage4(self):
        self.log("4단계 명소")
        self.run_module("landmarks")
        self.run_module("spots")
        if "agents" not in self.blocked_modules():
            self.process_queue()
        self.run_agents()
        self.check_viaducts()
        listing = F / "landmarks" / "list.json"
        if listing.is_file() and "landmarks" in self.origin:
            mine = [i for i in jsonio.read(listing) if i.get("zone") == self.zone]
            names = {i["name"] for i in mine}
            ledger = [p["name"] for p in zones.landmarks_of(self.zone)]
            lost = [n for n in ledger if n not in names]
            self.record(4, "M1", "통과" if not lost else "실패", f"명단 {len(mine)}곳, 근거표 {len(ledger)}곳" + (", 빠진: " + ", ".join(lost[:5]) if lost else ""), [listing])
            self.update_classes(mine)
            self.check_faces(mine, listing)
            self.check_judgements(mine, listing)

    def check_viaducts(self):
        """The viaducts and bridges of the zone (tools/geography/viaducts.py): every one the sources hold stands on the map, or the ledger names what does not."""
        if not self.run_module("viaducts"):
            return
        path = F / "run" / "viaducts" / f"{self.zone}.json"
        if not path.is_file():
            return self.record(4, "D1", "실패", "장부 없음", [HERE / "modules.json"])
        data = jsonio.read(path)
        lost, broken = data["missing"], getattr(self, "failed_units", {}).get("viaducts")
        value = f"고가 {data['viaducts']['ways']}구간 {data['viaducts']['lengthM']}m, 다리 {data['bridges']['ways']}곳, 빠진 {len(lost)}" + (": " + ", ".join(f"{r['name'] or r['id']} {r['lengthM']}m" for r in lost[:5]) if lost else "")
        self.record(4, "D1", "실패" if lost or broken else "통과", value + (f" · {broken[0][1]}" if broken and not lost else ""), [path])

    def update_classes(self, mine):
        with self.store.lock:
            for item in mine:
                for key in item["keys"]:
                    self.store.do("UPDATE buildings SET class=? WHERE key=?", item.get("class", "명소") if item.get("class") in ("명소", "주요") else "명소", key)

    def check_faces(self, mine, listing):
        searches = jsonio.read_lines(F / "landmarks" / "searches.jsonl")
        references = jsonio.read(F / "landmarks" / "references.json") if (F / "landmarks" / "references.json").is_file() else []
        seen = {(r["landmark"], f) for r in references for f in r.get("faces", [])} | {(s["landmark"], s["face"]) for s in searches}
        lost = sum(1 for item in mine for face in item["needs"] if (item["id"], face) not in seen)
        files = [listing] + [p for p in (F / "landmarks" / "searches.jsonl", F / "landmarks" / "references.json") if p.is_file()]
        self.record(4, "M2", "통과" if lost == 0 else "실패", f"명소 {len(mine)}곳 × 면, 상태가 없는 면 {lost}개", files)

    def judgements(self):
        return [r for r in jsonio.read_lines(F / "agents" / "judgements.jsonl") if r.get("zone") == self.zone]

    def shape_hash(self, key):
        for tile in self.tiles:
            data = jsonio.read(F / "shape" / f"{tile}.json.gz")["buildings"] if (F / "shape" / f"{tile}.json.gz").is_file() else {}
            if key in data:
                return jsonio.hash12(jsonio.dumps(data[key]))
        return None

    def valid_judgements(self):
        """(valid?, why, rows). The planted wrong comparisons must be at least `trapsPerZone` and the judge must have failed every one (chapter 20, item 7)."""
        rows = self.judgements()
        traps = [r for r in rows if r.get("trap")]
        if len(traps) < limit("trapsPerZone"):
            return False, f"일부러 틀린 그림이 {len(traps)}건(최소 {limit('trapsPerZone')}건)", rows
        passed = [r for r in traps if r["verdict"] == "pass"]
        if len(passed) > limit("trapsPassed"):
            return False, f"일부러 틀린 그림 {len(passed)}건을 합격시킴: 이 실행의 판정은 무효", rows
        if any(r.get("maker") == r.get("judge") for r in rows):
            return False, "만든 호출과 판정한 호출이 같음", rows
        return True, None, rows

    def check_judgements(self, mine, listing):
        valid, why, rows = self.valid_judgements()
        wanted = [i for i in mine if i["keys"] and i.get("kind", "building") == "building"]
        files = [p for p in (F / "agents" / "judgements.jsonl", listing) if p.is_file()]
        if not valid:
            self.record(4, "M3", "실패", why, files)
            self.record(4, "M4", "실패", f"자동 생성으로 남은 명소 {len(wanted)}곳(판정 무효)", files)
        else:
            passed = {r["landmark"]: r for r in rows if r.get("landmark") and r["verdict"] == "pass"}
            lacking = [i["name"] for i in wanted if i["id"] not in passed]
            self.record(4, "M3", "통과" if not lacking else "실패", f"판정 {len(passed)}곳 · 틀린 그림 {len([r for r in rows if r.get('trap')])}건 모두 거절" + (f" · 판정 없음 {len(lacking)}곳" if lacking else ""), files)
            self.record(4, "M4", "통과" if not lacking else "실패", f"자동 생성으로 남은 명소 {len(lacking)}곳" + (": " + ", ".join(lacking[:5]) if lacking else ""), files)
        state = F / "agents" / "state.json"
        if state.is_file():
            data = jsonio.read(state)
            left = data.get("remaining", 0)
            self.record(4, "M5", "통과" if left == 0 else "실패", "남은 명소 0" if left == 0 else f"남은 명소 {left}곳 · 구역은 미완료", [state])

    def run_agents(self):
        """Agent calls are limited; a usage limit or the call budget stops the module with landmarks left, and this same run goes on when the window opens."""
        for _ in range(50):
            if not self.run_module("agents"):
                return
            state = F / "agents" / "state.json"
            data = jsonio.read(state) if state.is_file() else {}
            if not data.get("remaining"):
                return
            resume = data.get("resumeAt")
            if self.opts.get("wait", True) and resume:
                seconds = max(0, (datetime.fromisoformat(resume) - datetime.now().astimezone()).total_seconds())
                if seconds > CONFIG["maxWaitSeconds"]:
                    return
                self.log(f"  남은 명소 {data['remaining']}곳, {data.get('reason')} · {round(seconds)}초 뒤 같은 실행이 이어 간다")
                time.sleep(seconds)
                self.store.do("DELETE FROM units WHERE zone=? AND module='agents'", self.zone)
            else:
                return

    # -- stage 5, 6 -------------------------------------------------------------------------------------------------------------------
    def stage5(self):
        self.log("5단계 장소 그림")
        self.run_module("stills")
        spots, stills = F / "run" / "spots" / f"{self.zone}.json", F / "run" / "stills" / f"{self.zone}.json"
        if spots.is_file() and stills.is_file() and "stills" in self.origin:
            a, b = jsonio.read(spots)["spots"], jsonio.read(stills)["stills"]
            ok = len(a) == len(b) and all(s.get("hero") and s.get("file") for s in b)
            self.record(5, "K1", "통과" if ok else "실패", f"촬영 지점 {len(a)}곳, 그림 {len(b)}장", [spots, stills])
            common = sum(1 for s in b if s.get("commonEntrance"))
            self.record(5, "K2", "통과" if common == 0 else "실패", f"공통 현관으로 찍힌 명소 {common}곳", [stills])
        # The independent check runs when making is over, with a seed it picks itself (chapter 20, item 4).
        self.run_module("audit")
        audit = F / "audit" / f"{self.zone}.json"
        if audit.is_file() and "audit" in self.origin:
            data = jsonio.read(audit)
            made = [p for p in (*(F / "verify" / f"{t}.json.gz" for t in self.tiles), *(F / "shape" / f"{t}.json.gz" for t in self.tiles), stills) if p.is_file()]
            unit = self.store.one("SELECT input_hash h, state s FROM units WHERE zone=? AND module='audit' AND tile='*'", self.zone)
            late = bool(unit) and unit["s"] == "끝" and unit["h"] == self.input_hash("audit", None, self.origin["audit"])
            bad = [i for i in data["items"] if not i.get("ok")]
            total = sum(len(self.keys_of(t)) for t in self.tiles)
            want = min(limit("auditSample"), total)
            problems = [text for text, flag in (("씨앗이 없음", not data.get("seed")), ("제작이 끝나기 전에 불렀음", not late), (f"표본 {len(data['items'])}채가 {want}채보다 적음", len(set(data.get("sample", []))) < want)) if flag]
            ok = not bad and not problems
            self.record(3, "A1", "통과" if ok else "실패", f"표본 {len(data.get('sample', []))}채, 씨앗 {data.get('seed')}, 어긋난 값 {len(bad)}건" + (" · " + ", ".join(problems) if problems else ""), [audit])

    def stage6(self):
        self.log("6단계 성능")
        if CONFIG.get("measure"):
            self.log("  측정 명령이 연결되지 않았다. 이 단계는 안 함으로 남는다")
            return
        lock = Path(CONFIG["gpuLock"]).expanduser()
        self.record(6, "G1", "대기", "프레임 측정을 하지 않는 실행이라 공용 GPU 잠금을 잡지 않았다" + (f"(잠금 파일 있음)" if lock.exists() else ""), [HERE / "config.json"], origin_note=False)

    # -- stage 7 ----------------------------------------------------------------------------------------------------------------------
    def stage7(self):
        self.log("7단계 기준판 비교 → 발행 → 기록")
        for round_ in range(1, limit("baselineRounds") + 2):
            self.run_module("sheets")
            if not self.run_module("baseline"):
                return
            path = F / "baseline" / f"{self.zone}.json"
            checks = jsonio.read(path)["checks"] if path.is_file() else {}
            low = [(b, item["cause"]) for b, c in checks.items() if not c["ok"] for item in (c["items"] or [{"cause": None}])]
            if not low or round_ > limit("baselineRounds"):
                break
            causes = sorted({c for _, c in low if c})
            self.log(f"  기준판보다 낮음: {', '.join(sorted({b for b, _ in low}))} · 원인 {', '.join(causes) or '없음'} · 다시 만든다({round_}/{limit('baselineRounds')})")
            modules = sorted({m for c in causes for m in ROUND_CAUSE.get(c, [])})
            if not modules:
                break
            for name in modules:
                self.store.do("DELETE FROM units WHERE zone=? AND module=?", self.zone, name)
            for name in ("layers", "facts", "shape"):
                self.run_module(name)
            self.update_buildings()
            self.run_module("verify")
            self.update_after_verify()
            self.run_module("landmarks")
            self.run_module("spots")
            self.run_agents()
            self.run_module("stills")
            self.run_module("audit")
            self.rounds = round_
        self.run_module("publish")
        self.run_module("use")
        self.finish_stage7()

    def finish_stage7(self):
        path = F / "baseline" / f"{self.zone}.json"
        if path.is_file() and "baseline" in self.origin:
            checks = jsonio.read(path)["checks"]
            for name in ("B1", "B2", "B3", "B4", "B5", "B6"):
                item = checks.get(name, {"ok": False, "items": []})
                ok, text = bool(item["ok"]), None
                files = [path]
                if name == "B5":
                    ok, text, files = self.check_b5(ok, files)
                if name == "B3":
                    ok = ok and self.b3_own()
                self.record(7, name, "통과" if ok else "실패", text or (("; ".join(f"{i.get('layer', '')} {i.get('cause')}" for i in item["items"][:3])) or "기준판 이상"), files)
        published = F / "run" / "published" / f"{self.zone}.json"
        if published.is_file() and "publish" in self.origin:
            data = jsonio.read(published)
            total = sum(len(self.keys_of(t)) for t in self.tiles)
            ok = len(data["settings"]) == total and set(data["tiles"]) == set(self.tiles)
            self.record(7, "N1", "통과" if ok else "실패", f"조각 {len(data['tiles'])}개, 설정 {len(data['settings'])}/{total}채", [published])
            built = [t for t in self.tiles if (tilemod.work_dir(self.zone) / "public" / "tiles" / t).is_dir()]
            if built:
                self.record(7, "N2", "대기", f"캐시에 있는 조각 {len(built)}개는 저장소의 조각 폴더에 아직 없다. 배포는 이 실행이 하지 않는다", [tilemod.work_dir(self.zone) / "public" / "tiles" / "index.json"], origin_note=False)
            else:
                self.record(7, "N2", "통과", "새 조각 층이 없어 배포가 필요 없다(설정만 반영)", [published], origin_note=False)
            uses = [F / "run" / "use" / f"{t}.json" for t in self.tiles]
            if all(u.is_file() for u in uses) and "use" in self.origin:
                rows = [r for u in uses for r in jsonio.read(u)]
                fallback = [r for r in rows if r.get("fallback")]
                self.record(7, "N3", "통과" if len(rows) == total and not fallback else "실패", f"사용 기록 {len(rows)}/{total}채, 폴백 {len(fallback)}채", [self.manifest("N3", uses)])

    def check_b5(self, module_ok, files):
        """Named buildings pass only with a photo judgement that is valid and whose settings hash equals the published one (chapter 20, item 3)."""
        listing = F / "landmarks" / "list.json"
        if not listing.is_file():
            return False, "명단이 없음", files
        valid, why, rows = self.valid_judgements()
        published = F / "run" / "published" / f"{self.zone}.json"
        pub = jsonio.read(published)["settings"] if published.is_file() else {}
        lacking = []
        mine = [i for i in jsonio.read(listing) if i.get("zone") == self.zone and i["keys"] and i.get("kind", "building") == "building"]
        for item in mine:
            judged = [r for r in rows if r.get("landmark") == item["id"] and r["verdict"] == "pass"]
            if not valid or not judged or judged[-1].get("settings") != pub.get(item["keys"][0]):
                lacking.append(item["name"])
        files = [p for p in (path for path in (*files, F / "agents" / "judgements.jsonl", listing, published)) if p.is_file()]
        ok = module_ok and valid and not lacking
        return ok, (why or (f"판정이 없거나 발행본과 다른 명소 {len(lacking)}곳: " + ", ".join(lacking[:4]))) if not ok else f"명소 {len(mine)}곳 모두 판정과 발행본이 같음", files

    def b3_own(self):
        stills = F / "run" / "stills" / f"{self.zone}.json"
        return stills.is_file() and all(s.get("file") for s in jsonio.read(stills)["stills"])

    # -- deferred buildings -----------------------------------------------------------------------------------------------------------
    def deferred(self):
        return self.store.all("SELECT key, tile FROM buildings WHERE zone=? AND reason_count>=?", self.zone, limit("failuresBeforeDefer"))

    def retry_deferred(self, when):
        """Puts the deferred buildings at the front once (chapter 20, item 17): their counters are cleared and the tiles' verification is done again."""
        rows = self.deferred()
        if not rows:
            return 0
        self.log(f"  뒤로 보낸 건물 {len(rows)}채를 {when}에 다시 한다")
        with self.store.lock:
            for row in rows:
                self.store.do("UPDATE buildings SET reason_count=0, order_no=NULL WHERE key=?", row["key"])
            for tile in {r["tile"] for r in rows}:
                self.store.do("DELETE FROM units WHERE zone=? AND module='verify' AND tile=?", self.zone, tile)
                marker = F / "run" / "ingested" / f"{self.zone}-{tile}.hash"
                marker.unlink(missing_ok=True)
        return len(rows)

    # -- what the audit reads (EDITOR-PLAN.md 21.6) -------------------------------------------------------------------------------------
    def audit_dir(self):
        if self.mode == "fixture":
            return None
        for candidate in (os.environ.get("LQ_FACTORY_AUDIT_DIR"), str(REPO / "game-map/tools/factory/audit")):
            if candidate and (Path(candidate) / "audit.py").is_file():
                return Path(candidate)
        return None

    def run_file(self):
        return F / "run" / f"{self.run_id}.json"

    def stamp(self, name):
        """Writes the time reading finished (`readFinishedAt`) or making began (`makeStartedAt`) once into run/<number>.json."""
        path = self.run_file()
        data = jsonio.read(path) if path.is_file() else {}
        if not data.get(name):
            data[name] = datetime.now().astimezone().isoformat(timespec="seconds")
            jsonio.write(path, data)

    def write_run_file(self, complete):
        """run/<number>.json for the audit: the command, no human step, the thresholds, the two stamps, whether it is complete, and the planted wrong comparisons the judge refused."""
        path = self.run_file()
        data = jsonio.read(path) if path.is_file() else {}
        limits = {name: item["value"] for name, item in THRESHOLDS.items()}
        folder = self.audit_dir()
        if folder and (folder / "thresholds.json").is_file():
            limits |= {name: item["value"] for name, item in json.loads((folder / "thresholds.json").read_text()).items()}
        traps = [r for r in self.judgements() if r.get("trap")]
        contract = {"name": "building-settings", "version": 1, "file": "src/shared/buildings/contract.mjs"}
        commits = {}
        for name in MODULES["modules"]:
            block = self.adapter(name) if self.origin.get(name) == "real" or name in self.where and self.where[name] == "real" else None
            if block:
                done = subprocess.run(["git", "-C", str(block["folder"]), "rev-parse", "--short=8", "HEAD"], capture_output=True, text=True)
                dirty = subprocess.run(["git", "-C", str(block["folder"]), "status", "--porcelain", "--", "."], capture_output=True, text=True).stdout.strip()
                commits[name] = (done.stdout.strip() or "?") + (" +미커밋 변경" if dirty else "") + " " + str(block["folder"])
        data |= {"moduleCommits": commits}
        data |= {"v": 1, "id": self.run_id, "zone": self.zone, "command": "npm run factory -- " + " ".join(self.argv), "humanSteps": [], "deployBlocked": False, "complete": complete,
                 "configFormat": contract, "editorFormat": contract, "limits": limits, "thresholdsSha": THRESHOLDS_HASH,
                 "controls": [{"fault": r["trap"], "verdict": r["verdict"], "comparison": r["comparison"]} for r in traps]}
        jsonio.write(path, data)
        return path

    def write_captures(self):
        """run/captures.jsonl: one line per screen the zone's modules took: the building, the direction, the wall range; the zone's own screens carry a view name instead of a building."""
        path = F / "run" / "captures.jsonl"
        keep = [line for line in jsonio.read_lines(path) if line.get("zone") != self.zone]
        new = []
        stills = F / "run" / "stills" / f"{self.zone}.json"
        for item in (jsonio.read(stills).get("stills", []) if stills.is_file() else []):
            new.append({"zone": self.zone, "key": item.get("key") or item.get("hero"), "view": item.get("view", "front"), "file": item.get("file"), "bearing": item.get("bearing"), "wall": item.get("wall"), "at": item.get("at")})
        sheet = F / "run" / "sheets" / f"{self.zone}.json"
        for item in (jsonio.read(sheet).get("images", []) if sheet.is_file() else []):
            new.append({"zone": self.zone, "view": item["view"], "file": item["file"], "at": item.get("at")})
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("".join(json.dumps(line, ensure_ascii=False, sort_keys=True) + "\n" for line in keep + new))
        return path

    def store_record(self):
        """The zone's results go to the server with the store commands (store.mjs landmarks, zone-results, publish, use), in that order. It runs only when DATABASE_URL and FACTORY_ACTOR
        are set (a disposable database for tests, the production connection by `vercel env run` for the real thing); without them there is no row for N5 and the check stays `안 함`."""
        folder = Path(os.environ.get("LQ_FACTORY_STORE_DIR") or REPO / "game-map/tools/factory/store")
        if not (os.environ.get("DATABASE_URL") and os.environ.get("FACTORY_ACTOR") and (folder / "store.mjs").is_file()):
            return
        log = F / "run" / "evidence" / self.run_id / "store.log"
        log.parent.mkdir(parents=True, exist_ok=True)
        failed, lines = [], []
        for command in ("landmarks", "zone-results", "publish", "use"):
            done = subprocess.run(["node", "--no-warnings", str(folder / "store.mjs"), command, "--zone", self.zone], cwd=REPO, capture_output=True, text=True, env={**os.environ, "FACTORY_RUN": self.run_id})
            lines.append(f"$ store.mjs {command} --zone {self.zone}\nexit {done.returncode}\n{(done.stdout + done.stderr).strip()[-1500:]}\n")
            if done.returncode:
                failed.append(command)
        log.write_text("\n".join(lines))
        self.record(7, "N5", "실패" if failed else "통과", ("실패한 명령: " + ", ".join(failed)) if failed else "명소 · 구역 결과 · 발행 · 사용 기록을 서버에 적음", [log], origin_note=False)

    def wrap_up(self):
        """When making is over the run is closed, its record and captures are written, and the audit is called with its own seed (EDITOR-PLAN.md 21.6)."""
        folder = self.audit_dir()
        if self.blocked:
            folder = None  # nothing was made, so there is nothing to audit
        complete = self.status(self.table()) == "합격"
        self.store.close_run(self.run_id, "audit")
        record = self.write_run_file(complete)
        self.write_captures()
        if not folder:
            return
        command = [os.environ.get("LQ_FACTORY_AUDIT_PY") or python(), str(folder / "audit.py"), "zone", "--zone", self.zone, "--run", self.run_id, "--cache", str(CACHE / "seoul"), "--repo", str(REPO)]
        self.log("  제작이 끝났다. 검수를 부른다: audit.py zone --zone %s --run %s" % (self.zone, self.run_id))
        done = subprocess.run(command, capture_output=True, text=True, env={**os.environ, "PYTHONWARNINGS": "ignore"})
        report = F / "audit" / f"{self.zone}.json"
        note = F / "run" / "evidence" / self.run_id / "audit.log"
        note.parent.mkdir(parents=True, exist_ok=True)
        note.write_text((done.stdout + "\n" + done.stderr).strip() + "\n")
        if done.returncode == 0 and report.is_file():
            data = jsonio.read(report)
            bad = [i for i in data.get("items", []) if not i.get("ok")]
            self.record(3, "A1", "통과" if data.get("passed") and not bad else "실패", f"표본 {len(data.get('sample') or [])}채, 씨앗 {data.get('seed')}, 어긋난 값 {len(bad)}건" + ("" if data.get("passed") else " · 요구 목록에 어긋남"), [report, record, note], origin_note=False)
        else:
            self.record(3, "A1", "실패", "검수가 끝나지 않았다: " + " | ".join(((done.stderr or done.stdout).strip().splitlines() or [""])[-2:]), [note, record], origin_note=False)

    # -- the whole run ---------------------------------------------------------------------------------------------------------------
    def pipeline(self):
        for stage in (self.stage1, self.stage2, self.stage3, self.stage4, self.stage5, self.stage6, self.stage7):
            stage()

    def run(self):
        make = lambda: f"{datetime.now():%Y%m%d-%H%M%S}-{self.zone}"
        lock = RUN / f"lock-{self.zone}.pid"
        lock.parent.mkdir(parents=True, exist_ok=True)
        if lock.is_file():
            try:
                os.kill(int(lock.read_text()), 0)
                raise SystemExit(f"구역 {self.zone}은 다른 실행(프로세스 {lock.read_text()})이 돌고 있다")
            except (ProcessLookupError, ValueError):
                pass
        lock.write_text(str(os.getpid()))
        try:
            options = {k: v for k, v in self.opts.items() if k != "tiles"}
            self.run_id, self.resumed = self.store.open_run(self.zone, options | {"thresholds": THRESHOLDS_HASH, "stages": "1-7"}, code_hash(), make)
            self.log(f"구역 {self.zone} · 실행 {self.run_id}" + (" (이어 함)" if self.resumed else "") + f" · 조각 {len(self.tiles)}개")
            self.start()
            self.rounds = 0
            try:
                self.retry_deferred("시작")
                self.pipeline()
                if self.deferred() and self.retry_deferred("끝"):
                    self.pipeline()
            except Stop as stop:
                self.log(f"시작하지 않음: {stop}")
                self.store.close_run(self.run_id, "2")
                return 2
            self.wrap_up()
            self.store_record()
            status = self.finish()
            code = 0 if status == "합격" else 1
            self.store.close_run(self.run_id, str(code))
            return code
        finally:
            lock.unlink(missing_ok=True)

    def table(self):
        return self.store.table(self.zone, self.run_id)

    def finish(self):
        table = self.table()
        result = F / "run" / "result" / f"{self.zone}.json"
        status = self.status(table)
        jsonio.write(result, {"v": 1, "zone": self.zone, "run": self.run_id, "status": status, "checks": [{k: c[k] for k in ("id", "stage", "name", "result", "value", "problem")} for c in table if c["id"] != "N4"],
                              "thresholds": THRESHOLDS_HASH, "buildings": {r["state"]: r["c"] for r in self.store.all("SELECT state, COUNT(*) c FROM buildings WHERE zone=? GROUP BY state", self.zone)}})
        run_record = jsonio.read(self.run_file()) if self.run_file().is_file() else {}
        used = "; ".join(f"{k} {v.split(' ')[0]}" for k, v in run_record.get("moduleCommits", {}).items())
        self.record(7, "N4", "통과", f"결과표 {len(table) - 1}칸, 구역 {status}" + (f" · 쓴 모듈 커밋: {used}" if used else ""), [result], origin_note=False)
        table = self.table()
        status = self.status(table)
        self.log(render(table, self.zone, self.run_id, status))
        return status

    @staticmethod
    def status(table):
        results = [c["result"] for c in table if c["id"] != "N4"]
        if "실패" in results:
            return "불합격"
        if "안 함" in results or "대기" in results:
            return "미완료"
        return "합격"


def render(table, zone, run_id, status):
    lines = [f"구역 {zone} · 실행 {run_id} · {status}", ""]
    stages = CHECKS["stages"]
    for stage in range(1, 8):
        rows = [c for c in table if c["stage"] == stage]
        count = {}
        for c in rows:
            count[c["result"]] = count.get(c["result"], 0) + 1
        lines.append(f"{stage}단계 {stages[str(stage)]}: " + " · ".join(f"{k} {v}" for k, v in count.items()))
        for c in rows:
            if c["result"] != "통과":
                lines.append(f"   {c['id']:<3} {c['result']:<4} {c['name']}" + (f" — {c['value']}" if c["value"] else "") + (f" [{c['problem']}]" if c["problem"] else ""))
    return "\n".join(lines)


THRESHOLDS_HASH = hashlib.sha256((HERE / "thresholds.json").read_bytes()).hexdigest()[:12]
