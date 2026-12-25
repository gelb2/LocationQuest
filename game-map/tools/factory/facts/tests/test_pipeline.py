"""Tests that read the raw files in the terrain cache; skipped where the cache is not there."""
import gzip
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from facts import grid, paths, rules, tile, verify
from facts.store import Facts

HAVE = (paths.OUT / "work" / "vworld-index.npz").exists() and (paths.OUT / "work" / "register.sqlite").exists() and (paths.OUT / "work" / "shards").exists()
TILE = (-10, -1)


@unittest.skipUnless(HAVE, "run `python -m facts prepare` first")
class OneTile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.res = tile.Resources()
        cls.entries = tile.build_tile(*TILE, cls.res)

    def test_every_vworld_row_of_the_tile_once(self):
        owned = [int(r) for r in __import__("numpy").flatnonzero(self.res.ix.keep & (self.res.ix.tiles[:, 0] == TILE[0]) & (self.res.ix.tiles[:, 1] == TILE[1]))]
        keys = {f"gis_buildings/{self.res.ix.keys[r]}" for r in owned}
        standing = {k for k in self.entries if k.startswith("gis_buildings/")}
        removed = self.entries.removed
        self.assertTrue(standing.isdisjoint(removed))
        self.assertEqual(keys, standing | set(removed))
        for key, decision in removed.items():
            if decision.get("reason") == "demolished":
                self.assertTrue(decision.get("signals"), key)
            else:
                self.assertTrue(decision.get("newKey") and decision.get("newSerial"), key)

    @classmethod
    def tearDownClass(cls):
        cls.res.close()

    def test_same_bytes_when_run_again(self):
        again = tile.build_tile(*TILE, self.res)
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            pa = tile.write_tile(Path(a), *TILE, self.entries, {})
            pb = tile.write_tile(Path(b), *TILE, again, {})
            self.assertEqual(hashlib.sha256(pa.read_bytes()).hexdigest(), hashlib.sha256(pb.read_bytes()).hexdigest())

    def test_format(self):
        key, e = next(iter(self.entries.items()))
        for field in ("id", "outline", "floors", "height", "roof", "use", "structure", "approved", "name", "address", "entrance", "lift", "shops", "colours", "empty", "notes"):
            self.assertIn(field, e)
        for field in ("floors", "height"):
            self.assertIsInstance(e[field]["seen"], list)
            self.assertTrue(all(len(row) in (3, 4) for row in e[field]["seen"]))

    def test_source_numbers_come_from_own_vworld_row(self):
        for key, entry in self.entries.items():
            if not key.startswith("gis_buildings/"):
                continue
            row = self.res.ix.find(key.split("/")[-1])
            self.assertIsNotNone(row, key)
            rec = self.res.ix.sf.record(row, ("A16", "A26"))
            own = {}
            for field, raw in (("floors", "A26"), ("height", "A16")):
                # dBASE 숫자 칸의 별표만 있는 값은 결측이다. 다른 비숫자는 그대로 오류를 낸다.
                field_text = rec[raw].strip()
                own[field] = float(field_text) if field_text.strip("*") else 0
                seen = [r[:3] for r in entry[field]["seen"] if r[0] == "v"]
                self.assertEqual(seen, [["v", own[field], f"row{row}"]], key)
            kept = {field: (entry[field]["from"], entry[field]["use"]) == ("v", value) for field, value in own.items() if value > 0}
            if rules.squashed(own["height"], own["floors"]):  # 함께 있을 수 없는 짝은 틀린 쪽을 바꾼다
                self.assertFalse(all(kept.values()), key)
                self.assertFalse(rules.squashed(entry["height"]["use"], entry["floors"]["use"]), key)
            else:
                self.assertTrue(all(kept.values()), (key, kept))

    def test_vworld_numbers_are_the_maps(self):
        # every building key of the map's tile file appears as an entry
        import glob
        files = glob.glob(str(paths.TILES / grid.tile_id(*TILE) / "structures-*.json.gz"))
        if not files:
            self.skipTest("tile not in the map")
        mapped = {b["sourceId"] for b in json.load(gzip.open(files[0], "rt"))["data"]["buildings"] if b["source"] == "gis_buildings"}
        own = {k for k in mapped if k in self.entries}
        self.assertGreater(len(own) / len(mapped), .85)  # the rest belong to the neighbouring tile that paints into this one


class VerifyModel(unittest.TestCase):
    def make_store(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        key = "gis_buildings/11140000070710"
        entry = {"floors": {"use": 4, "from": "v", "differs": False}, "height": {"use": 16.0, "from": "v", "differs": False},
                 "outline": {"use": "v"}, "roof": {"use": "flat", "from": "r"}, "use": {"use": "업무시설", "from": "v"}, "structure": {"use": None, "from": None},
                 "x": {"ring": [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], "holes": [[]]}}
        with gzip.open(root / "-1_-1.json.gz", "wt") as f:
            json.dump({"v": 1, "tile": "-1_-1", "buildings": {key: entry}}, f)
        with gzip.open(root / "ids.tsv.gz", "wt") as f:
            f.write(f"{key}\t-1_-1\n")
        return Facts(root), key

    def test_pass(self):
        store, key = self.make_store()
        r = verify.verify_model(key, {"height_m": 16.02, "floors": 4, "ring": [[0, 0], [10, 0], [10, 10], [0, 10]]}, store)
        self.assertTrue(r["ok"], r)

    def test_each_wrong_value_is_caught(self):
        store, key = self.make_store()
        self.assertFalse(verify.verify_model(key, {"height_m": 17.0}, store)["ok"])
        self.assertFalse(verify.verify_model(key, {"floors": 5}, store)["ok"])
        self.assertFalse(verify.verify_model(key, {"ring": [[0, 0], [10, 0], [10, 7], [0, 7]]}, store)["ok"])
        self.assertFalse(verify.verify_model(key, {"area_m2": 130.0}, store)["ok"])
        self.assertFalse(verify.verify_model(key, {"roof_shape": "gabled"}, store)["ok"])

    def test_unknown_and_missing_fact(self):
        store, key = self.make_store()
        self.assertEqual(verify.verify_model("gis_buildings/nope", {"floors": 1}, store)["error"], "unknown_building")
        r = verify.verify_model(key, {"structure": "x"}, store)
        self.assertFalse(r["ok"])  # nothing was checked


if __name__ == "__main__":
    unittest.main()
