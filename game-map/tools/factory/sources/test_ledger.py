"""Tests for the reading ledger: blanks, refused reasons, false row counts, work orders, the cut of a table and the building helpers.

Run: python3 -m unittest game-map/tools/factory/sources/test_ledger.py
"""
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import ledger
import registry as R
import zonecut


def result(key, rows, in_zone, adopted=None, error=None):
    return {"key": key, "n": ledger.key_hash(key), "rows": rows, "inZone": in_zone, "adopted": adopted or {}, "nearestM": None if in_zone else 900, "methods": ["fixture"], "data": None, "error": error}


class Ledger(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="ledger-"))
        self.addCleanup(lambda: shutil.rmtree(self.root, ignore_errors=True))
        cache = self.root / "game-map/.terrain-cache"
        (cache / "seoul/x").mkdir(parents=True)
        for n in ("a.csv", "b.csv", "c.csv"):
            (cache / "seoul/x" / n).write_text("x\n1\n")
        reg = {"v": 1, "roots": [{"id": "cache", "path": "game-map/.terrain-cache"}], "absent": [], "groups": [
            {"id": "alpha", "root": "cache", "match": "^seoul/x/", "use": True, "uses": [{"stage": 2, "layer": "건물", "reader": "facts"}, {"stage": 1, "layer": "건물", "reader": "sources"}], "sha256": {}}]}
        (self.root / "registry.json").write_text(json.dumps(reg, ensure_ascii=False))
        self.keys = [f"cache:seoul/x/{n}" for n in ("a.csv", "b.csv", "c.csv")]
        self.inv = {k: {"group": "alpha", "bytes": 4, "kind": "csv", "rows": 1} for k in self.keys}
        self.saved = {k: os.environ.get(k) for k in ("LQ_REPO_ROOT", "FACTORY_REGISTRY", "FACTORY_DIR")}
        os.environ.update(LQ_REPO_ROOT=str(self.root), FACTORY_REGISTRY=str(self.root / "registry.json"), FACTORY_DIR=str(self.root / "F"))
        self.addCleanup(self.restore)
        ledger.load_inventory = lambda: self.inv
        ledger.zonecut_box = lambda cache, zone: [0, 0, 1, 1]
        self.zdir = self.root / "F/sources/zone/z/results"
        self.zdir.mkdir(parents=True)

    def restore(self):
        for k, v in self.saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def put(self, *results):
        for r in results:
            (self.zdir / f"{r['n']}.json").write_text(json.dumps(r, ensure_ascii=False))

    def claim(self, *claims):
        d = self.root / "F/sources/claims"
        d.mkdir(parents=True, exist_ok=True)
        (d / "z.json").write_text(json.dumps(claims, ensure_ascii=False))

    def build(self):
        return ledger.build("z", write=True, track_lines=False)

    def test_parent_of_an_extract_carries_the_extract_values(self):
        a, b, c = self.keys
        import derived
        saved = (derived.load, derived.load_checks)
        self.addCleanup(lambda: (setattr(derived, "load", saved[0]), setattr(derived, "load_checks", saved[1])))
        derived.load = lambda: [{"parent": a, "companions": [], "derived": b, "check": "osm-pbf"}]
        derived.load_checks = lambda: {a: {"passed": True, "headers": {}, "compared": {"nodes": 100, "ways": 100}, "same": {"nodes": 100, "ways": 100}}}
        self.put(result(a, 1000, 40, {"x": 40}), result(b, 10, 7, {"x": 7, "y": 2}), result(c, 5, 0))
        out = self.build()
        e = next(x for x in out["entries"] if x["file"] == "seoul/x/a.csv")
        self.assertEqual((e["verdict"], e["inZone"], e["adoptedTotal"], e["rows"]), ("파생본으로 씀", 7, 9, 1000))
        self.assertEqual(e["derivedTo"]["file"], "seoul/x/b.csv")
        self.assertEqual(out["refused"], [])

    def test_files_made_by_the_repository_tools_are_outside_the_blanks(self):
        a, b, c = self.keys
        self.keys[:] = self.keys
        reg = json.loads((self.root / "registry.json").read_text())
        reg["roots"].append({"id": "team", "path": ".git/team"})
        reg["groups"].append({"id": "caps", "root": "team", "match": "^cap/", "use": True, "uses": [{"stage": 4, "layer": "명소", "reader": "landmarks"}, {"stage": 1, "layer": "명소", "reader": "sources"}], "sha256": {}})
        (self.root / "registry.json").write_text(json.dumps(reg, ensure_ascii=False))
        self.inv["team:cap/shot.png"] = {"group": "caps", "bytes": 4, "kind": "image", "rows": 1}
        self.inv["team:cap/ref.jpg"] = {"group": "caps", "bytes": 4, "kind": "image", "rows": 1}
        out_dir = self.root / "F/sources"
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "outputs.json").write_text(json.dumps({"files": {"cap/shot.png": {"by": "tool", "how": "fixture"}}}))
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 7, {"x": 7}), result("team:cap/ref.jpg", 1, 0))
        out = self.build()
        shot = next(x for x in out["entries"] if x["file"] == "cap/shot.png")
        self.assertEqual((shot["verdict"], shot["kind"]), ("산출물", "산출물"))
        self.assertEqual([x["file"] for x in out["blanks"]], [])
        self.assertEqual(next(x for x in out["entries"] if x["file"] == "cap/ref.jpg")["verdict"], "안 쓴다")

    def test_parent_is_refused_when_the_check_failed(self):
        a, b, c = self.keys
        import derived
        saved = (derived.load, derived.load_checks)
        self.addCleanup(lambda: (setattr(derived, "load", saved[0]), setattr(derived, "load_checks", saved[1])))
        derived.load = lambda: [{"parent": a, "companions": [], "derived": b, "check": "osm-pbf"}]
        derived.load_checks = lambda: {a: {"passed": False}}
        self.put(result(a, 1000, 40, {}), result(b, 10, 7, {"x": 7}), result(c, 5, 0))
        out = self.build()
        self.assertEqual([x["file"] for x in out["refused"]], ["seoul/x/a.csv"])

    def test_blank_is_named(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0))
        out = self.build()
        self.assertEqual([x["file"] for x in out["blanks"]], ["seoul/x/c.csv"])
        self.assertIn("구역을 아직 읽지 않았다", out["blanks"][0]["why"])

    def test_error_and_zero_rows_are_blanks(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 0, 0), result(c, 5, 0, error="OSError: boom"))
        out = self.build()
        self.assertEqual(sorted(x["file"] for x in out["blanks"]), ["seoul/x/b.csv", "seoul/x/c.csv"])

    def test_used_and_not_used(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 7, {"x": 7, "y": 2}))
        out = self.build()
        self.assertEqual({e["file"]: e["verdict"] for e in out["entries"]}, {"seoul/x/a.csv": "쓴다", "seoul/x/b.csv": "안 쓴다", "seoul/x/c.csv": "쓴다"})
        no = next(e for e in out["entries"] if e["verdict"] == "안 쓴다")
        self.assertEqual(no["basis"], "참고할 데이터 없음")
        self.assertEqual(no["recount"]["inZone"], 0)
        self.assertEqual(out["refused"], [])

    def test_stock_reason_is_refused_and_ordered(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 7, {"x": 7}))
        self.claim({"file": "seoul/x/b.csv", "verdict": "안 쓴다", "reason": "관련 없음"})
        out = self.build()
        self.assertEqual([e["file"] for e in out["refused"]], ["seoul/x/b.csv"])
        self.assertIn("참고할 데이터 없음", out["refused"][0]["refused"])
        order = out["orders"][0]
        self.assertEqual((order["source"], order["reader"], order["layer"], order["attempt"]), ("alpha", "facts", "건물", 1))

    def test_claim_of_no_rows_but_rows_exist_is_refused(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 4, {"x": 4}))
        self.claim({"file": "seoul/x/c.csv", "verdict": "안 쓴다", "reason": "참고할 데이터 없음"})
        out = self.build()
        self.assertEqual([e["file"] for e in out["refused"]], ["seoul/x/c.csv"])
        self.assertIn("구역 안 행이 4개", out["refused"][0]["refused"])

    def test_module_line_with_a_false_row_count_is_refused(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 7, {"x": 7}))
        line = {"run": "facts-z-1", "source": "alpha", "file": "seoul/x/a.csv", "reader": "facts", "layer": "건물", "rows": 10, "inZone": 0, "adopted": {}}
        d = self.root / "F/facts"
        d.mkdir(parents=True)
        (d / "reads.jsonl").write_text(json.dumps(line) + "\n")
        out = self.build()
        self.assertEqual([e["file"] for e in out["refused"]], ["seoul/x/a.csv"])
        self.assertIn("다시 세니 3개", out["refused"][0]["refused"])

    def test_compared_only_is_refused(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 7, {"x": 7}))
        line = {"run": "facts-z-1", "source": "alpha", "file": "seoul/x/a.csv", "reader": "facts", "layer": "건물", "rows": 10, "inZone": 3, "adopted": {}}
        d = self.root / "F/facts"
        d.mkdir(parents=True)
        (d / "reads.jsonl").write_text(json.dumps(line) + "\n")
        out = self.build()
        self.assertIn("대조에만 쓴 것은 쓴 것으로 세지 않는다", out["refused"][0]["refused"])

    def test_rows_in_zone_without_adopted_values_is_refused(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {}), result(b, 10, 0), result(c, 7, 7, {"x": 7}))
        out = self.build()
        self.assertIn("채택된 값이 0", out["refused"][0]["refused"])

    def test_same_result_counted_again_is_not_another_attempt(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {}), result(b, 10, 0), result(c, 7, 7, {"x": 7}))
        orders = [self.build()["orders"][0] for _ in range(5)]
        self.assertEqual([(o["reader"], o["attempt"]) for o in orders], [("facts", 1)] * 5)

    def test_third_refusal_moves_the_order_to_another_module(self):
        a, b, c = self.keys
        readers = []
        for n in range(4):  # each round the module's work changed the result, and the file is still refused
            self.put(result(a, 10, 3 + n, {}), result(b, 10, 0), result(c, 7, 7, {"x": 7}))
            readers.append(self.build()["orders"][0]["reader"])
        self.assertEqual(readers, ["facts", "facts", "facts", "agents"])

    def test_reference_material_closes_when_an_agent_call_carried_its_hash(self):
        reg = json.loads((self.root / "registry.json").read_text())
        reg["roots"].append({"id": "team", "path": ".git/team"})
        reg["groups"].append({"id": "floor-reference", "root": "team", "kind": R.REFERENCE_KIND, "match": "^reference/", "use": True,
                              "uses": [{"stage": 3, "layer": "명소", "reader": "agents"}, {"stage": 1, "layer": "명소", "reader": "sources"}], "sha256": {"reference/a.md": "h1", "reference/b.md": "h2"}})
        (self.root / "registry.json").write_text(json.dumps(reg, ensure_ascii=False))
        for n in ("a.md", "b.md"):
            self.inv[f"team:reference/{n}"] = {"group": "floor-reference", "bytes": 4, "kind": "text", "rows": 1}
        (self.root / "F/agents").mkdir(parents=True, exist_ok=True)
        (self.root / "F/agents/calls.jsonl").write_text(json.dumps({"event": "start", "docs": [{"sha256": "h1"}], "files": []}) + "\n")
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 7, {"x": 7}))
        out = self.build()
        by = {x["file"]: x for x in out["entries"] if x["source"] == "floor-reference"}
        self.assertEqual((by["reference/a.md"]["verdict"], by["reference/a.md"]["calls"]), ("쓴다", 1))
        self.assertEqual([x["file"] for x in out["refused"]], ["reference/b.md"])
        self.assertIn("기록이 0", out["refused"][0]["refused"])
        self.assertEqual(out["blocking"], [])  # reference material does not hold stage 3
        self.assertEqual([x["file"] for x in out["referencePending"]], ["reference/b.md"])

    def test_reference_parent_closes_when_a_child_screen_was_carried(self):
        import derived
        saved = (derived.load, derived.load_checks)
        self.addCleanup(lambda: (setattr(derived, "load", saved[0]), setattr(derived, "load_checks", saved[1])))
        derived.load = lambda: [{"check": "children-used", "root": "team", "parents": ["reference/p.js"], "children": r"^reference/view-.*\.webp$"}]
        reg = json.loads((self.root / "registry.json").read_text())
        reg["roots"].append({"id": "team", "path": ".git/team"})
        reg["groups"].append({"id": "floor-reference", "root": "team", "kind": R.REFERENCE_KIND, "match": "^reference/", "use": True,
                              "uses": [{"stage": 3, "layer": "명소", "reader": "agents"}, {"stage": 1, "layer": "명소", "reader": "sources"}], "sha256": {"reference/p.js": "hp", "reference/view-1.webp": "hv"}})
        (self.root / "registry.json").write_text(json.dumps(reg, ensure_ascii=False))
        for n in ("p.js", "view-1.webp"):
            self.inv[f"team:reference/{n}"] = {"group": "floor-reference", "bytes": 4, "kind": "text", "rows": 1}
        (self.root / "F/agents").mkdir(parents=True, exist_ok=True)
        (self.root / "F/agents/calls.jsonl").write_text(json.dumps({"event": "start", "docs": [], "files": [{"sha256": "hv"}]}) + "\n")
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 7, {"x": 7}))
        out = self.build()
        p = next(x for x in out["entries"] if x["file"] == "reference/p.js")
        self.assertEqual((p["verdict"], p["derivedFrom"]["usedChildren"]), ("쓴다", 1))

    def test_reference_kind_is_refused_for_seoul_source_data(self):
        g = {"id": "vworld", "root": "cache", "kind": R.REFERENCE_KIND}
        self.assertIn("only for judging standards", R.reference_problem(g, ["seoul/vworld/x.shp"]))
        ok = {"id": "floor-reference", "root": "team", "kind": R.REFERENCE_KIND}
        self.assertIsNone(R.reference_problem(ok, ["reference/a.md"]))
        self.assertIn("Seoul source", R.reference_problem(ok, ["seoul/vworld/x.shp"]))
        self.assertIn("cannot hold", R.reference_problem({"id": "user", "root": "cache", "kind": R.REFERENCE_KIND}, ["a.png"]))

    def test_old_read_line_of_a_module_is_replaced_by_its_latest(self):
        d = self.root / "F/layers"
        d.mkdir(parents=True, exist_ok=True)
        old = {"run": "r1-z", "source": "alpha", "file": "seoul/x/a.csv", "reader": "layers", "layer": "건물", "rows": 5, "inZone": 99, "adopted": {}}
        new = {**old, "run": "r2-z", "inZone": 0}
        (d / "reads.jsonl").write_text(json.dumps(old) + "\n" + json.dumps(new) + "\n")
        lines = ledger.other_lines(self.root / "F", "z")
        self.assertEqual([x["inZone"] for x in lines], [0])

    def test_exit_code_of_the_command(self):
        import sources
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0))
        import io, contextlib
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = sources.main(["ledger", "--zone", "z"])
        self.assertEqual(code, 1)
        self.assertIn("빈칸 alpha", out.getvalue())
        self.put(result(c, 7, 7, {"x": 7}))
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(sources.main(["ledger", "--zone", "z", "--dry"]), 0)


class AuditFiles(Ledger):
    def lines(self, name):
        p = self.root / "F/sources" / name
        return [json.loads(l) for l in p.read_text().splitlines() if l.strip()] if p.exists() else []

    def test_claims_rejections_and_uses_follow_the_audit_format(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 7, {}))
        self.build()
        claims = self.lines("claims.jsonl")
        self.assertEqual([(x["source"], x["key"], x["rows"], x["reason"], x["zone"]) for x in claims], [("seoul/x/b.csv", "", 0, "참고할 데이터 없음", "z")])
        rej = self.lines("rejections.jsonl")
        self.assertEqual([(x["source"], x["resolvedAt"], x["resolvedBy"]) for x in rej], [("seoul/x/c.csv", None, None)])
        uses = self.lines("uses.jsonl")
        self.assertEqual([(x["source"], x["count"]) for x in uses], [("seoul/x/a.csv", 3)])
        self.assertTrue(uses[0]["at"][0]["path"].startswith("cache:factory/"))

    def test_a_refusal_is_resolved_when_the_file_is_used(self):
        a, b, c = self.keys
        self.put(result(a, 10, 3, {"x": 3}), result(b, 10, 0), result(c, 7, 7, {}))
        self.build()
        self.put(result(c, 7, 7, {"x": 7}))
        self.build()
        rej = self.lines("rejections.jsonl")
        self.assertEqual([(x["source"], x["resolvedBy"]) for x in rej], [("seoul/x/c.csv", "used")])
        self.assertIsNotNone(rej[0]["resolvedAt"])


class Cut(unittest.TestCase):
    def ctx(self):
        return {"box": (0, 0, 1000, 1000), "dongs": {("가나구", "나동")}, "names": {"다타워"}, "zone": "z", "tiles": {}}

    def test_table_counts_rows_inside_the_box(self):
        d = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: shutil.rmtree(d, ignore_errors=True))
        cut = zonecut.Cut("z", "t1", d)
        rows = [["1", "200000", "500000", "a"]] * 2
        # EPSG:5186 grid values; the box is in 5186 metres, so use a box around the first two rows
        ctx = {"box": (199000, 499000, 201000, 501000), "dongs": set(), "names": set(), "zone": "z", "tiles": {}}
        rows = [["1", "200000", "500000", "in"], ["2", "200500", "500500", "in2"], ["3", "300000", "600000", "out"]]
        zonecut.cut_table(cut, ctx, ["번호", "X좌표", "Y좌표", "이름"], rows, 5186, "t")
        cut.close()
        self.assertEqual((cut.rows, cut.in_zone), (3, 2))
        self.assertEqual(cut.adopted["이름"], 2)
        self.assertGreater(cut.nearest, 0)

    def test_table_without_coordinates_uses_the_dong_names(self):
        d = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: shutil.rmtree(d, ignore_errors=True))
        cut = zonecut.Cut("z", "t2", d)
        rows = [["서울 가나구 나동 1-1", "x"], ["서울 가나구 다동 2", "y"], ["다타워 앞", "z"]]
        zonecut.cut_table(cut, self.ctx(), ["주소", "비고"], rows, None, "t")
        cut.close()
        self.assertEqual((cut.rows, cut.in_zone), (3, 2))


    def test_dong_name_without_any_gu_counts_but_another_gu_does_not(self):
        ctx = self.ctx()
        self.assertTrue(zonecut.text_in_zone("나동선 중로1류", ctx))
        self.assertTrue(zonecut.text_in_zone("가나구 나동 3", ctx))
        self.assertFalse(zonecut.text_in_zone("마바구 나동 3", ctx))
        self.assertFalse(zonecut.text_in_zone("다동 3", ctx))


class Building(unittest.TestCase):
    def test_jibun_and_inside(self):
        self.assertEqual(ledger.jibun("1111010100100010000", "서울특별시 종로구 청운동"), "서울특별시 종로구 청운동 1")
        self.assertEqual(ledger.jibun("1168010100100230005", "서울특별시 강남구 역삼동"), "서울특별시 강남구 역삼동 23-5")
        self.assertEqual(ledger.jibun("1168010100200230000", "서울특별시 강남구 역삼동"), "서울특별시 강남구 역삼동 산 23")
        sq = [[0, 0], [10, 0], [10, 10], [0, 10]]
        self.assertTrue(ledger.inside(sq, 5, 5))
        self.assertFalse(ledger.inside(sq, 15, 5))


if __name__ == "__main__":
    unittest.main()
