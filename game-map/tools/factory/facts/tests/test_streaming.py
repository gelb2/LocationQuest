import gzip
import hashlib
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from facts import build, grid, inputs, paths, tile


class SourceReceipts(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        for stub in (patch.object(paths, "OUT", self.root), patch.object(paths, "CACHE", self.root),
                     patch.object(inputs, "FILES", {"vworld": [self.root / "file"]}),
                     patch.object(inputs, "PATH", self.root / "inputs.json"),
                     patch.object(inputs, "REGISTRY", self.root / "registry.json")):
            stub.start()
            self.addCleanup(stub.stop)
        self.raw = self.root / "file"
        self.raw.write_bytes(b"old")
        self.register()

    def register(self):
        sha = hashlib.sha256(self.raw.read_bytes()).hexdigest()
        inputs.REGISTRY.write_text(json.dumps({"groups": [{"sha256": {"file": sha}}]}))

    def test_same_name_size_timestamp_rejected(self):
        receipt = inputs.build()
        self.assertEqual(inputs.load(), receipt)
        stamp = self.raw.stat().st_mtime_ns
        self.raw.write_bytes(b"new")
        os.utime(self.raw, ns=(stamp, stamp))
        with self.assertRaisesRegex(ValueError, "원본 판본"):
            inputs.load()
        self.register()
        with self.assertRaisesRegex(ValueError, "prepare"):
            inputs.load()
        self.assertEqual(json.loads(inputs.PATH.read_text()), receipt)
        with self.assertRaises(ValueError):
            inputs.build(receipt)
        self.assertNotEqual(inputs.build(), receipt)

    def test_unprepared_lookup_cannot_claim_current_sources(self):
        with self.assertRaisesRegex(ValueError, "prepare"):
            inputs.load()
        self.assertFalse(inputs.PATH.exists())

    def test_resume_requires_matching_tile_and_hashes(self):
        hashes = inputs.build()
        args = (0, 1, False, str(self.root), hashes)
        tile.write_tile(self.root, 0, 1, {}, hashes)
        with patch.object(build, "_resources", object()), patch.object(tile, "build_tile", return_value={}) as rebuild:
            self.assertEqual(build.tile_job(args)[1], None)
            rebuild.assert_not_called()
            for bad in ({"tile": "0_0", "inputs": hashes}, {"tile": "0_1", "inputs": {}}):
                tile.dump_tile(self.root / "0_1.json.gz", {**bad, "buildings": {}})
                self.assertEqual(build.tile_job(args)[1], 0)
            self.assertEqual(rebuild.call_count, 2)


class Duplicates(unittest.TestCase):
    def test_center_then_lowest_tile_then_idempotent(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            found = [(2, 2), (2, 1), (1, 2)]
            for t in found:
                rows = {name: {"id": {"center": grid.center(*at)}} for name, at in
                        (("home", (2, 2)), ("outside", (9, 9)), (str(t), t))}
                tile.write_tile(root, *t, rows, {})
            outcome = build.one_tile_per_building(root, iter(found + [found[0]]))
            self.assertEqual(outcome["dropped"], 4)
            for t in found:
                with gzip.open(root / (grid.tile_id(*t) + ".json.gz")) as stream:
                    data = json.load(stream)
                self.assertEqual("home" in data["buildings"], t == (2, 2))
                self.assertEqual("outside" in data["buildings"], t == (1, 2))
                self.assertIn(str(t), data["buildings"])
                for event in data["replacedLog"]:
                    self.assertEqual(event["keptIn"], {"home": "2_2", "outside": "1_2"}[event["key"]])
            self.assertEqual(build.one_tile_per_building(root, found), {"dropped": 0, "examples": []})
