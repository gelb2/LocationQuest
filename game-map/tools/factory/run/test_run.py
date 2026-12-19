"""Tests of the run with the test files of chapter 1: python3 -m unittest game-map/tools/factory/run/test_run.py
Each case builds a small zone of two tiles in a temporary cache and calls the command as a person would."""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE / "fixture"))

TILES = ["30_30", "31_30"]
NOT_BUILT = {"C2", "C3", "Z3"}  # the cases run with --no-build --no-check-map: no tile was built or checked


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n").encode()


def number(key):
    return int(hashlib.sha256(key.encode()).hexdigest()[:8], 16)


EDGE_STEP = 0.0


def lonlat_in(tile):
    import grid
    for i in range(-300, 300):
        for j in range(-300, 300):
            lon, lat = 127.449 + i * 0.0001, 37.295 + j * 0.0001
            if grid.tile_of(lon, lat) == tile:
                return [lon, lat]
    raise SystemExit("no point")


def make_cache(root, faulty_key=None, step=0.0):
    global EDGE_STEP
    EDGE_STEP = step
    cache = Path(root)
    (cache / "seoul" / "places").mkdir(parents=True)
    (cache / "seoul" / "places" / "testzone-manifest.json").write_text(json.dumps({"zone": {"name": "testzone", "tiles_east": [30, 31], "tiles_south": [30, 30]}}))
    (cache / "seoul" / "places" / "testzone-landmarks.json").write_text(json.dumps({"zone": "testzone", "tiles": [], "landmarks": [
        {"name": "시험 건물", "kind": "building", "osm": "way/1", "lonlat": lonlat_in("30_30")}, {"name": "시험 다리", "kind": "bridge", "lonlat": lonlat_in("30_30")}]}))
    out = cache / "seoul" / "factory" / "run" / "tiles" / "testzone" / "public" / "tiles"
    index = {"schemaVersion": 1, "grid": {"projection": "EPSG:5186", "west": 210240, "north": 551040, "size": 960, "pitch": 12, "axes": {"x": "east", "y": "up", "z": "south"}}, "tiles": {}, "regions": {}}
    for number_, tile in enumerate(TILES):
        buildings = [{"id": f"gis_buildings/{number_}{i:04d}:0", "source": "gis_buildings", "sourceId": f"gis_buildings/{number_}{i:04d}", "ring": [[i, 0], [i + 5, 0], [i + 5, 5], [i, 5], [i, 0]],
                      "holes": [], "point": [i + 2, 2], "heightM": 9.6, "floors": 3, "roof": "flat", "use": "근린생활시설"} for i in range(1, 40)]
        if number_ == 0:
            buildings.append({"id": "osm/way/1:0", "source": "osm", "sourceId": "osm/way/1", "ring": [[100, 0], [105, 0], [105, 5], [100, 5], [100, 0]], "holes": [], "point": [102, 2], "heightM": 5, "roof": "flat"})
            if faulty_key:
                buildings[0]["id"], buildings[0]["sourceId"] = faulty_key + ":0", faulty_key
        road = [[0, 100], [480, 100]] if number_ == 0 else [[-480, 100], [0, 100]]
        layers = {"elevation": {"origin": [-528, -528], "pitch": 12, "cols": 89, "rows": 89, "heights": [10.0 + (EDGE_STEP if number_ else 0)] * (89 * 89)}, "surface": {},
                  "mobility": {"roads": [{"id": "r", "centerlines": [road]}]}, "structures": {"buildings": buildings}, "vegetation": {}, "street": {"lamps": [{"id": "l1"}, {"id": "l2"}, {"id": "l3"}]}, "edge": {}}
        entry = {}
        for name, data in layers.items():
            content = encoded({"schemaVersion": 1, "layer": name, "tile": tile, "data": data})
            digest = hashlib.sha256(content).hexdigest()
            (out / tile).mkdir(parents=True, exist_ok=True)
            (out / tile / f"{name}-{digest[:12]}.json").write_bytes(content)
            entry[name] = [digest, len(content)]
        index["tiles"][tile] = {"center": [126.98, 37.57], "waterY": 9, "level": None, "layers": entry}
    index["revision"] = hashlib.sha256(encoded(index["tiles"])).hexdigest()
    (out / "index.json").write_bytes(encoded(index))
    return cache


class RunCase(unittest.TestCase):
    faulty = None

    def setUp(self):
        self.temp = tempfile.mkdtemp()
        for n in range(100000):
            key = f"gis_buildings/9{n:05d}"
            if number(key) % 61 == 0 and number(key) % 37 != 0:
                break
        self.faulty_key = key
        self.cache = make_cache(self.temp, self.faulty_key)
        self.env = {**os.environ, "LQ_FACTORY_CACHE": str(self.cache), "PYTHONWARNINGS": "ignore"}
        self.env.pop("LQ_FACTORY_PY", None)
        for name in [n for n in self.env if n.startswith("LQ_FIXTURE_") or n == "LQ_FACTORY_CRASH_AFTER"]:
            del self.env[name]

    def tearDown(self):
        shutil.rmtree(self.temp, ignore_errors=True)

    def factory(self, *args, env=None):
        done = subprocess.run([sys.executable, str(HERE / "cli.py"), *args], env={**self.env, **(env or {})}, capture_output=True, text=True)
        return done.returncode, done.stdout + done.stderr

    def run_zone(self, *extra, env=None):
        return self.factory("run", "--zone", "testzone", "--modules", "fixture", "--no-build", "--no-check-map", "--no-wait", *extra, env=env)

    def status(self):
        code, text = self.factory("status", "--zone", "testzone", "--json")
        return json.loads(text)["testzone"]

    def results(self, status):
        return {c["id"]: c for c in status["checks"]}


class FullRun(RunCase):
    def test_every_check_has_a_row_and_a_failing_building_is_deferred(self):
        code, text = self.run_zone()
        status = self.status()
        results = self.results(status)
        self.assertEqual({k for k, c in results.items() if c["result"] == "안 함"}, NOT_BUILT, text)
        self.assertEqual(code, 1)
        self.assertEqual(status["status"], "불합격")
        self.assertEqual(results["V3"]["result"], "실패")
        self.assertEqual(results["G1"]["result"], "대기")
        db = sqlite_rows(self.cache, "SELECT state, reason_count, attempts FROM buildings WHERE key=?", self.faulty_key)
        self.assertEqual(db[0][0], "생성")
        self.assertGreaterEqual(db[0][1], 3)
        self.assertEqual(sqlite_rows(self.cache, "SELECT COUNT(*) FROM attempts WHERE key=?", self.faulty_key)[0][0], 3)
        self.assertIn("뒤로 보낸 건물", text)

    def test_without_faults_only_the_waiting_measurement_keeps_it_from_a_pass(self):
        code, text = self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        status = self.status()
        self.assertEqual(code, 1, text)
        self.assertEqual(status["status"], "미완료")
        self.assertEqual({c["id"] for c in status["checks"] if c["result"] != "통과"} - NOT_BUILT, {"G1", "N2"})
        self.assertEqual(sqlite_rows(self.cache, "SELECT COUNT(*) FROM buildings WHERE state='검증'")[0][0], 79)

    def test_a_stopped_run_goes_on_and_skips_what_ended(self):
        code, text = self.run_zone(env={"LQ_FACTORY_CRASH_AFTER": "4"})
        self.assertEqual(code, 137)
        first = sqlite_rows(self.cache, "SELECT run_id FROM runs")
        done = sqlite_rows(self.cache, "SELECT COUNT(*) FROM units WHERE state='끝'")[0][0]
        self.assertGreaterEqual(done, 4)
        code, text = self.run_zone()
        self.assertEqual(sqlite_rows(self.cache, "SELECT run_id FROM runs"), first)
        self.assertIn("이어 함", text)
        self.assertIn("건너뜀", text)
        self.assertEqual({k for k, c in self.results(self.status()).items() if c["result"] == "안 함"}, NOT_BUILT)

    def test_a_second_run_does_nothing_again(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        code, text = self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        self.assertNotIn("개 함, 0개 건너뜀", text.replace("0개 함, 0개 건너뜀", ""))
        self.assertEqual(self.status()["status"], "미완료")


class Edges(RunCase):
    def test_tiles_that_meet_at_the_same_height_and_roads_pass(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        result = self.results(self.status())["E1"]
        self.assertEqual(result["result"], "통과", result["value"])
        self.assertIn("맞닿는 변 1개", result["value"])

    def test_a_step_in_the_ground_at_the_edge_fails(self):
        shutil.rmtree(self.temp)
        self.temp = tempfile.mkdtemp()
        self.cache = make_cache(self.temp, self.faulty_key, step=3.0)
        self.env["LQ_FACTORY_CACHE"] = str(self.cache)
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        result = self.results(self.status())["E1"]
        self.assertEqual(result["result"], "실패")
        self.assertIn("높이 차 최대 3.0m", result["value"])


class WithoutModules(RunCase):
    def test_modules_that_are_not_connected_leave_their_checks_unrun(self):
        code, text = self.factory("run", "--zone", "testzone", "--modules", "real", "--no-build", "--no-check-map", "--no-wait")
        results = self.results(self.status())
        self.assertIn("연결되지 않았고", text)
        for check in ("F1", "H1", "V1", "A1", "M3", "B1", "N1"):
            self.assertEqual(results[check]["result"], "안 함", check)
        self.assertEqual(results["G1"]["result"], "대기")
        self.assertEqual(code, 1)


class Honesty(RunCase):
    def test_a_changed_evidence_file_turns_the_result_into_a_failure(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        verify = self.cache / "seoul" / "factory" / "run" / "fixture" / "verify" / "30_30.json.gz"
        verify.write_bytes(verify.read_bytes() + b"x")
        results = self.results(self.status())
        self.assertEqual(results["V1"]["result"], "실패")
        self.assertIn("근거 해시 다름", results["V1"]["problem"])

    def test_a_result_cannot_be_written_without_a_file(self):
        sys.path.insert(0, str(HERE))
        os.environ["LQ_FACTORY_CACHE"] = str(self.cache)
        from store import Store
        with self.assertRaises(ValueError):
            Store(self.cache / "x.sqlite").record("r", "z", 1, "Z1", "통과", "x", [])

    def test_a_judge_that_passes_a_planted_wrong_picture_voids_the_judgements(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0", "LQ_FIXTURE_TRAP_PASS": "1"})
        results = self.results(self.status())
        self.assertEqual(results["M3"]["result"], "실패")
        self.assertIn("무효", results["M3"]["value"])
        self.assertEqual(results["B5"]["result"], "실패")

    def test_the_audit_picks_its_own_seed_after_making_is_over(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        audit = json.loads(__import__("gzip").open(self.cache / "seoul" / "factory" / "run" / "fixture" / "audit" / "testzone.json").read() if False else (self.cache / "seoul" / "factory" / "run" / "fixture" / "audit" / "testzone.json").read_text())
        self.assertRegex(audit["seed"], r"^[0-9a-f]{16}$")
        self.assertEqual(self.results(self.status())["A1"]["result"], "통과")

    def test_the_audit_gets_the_run_record_and_the_captures(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        run_id = sqlite_rows(self.cache, "SELECT run_id FROM runs")[0][0]
        record = json.loads((self.cache / "seoul" / "factory" / "run" / f"{run_id}.json").read_text())
        self.assertEqual(record["humanSteps"], [])
        self.assertFalse(record["deployBlocked"])
        self.assertEqual(record["configFormat"], record["editorFormat"])
        self.assertTrue(record["readFinishedAt"] and record["makeStartedAt"] and record["readFinishedAt"] <= record["makeStartedAt"])
        self.assertGreaterEqual(len({c["fault"] for c in record["controls"]}), 2)
        self.assertEqual(set(record["limits"]), set(json.loads((HERE / "thresholds.json").read_text())))
        self.assertTrue((self.cache / "seoul" / "factory" / "run" / "captures.jsonl").is_file())

    def test_thresholds_are_kept_with_the_run(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        kept = list((self.cache / "seoul" / "factory" / "run" / "thresholds").glob("*.json"))
        self.assertEqual(len(kept), 1)
        self.assertEqual(kept[0].read_bytes(), (HERE / "thresholds.json").read_bytes())

    def test_a_source_read_with_nothing_adopted_is_sent_back_and_then_given_to_the_agent_path(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0", "LQ_FIXTURE_ADOPT0": "1"})
        results = self.results(self.status())
        self.assertEqual(results["R1"]["result"], "통과")
        assigned = self.cache / "seoul" / "factory" / "run" / "fixture" / "agents" / "assigned.jsonl"
        self.assertIn("lamps", assigned.read_text())

    def test_a_reason_other_than_no_data_is_rejected_until_the_source_is_used(self):
        code, text = self.run_zone(env={"LQ_FIXTURE_FAULTS": "0", "LQ_FIXTURE_LEDGER": "reject"})
        self.assertIn("반려 1", text)
        self.assertEqual(self.results(self.status())["R1"]["result"], "통과")
        self.assertFalse((self.cache / "seoul" / "factory" / "run" / "fixture" / "agents" / "assigned.jsonl").exists())

    def test_three_rejections_give_the_source_to_the_agent_path(self):
        code, text = self.run_zone(env={"LQ_FIXTURE_FAULTS": "0", "LQ_FIXTURE_LEDGER": "reject3"})
        self.assertIn("에이전트 실행 경로에 다시 배정함", text)
        self.assertEqual(self.results(self.status())["R1"]["result"], "통과")

    def test_nothing_is_made_while_the_ledger_has_a_blank(self):
        code, text = self.factory("run", "--zone", "testzone", "--modules", "real", "--no-build", "--no-check-map", "--no-wait")
        self.assertNotIn("shape (", text)
        results = self.results(self.status())
        self.assertEqual(results["H1"]["result"], "안 함")

    def test_empty_items_go_to_the_photograph_steps_and_computed_values_wait(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0", "LQ_FIXTURE_EMPTY": "stay"})
        result = self.results(self.status())["F4"]
        self.assertEqual(result["result"], "대기")
        self.assertIn("찾는 중", result["value"])

    def test_a_source_that_was_not_read_fails(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0", "LQ_FACTORY_CRASH_AFTER": "1000"})
        reads = self.cache / "seoul" / "factory" / "run" / "fixture" / "facts" / "reads.jsonl"
        reads.write_text("")
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0"})
        result = self.results(self.status())["F2"]
        self.assertEqual(result["result"], "실패")
        self.assertIn("읽은 행 0", result["value"])


class Waiting(RunCase):
    def test_remaining_landmarks_make_the_zone_unfinished_when_it_does_not_wait(self):
        self.run_zone(env={"LQ_FIXTURE_FAULTS": "0", "LQ_FIXTURE_LIMIT": "1"})
        results = self.results(self.status())
        self.assertEqual(results["M5"]["result"], "실패")
        self.assertIn("미완료", results["M5"]["value"])

    def test_the_same_run_goes_on_when_the_window_opens(self):
        code, text = self.factory("run", "--zone", "testzone", "--modules", "fixture", "--no-build", "--no-check-map", env={"LQ_FIXTURE_FAULTS": "0", "LQ_FIXTURE_LIMIT": "1"})
        self.assertIn("같은 실행이 이어 간다", text)
        self.assertEqual(self.results(self.status())["M5"]["result"], "통과")

    def test_a_low_baseline_item_is_made_again_up_to_three_times(self):
        code, text = self.run_zone(env={"LQ_FIXTURE_FAULTS": "0", "LQ_FIXTURE_B1_ROUNDS": "3"})
        self.assertIn("다시 만든다(1/3)", text)
        self.assertEqual(self.results(self.status())["B1"]["result"], "통과")


def sqlite_rows(cache, sql, *args):
    import sqlite3
    db = sqlite3.connect(Path(cache) / "seoul" / "factory" / "run" / "state.sqlite")
    try:
        return db.execute(sql, args).fetchall()
    finally:
        db.close()


if __name__ == "__main__":
    unittest.main()
