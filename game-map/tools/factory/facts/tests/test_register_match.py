import unittest

from facts import tile
from facts.tests.helpers import props, register


class Match(unittest.TestCase):
    def test_single_shape_takes_single_row(self):
        row, method, _ = tile.match_register(props(), [register()], 1, 100.0)
        self.assertEqual(method, "sole")

    def test_guard_house_does_not_get_the_main_building(self):
        # 32 floors on a parcel: one register row of 1,000 m2 footprint, a 28 m2 shape beside it
        rows = [register(footprint=1000.0, floors=32, height=144.5)]
        row, method, _ = tile.match_register(props(footprintM2=1000.0), rows, 2, 28.0)
        self.assertIsNone(row)
        self.assertEqual(method, "other_building_on_parcel")
        row, method, _ = tile.match_register(props(footprintM2=1000.0), rows, 2, 1140.0)
        self.assertEqual(method, "footprint")

    def test_block_name_wins(self):
        rows = [register(serial="1", block="가동", footprint=300.0), register(serial="2", block="나동", footprint=90.0)]
        row, method, _ = tile.match_register(props(block="나동"), rows, 2, 100.0)
        self.assertEqual((row["serial"], method), ("2", "block"))

    def test_ambiguous(self):
        rows = [register(serial="1", footprint=100.0), register(serial="2", footprint=100.0)]
        row, method, listed = tile.match_register(props(), rows, 2, 114.0)
        self.assertIsNone(row)
        self.assertEqual(len(listed), 2)


if __name__ == "__main__":
    unittest.main()
