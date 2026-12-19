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


if __name__ == "__main__":
    unittest.main()
