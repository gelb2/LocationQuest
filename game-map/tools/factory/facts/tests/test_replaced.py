import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from facts import replaced, rules


def new(**kw):
    base = {"serial": "9", "approved": "2023-07-12", "floors": 65, "height": 199.0, "footprint": 900.0, "name": "SKY-L65", "use": "공동주택"}
    base.update(kw)
    return base


def old(**kw):
    base = {"key": "gis_buildings/1", "floors": 3, "height": 10.0, "approved": "1996-05-01", "area": 115.0, "name": ""}
    base.update(kw)
    return base


class Classify(unittest.TestCase):
    def test_certain(self):
        verdict, reasons = replaced.classify(new(), [old()], [new()], {"stage": "ngii"})
        self.assertEqual((verdict, reasons), ("certain", []))

    def test_register_not_later_is_ambiguous(self):
        verdict, reasons = replaced.classify(new(approved="1990-01-01"), [old()], [new(approved="1990-01-01")], {"stage": "ngii"})
        self.assertEqual(verdict, "ambiguous")
        self.assertIn("register_not_later", reasons)

    def test_old_register_row_that_remains_makes_it_a_separate_building(self):
        other = {"serial": "1", "approved": "1996-05-01", "floors": 3, "height": 10.0, "footprint": 100.0, "name": "", "use": ""}
        verdict, reasons = replaced.classify(new(), [old()], [new(), other], {"stage": "ngii"})
        self.assertIn("older_register_row_remains", reasons)

    def test_no_outline_keeps_the_old_shape(self):
        verdict, reasons = replaced.classify(new(), [old()], [new()], {"stage": None})
        self.assertEqual((verdict, reasons), ("ambiguous", ["no_new_outline"]))

    def test_similar_size_is_ambiguous(self):
        verdict, reasons = replaced.classify(new(floors=4, footprint=100.0), [old(floors=3, area=115.0)], [new(floors=4, footprint=100.0)], {"stage": "ngii"})
        self.assertIn("similar_size", reasons)


class Applied(unittest.TestCase):
    def test_a_list_made_by_the_older_rule_is_refused(self):
        row = {"confidence": "certain", "outline": {"ring": [[0, 0]]}, "tile": "0_0"}
        with tempfile.TemporaryDirectory() as folder, patch.dict(rules.THRESHOLDS, {"apply_replaced": True}):
            path = Path(folder) / "replaced.json"
            path.write_text(json.dumps({"v": 1, "parcels": [row]}))
            with self.assertRaises(SystemExit):
                replaced.applied("0_0", path)
            path.write_text(json.dumps({"v": replaced.VERSION, "parcels": [row]}))
            self.assertEqual(replaced.applied("0_0", path), [row])


class Violations(unittest.TestCase):
    def entry(self, ring, name=None, pnu="1", is_new=False):
        e = {"id": {"pnu": pnu, "center": [1000.0, 2000.0]}, "point": [0, 0], "name": {"use": name}, "x": {"ring": [ring], "holes": [[]]}}
        if is_new:
            e["x"]["replaced"] = {"parcel": pnu}
        return e

    def test_overlap_and_new_name_on_old_building(self):
        square = lambda x: [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10], [x, 0]]
        clean = {"n": self.entry(square(0), "SKY", is_new=True), "o": self.entry(square(50), "")}
        self.assertEqual(replaced.violations(clean), {"overlap": [], "oldWithNewName": []})
        dirty = {"n": self.entry(square(0), "SKY", is_new=True), "o": self.entry(square(4), "SKY")}
        bad = replaced.violations(dirty)
        self.assertEqual(bad["overlap"], [["n", "o"]])
        self.assertEqual(bad["oldWithNewName"], ["o"])


if __name__ == "__main__":
    unittest.main()


class MergeLog(unittest.TestCase):
    def test_every_certain_row_is_applied_or_skipped_with_a_reason(self):
        import json
        import tempfile
        from pathlib import Path

        class Store:
            def tiles(self):
                return ["0_0"]

            def tile(self, t):
                return {"replacedLog": [{"pnu": "1", "serial": "a", "result": "picked", "newKey": "ngii/X"},
                                        {"pnu": "2", "serial": "b", "result": "skipped", "reason": "every_candidate_overlaps",
                                         "candidates": [{"ref": "Y", "reason": "overlaps_standing_building", "with": "gis_buildings/9 parcel 3"}]}]}

        parcel = lambda pnu, serial, ring=True: {"pnu": pnu, "confidence": "certain", "outline": {"ring": [[0, 0]]} if ring else {}, "new": {"serial": serial}}
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "replaced.json"
            path.write_text(json.dumps({"summary": {}, "parcels": [parcel("1", "a"), parcel("2", "b"), parcel("3", "c")]}))
            counts = replaced.merge_log(Store(), path)
            self.assertEqual(counts["certainRows"], 3)
            self.assertEqual(counts["accounted"], 3)          # picked + skipped + not processed
            self.assertEqual(counts["picked"], 1)
            self.assertEqual(counts["skipped:every_candidate_overlaps"], 1)
            self.assertEqual(counts["not_processed"], 1)
            saved = json.loads(path.read_text())
            self.assertEqual(saved["parcels"][1]["disposition"]["reason"], "every_candidate_overlaps")
