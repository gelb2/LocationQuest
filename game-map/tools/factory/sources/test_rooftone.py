"""항공 사진과 대조표를 실제로 바꿔 캐시 무효화를 검사한다. venv-layers로 실행한다."""
import gzip
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
with patch.dict(os.environ, {"LQ_FACTORY_CACHE": str(HERE)}):
    import rooftone as rt


class Inputs(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        for stub in (patch.dict(os.environ, {"LQ_FACTORY_FETCH_AERIAL": "0"}),
                     patch.object(rt.urllib.request, "urlopen", side_effect=AssertionError("외부 요청")),
                     patch.object(rt, "PHOTOS", self.base / "photos"),
                     patch.object(rt, "OUT", self.base / "out")):
            stub.start()
            self.addCleanup(stub.stop)
        rt.OUT.mkdir()
        self.job = (self.base, "0_0")
        self.facts = self.base / "0_0.json.gz"
        self.result = rt.OUT / self.facts.name
        self.data = {"buildings": {"a": {"x": {"ring": [[[-10, -10], [10, -10], [10, 10], [-10, 10], [-10, -10]]]}}}}
        self.write_facts()
        x, y = rt.pixel(rt.WEST + 480, rt.NORTH - 480)
        for xx in range(int(x) // 256 - 2, int(x) // 256 + 3):
            (rt.PHOTOS / str(xx)).mkdir(parents=True)
            for yy in range(int(y) // 256 - 2, int(y) // 256 + 3):
                Image.new("RGB", (256, 256), (151, 118, 106)).save(rt.PHOTOS / str(xx) / f"{yy}.jpeg")
        self.photo = rt.PHOTOS / str(int(x) // 256) / f"{int(y) // 256}.jpeg"

    def write_facts(self):
        self.facts.write_bytes(gzip.compress(json.dumps(self.data).encode(), mtime=0))

    def test_reuse_and_photo_change(self):
        self.assertEqual(rt.tile(self.job), ("0_0", 1))
        before = self.result.read_bytes()
        self.assertEqual(rt.tile(self.job), ("0_0", None))
        Image.new("RGB", (256, 256), (108, 107, 151)).save(self.photo)
        self.assertEqual(rt.tile(self.job), ("0_0", 1))
        self.assertNotEqual(before, self.result.read_bytes())
        self.assertFalse(list(rt.OUT.glob("*.part")))

    def test_same_length_facts_and_damaged_output(self):
        rt.tile(self.job)
        size = self.facts.stat().st_size
        self.data["buildings"]["b"] = self.data["buildings"].pop("a")
        self.write_facts()
        self.assertEqual(self.facts.stat().st_size, size)
        self.assertEqual(rt.tile(self.job), ("0_0", 1))
        record = json.loads(gzip.decompress(self.result.read_bytes()))
        self.assertEqual(list(record["roofs"]), ["b"])
        record["roofs"]["b"] = "#ffffff"
        self.result.write_bytes(gzip.compress(json.dumps(record).encode()))
        self.assertEqual(rt.tile(self.job), ("0_0", 1))
        self.result.write_bytes(b"truncated")
        self.assertEqual(rt.tile(self.job), ("0_0", 1))

    def test_missing_and_invalid_images_stop_before_commit(self):
        rt.tile(self.job)
        before = self.result.read_bytes()
        self.photo.unlink()
        with self.assertRaisesRegex(RuntimeError, "누락"):
            rt.tile(self.job)
        Image.new("RGB", (64, 64)).save(self.photo)
        with self.assertRaisesRegex(ValueError, "크기 불일치"):
            rt.tile(self.job)
        self.assertEqual(before, self.result.read_bytes())
