# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""명단·장부·면 판정 시험. 실행: PYTHONPATH=. python -m unittest test_landmarks -v (네트워크를 쓰지 않는다)"""
import json
import tempfile
import unittest
from pathlib import Path

from faces import face_from_bearing, plan_faces
from ledger import Ledger, LedgerError, NEEDS, counts
from stopped import added_lines
from roster import variants, kind_of
from export_list import gis_key, slug

OK = {"cues": ["간판", "옆 건물"], "seen": "x", "ok": True}


def fresh():
    d = Path(tempfile.mkdtemp())
    return Ledger(d / "s.jsonl", d / "r.json")


class LedgerRules(unittest.TestCase):
    def test_next_step_without_previous_is_refused(self):
        led = fresh()
        led.log("a-b", "front", 1, 1, ["q"], "none")
        with self.assertRaises(LedgerError):
            led.add_reference("a-b", 5, ["front"], 1, url="https://x/y")  # 2~4단계 기록이 없다
        for st in (2, 3, 4):
            led.log("a-b", "front", 1, st, ["q"], "none")
        led.add_reference("a-b", 5, ["front"], 1, url="https://x/y", same_building=OK)

    def test_error_is_blocked_not_none(self):
        led = fresh()
        line = led.log("a-b", "front", 1, 5, ["q"], "none", error="0 https://x")
        self.assertEqual(line["result"], "blocked")
        self.assertEqual(line["results"], 0)
        self.assertEqual(line["urls"], [])

    def test_same_building_gate(self):
        led = fresh()
        led.log("a-b", "front", 1, 1, ["q"], "none")
        r = led.add_reference("a-b", 1, ["front"], 1, url="https://x/y")
        self.assertFalse(counts(r))  # 같은 건물 확인 전
        r2 = led.add_reference("a-b", 1, ["front"], 1, url="https://x/z", same_building=OK, sight_first=False)
        self.assertFalse(counts(r2))  # 시선이 옆 건물에 먼저 닿는다
        r3 = led.add_reference("a-b", 1, ["front"], 1, url="https://x/w", same_building=OK, sight_first=True)
        self.assertTrue(counts(r3))
        r4 = led.add_reference("a-b", 1, ["front"], 1, url="https://x/v", same_building=OK, old_look=True)
        self.assertFalse(counts(r4))  # 옛 모습

    def test_seven_faces(self):
        self.assertEqual(NEEDS, ["front", "left", "right", "rear", "roof", "entrance", "feature"])


class Helpers(unittest.TestCase):
    def test_face_from_bearing(self):
        self.assertEqual(face_from_bearing(180, 180), "front")
        self.assertEqual(face_from_bearing(180, 0), "rear")
        self.assertEqual(face_from_bearing(0, 315), "right")
        self.assertEqual(face_from_bearing(0, 45), "left")
        self.assertIsNone(face_from_bearing(None, 10))

    def test_plan_faces(self):
        self.assertEqual(plan_faces(["front", "back", "detail:LED"]), ["front", "rear", "feature"])

    def test_names(self):
        self.assertTrue(variants("DDP(동대문디자인플라자)") & variants("동대문디자인플라자"))
        self.assertTrue(variants("서울 숭례문") & variants("숭례문"))
        self.assertEqual(kind_of("올림픽대교"), "교량")

    def test_keys_and_ids(self):
        self.assertEqual(gis_key("11110-103110"), "gis_buildings/11110001031100")
        self.assertEqual(slug("Jongno Tower"), "jongno-tower")

    def test_added_lines(self):
        p = "--- a/x\n+++ b/x\n@@\n+foo\n+\n-bar\n+  baz  \n"
        self.assertEqual(added_lines(p), {"x": ["foo", "baz"]})


class PhotoAnnotations(unittest.TestCase):
    def test_photos_are_in_the_registry_or_marked_missing(self):
        here = Path(__file__).parent
        listed = json.loads((here.parent / "sources/inventory.json").read_text())["files"]
        for p in json.loads((here / "photo-annotations.json").read_text())["photos"]:
            key = p["file"].replace(".git/team/", "team:").replace("game-map/.terrain-cache/", "cache:")
            self.assertEqual(key in listed, "missing" not in p, p["file"])


class OutputFormat(unittest.TestCase):
    def test_list_json_if_built(self):
        from common import OUT
        p = OUT / "list.json"
        if not p.exists():
            self.skipTest("list.json 없음")
        d = json.loads(p.read_text())
        self.assertEqual(d["v"], 1)
        self.assertIn("inputs", d)
        self.assertNotIn("\n", p.read_text())
        ids = set()
        for it in d["items"]:
            self.assertRegex(it["id"], r"^[a-z0-9-]{3,80}$")
            self.assertNotIn(it["id"], ids)
            ids.add(it["id"])
            self.assertIn(it["kind"], "building gate bridge park site statue".split())
            self.assertIn(it["class"], ("명소", "주요"))
            self.assertEqual(it["needs"], NEEDS)


if __name__ == "__main__":
    unittest.main()
