"""Tests for the name and coordinate rules of the zone cut: dong names with their 구 and coordinates in a row's text."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import zonecut


class Rules(unittest.TestCase):
    ctx = {"box": (203520, 552960, 208320, 557760), "dongs": {("동대문구", "청량리동")}, "names": {"청량리"}}

    def test_dong_of_another_gu_does_not_match(self):
        self.assertTrue(zonecut.text_in_zone("서울특별시 동대문구 청량리동 1", self.ctx))
        self.assertFalse(zonecut.text_in_zone("서울특별시 동작구 청량리동로 1", self.ctx))

    def test_coordinates_in_a_row_decide_it(self):
        inside = "구간 37.5805 127.0457 37.5810 127.0460"
        outside = "청량리 구간 37.5000 127.2000"
        self.assertTrue(zonecut.text_in_zone(inside, self.ctx))
        self.assertFalse(zonecut.text_in_zone(outside, self.ctx))
        self.assertFalse(zonecut.keyword_in_zone(outside, self.ctx))


class Line:
    shapeType = 3

    def __init__(self, points):
        self.points, self.parts = points, [0]


class Lines(unittest.TestCase):
    box = (203520, 552960, 208320, 557760)

    def test_a_line_whose_bounding_box_covers_the_zone_but_runs_far_does_not_touch(self):
        far = Line([(100000, 500000), (300000, 500000), (300000, 600000)])
        self.assertFalse(zonecut.line_touches(far, self.box))
        self.assertTrue(zonecut.line_touches(Line([(200000, 555000), (210000, 555000)]), self.box))

    def test_other_shapes_keep_the_bounding_box_test(self):
        poly = Line([(0, 0), (1, 1)])
        poly.shapeType = 5
        self.assertTrue(zonecut.line_touches(poly, self.box))


if __name__ == "__main__":
    unittest.main()
