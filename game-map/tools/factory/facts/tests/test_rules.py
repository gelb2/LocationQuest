import unittest
from datetime import date

from facts import rules


class HeightRules(unittest.TestCase):
    def test_zero_and_negative(self):
        self.assertEqual(rules.height_reason(0), "zero_or_negative")
        self.assertEqual(rules.height_reason(-3), "zero_or_negative")

    def test_too_high(self):
        self.assertEqual(rules.height_reason(561), "too_high")
        self.assertIsNone(rules.height_reason(555.7, 123, "업무시설"))

    def test_per_floor_ranges(self):
        self.assertIsNone(rules.height_reason(10, 3, "단독주택"))        # 3.3 m a floor
        self.assertEqual(rules.height_reason(30, 3, "단독주택"), "floors_mismatch")   # 10 m a floor in a house
        self.assertIsNone(rules.height_reason(30, 3, "판매시설"))        # 10 m a floor in a store
        self.assertEqual(rules.height_reason(5, 3, "업무시설"), "floors_mismatch")    # 1.7 m a floor
        self.assertIsNone(rules.height_reason(28, 1, "공장"))            # one-floor building, up to 30 m
        self.assertEqual(rules.height_reason(31, 1, "공장"), "floors_mismatch")
        self.assertIsNone(rules.height_reason(10, None, "공장"))         # no floor count: no ratio test

    def test_floors(self):
        self.assertEqual(rules.floors_reason(0), "zero_or_negative")
        self.assertEqual(rules.floors_reason(131), "too_many")
        self.assertEqual(rules.floors_reason(2.5), "not_whole")
        self.assertEqual(rules.floors_reason(2, top_shop_floor=5), "below_shop_floor")
        self.assertIsNone(rules.floors_reason(5, top_shop_floor=5))


class DateRules(unittest.TestCase):
    def test_years(self):
        self.assertEqual(rules.year_reason("1389-12-31"), "before_1390")
        self.assertEqual(rules.year_reason("2027-01-01", date(2026, 12, 6)), "after_data_date")
        self.assertEqual(rules.year_reason("abc"), "unparsable")
        self.assertEqual(rules.year_reason("0000-00-00"), "unparsable")
        self.assertIsNone(rules.year_reason("1992-06-00"))

    def test_reversed(self):
        self.assertTrue(rules.register_dates_reversed("1992-06-08", "1992-06-01", "1992-12-02"))
        self.assertTrue(rules.register_dates_reversed("1992-01-01", "1992-06-01", "1991-12-02"))
        self.assertFalse(rules.register_dates_reversed("1992-01-01", "1992-06-01", "1992-12-02"))


class NameAndOutline(unittest.TestCase):
    def test_names(self):
        self.assertEqual(rules.name_reason("C동"), "block_name_only")
        self.assertEqual(rules.name_reason("101동"), "block_name_only")
        self.assertEqual(rules.name_reason("없음"), "empty_or_placeholder")
        self.assertEqual(rules.name_reason("서울특별시 종로구 통의동 63", "서울특별시 종로구 통의동 63"), "is_the_address")
        self.assertIsNone(rules.name_reason("종로타워"))

    def test_areas(self):
        self.assertEqual(rules.area_reason(3.9), "under_4m2")
        self.assertEqual(rules.area_reason(None), "too_few_points")
        self.assertIsNone(rules.area_reason(4.0))

    def test_roof_words(self):
        self.assertEqual(rules.roof_shape_from_register("(철근)콘크리트", "평슬라브"), "flat")
        self.assertEqual(rules.roof_shape_from_register("기타지붕", "팔작지붕"), "hipped")
        self.assertEqual(rules.roof_material_from_register("기와", ""), "tile")


if __name__ == "__main__":
    unittest.main()


class StoreyTable(unittest.TestCase):
    def test_band_cell_comes_first_and_small_cells_fall_back(self):
        from facts import storey
        table = {"판매시설|2000|2-4": {"median": 3.6, "count": 40}, "판매시설|전체": {"median": 4.5, "count": 389}, "|전체": {"median": 3.25, "count": 3000},
                 "|전체|2-4": {"median": 3.3, "count": 2000}}
        self.assertEqual(storey.floor_height(table, "판매시설", "2003-01-01", 4), (3.6, "판매시설|2000|2-4"))
        self.assertEqual(storey.floor_height(table, "판매시설", "1975-01-01", 4), (3.3, "|전체|2-4"))   # no cell of the use for 4 floors: the band's
        self.assertEqual(storey.floor_height(table, "판매시설", "1975-01-01"), (4.5, "판매시설|전체"))
        self.assertEqual(storey.floor_height(table, "", "", None), (3.25, "|전체"))
        self.assertEqual(storey.floor_height({}, "x", "", 3), (3.2, "default"))
