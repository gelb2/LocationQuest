import unittest

from facts import demolished


def main_row():
    return {"role": "주건축물"}


def closed_row(kind="말소", role="주건축물"):
    return {"kind": kind, "role": role}


class Evaluate(unittest.TestCase):
    def test_confirmed_needs_the_closed_register_and_the_map(self):
        ev = demolished.evaluate(100.0, 2, [], [closed_row()], [])
        self.assertEqual((ev["decision"], ev["signals"]), ("confirmed", ["no_register_row", "ngii_absent", "closed_register"]))

    def test_one_source_is_only_a_candidate(self):
        ev = demolished.evaluate(100.0, 2, [], [], [])
        self.assertEqual(ev["decision"], "candidate")

    def test_a_live_register_row_is_not_a_21_8_case(self):
        ev = demolished.evaluate(100.0, 2, [main_row()], [closed_row()], [])
        self.assertEqual(ev["decision"], "none")

    def test_building_that_the_map_still_shows_at_the_same_size_is_kept(self):
        ev = demolished.evaluate(100.0, 2, [], [closed_row()], [(0.9, 105.0, 2)])
        self.assertEqual(ev["decision"], "none")

    def test_much_larger_building_over_it_counts(self):
        ev = demolished.evaluate(100.0, 2, [], [closed_row()], [(0.8, 900.0, 20)])
        self.assertEqual(ev["decision"], "confirmed")
        self.assertIn("ngii_larger", ev["signals"])

    def test_closed_because_of_a_changed_lot_number_is_not_gone(self):
        ev = demolished.evaluate(100.0, 2, [], [closed_row("지번변경에의한폐쇄")], [])
        self.assertEqual(ev["decision"], "candidate")


if __name__ == "__main__":
    unittest.main()


class Aerial(unittest.TestCase):
    def test_a_roof_in_the_picture_keeps_the_building_even_with_the_closed_register(self):
        ev = demolished.evaluate(100.0, 2, [], [closed_row()], [], aerial="roof")
        self.assertEqual(ev["decision"], "kept_roof")

    def test_bare_ground_is_the_third_source(self):
        ev = demolished.evaluate(100.0, 2, [], [], [], aerial="gone")
        self.assertEqual(ev["decision"], "confirmed")
        self.assertEqual(demolished.evaluate(100.0, 2, [], [], [], aerial="unknown")["decision"], "candidate")

    def test_the_picture_alone_is_not_enough(self):
        self.assertEqual(demolished.evaluate(100.0, 2, [main_row()], [], [(0.9, 100.0, 2)], aerial="gone")["decision"], "none")


class FinalOutline(unittest.TestCase):
    def test_missing_parcel_has_no_independent_proof(self):
        parcel = {"decision": "confirmed", "signals": ["parcel_gone", "ngii_absent"]}
        for label in (None, "unknown"):
            self.assertEqual(demolished.settle(parcel, label)["decision"], "kept_vworld")
        self.assertEqual(demolished.settle(parcel, "roof")["decision"], "kept_roof")
        self.assertEqual(demolished.settle(parcel, "gone", ["문화재"])["decision"], "protected")
        self.assertEqual(demolished.settle(parcel, "gone")["signals"], ["parcel_gone", "ngii_absent", "aerial_gone"])

    def test_lot_closure_and_construction_stage_need_building_evidence(self):
        for review in [demolished.evaluate(100, 2, [], [closed_row()], []),
                       demolished.evaluate(100, 2, [], [], [], redevelopment=[{"stage": "착공"}])]:
            self.assertEqual(demolished.settle(review, None)["decision"], "kept_vworld")
            self.assertEqual(demolished.settle(review, "gone")["decision"], "confirmed")
