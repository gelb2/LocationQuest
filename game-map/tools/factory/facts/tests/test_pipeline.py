"""Tests that read the raw files in the terrain cache; skipped where the cache is not there."""
import gzip
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from facts import grid, paths, tile, verify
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
        self.assertEqual(keys, {k for k in self.entries if k.startswith("gis_buildings/")})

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

    def test_no_main_building_values_on_tiny_shapes(self):
        small = [e for e in self.entries.values() if e["x"]["kind"] == "gis_buildings" and e["id"]["areaM2"] < 40 and e["floors"]["from"] == "v" and e["floors"]["use"] >= 5]
        shared = [e for e in small if e["id"]["pnu"] and any(k != "x" for k in e)]
        # a 5+ floor value on a shape under 40 m2 is allowed only when the shape is alone on its parcel
        for e in shared:
            same = [o for o in self.entries.values() if o["id"]["pnu"] == e["id"]["pnu"]]
            self.assertEqual(len(same), 1, e["id"])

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
        root = Path(tempfile.mkdtemp())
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
