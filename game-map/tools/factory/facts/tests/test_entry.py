import unittest

from facts import entry
from facts.tests.helpers import gather, props, register

TABLE = {"업무시설|1990": {"median": 3.5, "count": 100}}


def coded(seen):
    """seen rows with the reason text cut to its code"""
    return [row[:3] + [row[3].split(":")[0]] if len(row) > 3 else row for row in seen]


class Choose(unittest.TestCase):
    def test_vworld_first(self):
        e = entry.build_entry(gather(props=props(floors=10, heightM=35.0), reg=register(floors=10, height=36.0)), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["floors"]["down"]), (10, "v", 0))
        self.assertEqual((e["height"]["use"], e["height"]["from"]), (35.0, "v"))
        self.assertTrue(e["height"]["differs"] is True or e["height"]["differs"] is False)
        self.assertEqual([r[0] for r in e["height"]["seen"]], ["v", "r"])

    def test_zero_falls_to_register(self):
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), reg=register(floors=4, height=14.0)), TABLE)
        self.assertEqual((e["height"]["use"], e["height"]["from"], e["height"]["down"]), (14.0, "r", 1))
        self.assertIn(["v", 0.0, "row1", "zero_or_negative"], coded(e["height"]["seen"]))

    def test_vworld_wins_over_register_even_when_the_ratio_is_odd(self):
        # 21.3: 2 floors of 40 m is odd, but V-World's values are taken and the odd ratio is only recorded
        e = entry.build_entry(gather(props=props(floors=2, heightM=40.0), reg=register(floors=2, height=7.0)), TABLE)
        self.assertEqual((e["height"]["use"], e["height"]["from"], e["floors"]["from"]), (40.0, "v", "v"))
        self.assertTrue(e["height"]["differs"])

    def test_squashed_tower_keeps_its_floors_and_loses_the_height(self):
        # Lotte Castle Classic 112: V-World 27 floors and 3.6 m, the digital map 27 floors, no other height
        ngii = {"ngii": {"a": {"NMLY": 27, "UFID": "N1", "ANNO": "", "NAME": ""}}, "ngii_iou": .95}
        e = entry.build_entry(gather(props=props(floors=27, heightM=3.6), **ngii), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["height"]["use"], e["height"]["from"]), (27, "v", 95.1, "F"))
        self.assertIn(["v", 3.6, "row1", "squashed"], coded(e["height"]["seen"]))
        # OSM knows the height: 79 m on 18 floors
        osm = {"osm_same": {"id": "osm/way/1", "t": {"height": "79", "building:levels": "18"}}}
        e = entry.build_entry(gather(props=props(floors=18, heightM=6.0), **osm), TABLE)
        self.assertEqual((e["height"]["use"], e["height"]["from"]), (79.0, "o"))

    def test_squashed_annex_keeps_its_height_and_loses_the_floors(self):
        # GS Arts Center: the tower's name and 38 floors on a 6.5 m hall that touches it, no register row; the shops stop at the second floor
        tower = {"key": "gis_buildings/2", "tile": "0_0", "rel": "touch", "name": "GS타워", "floors": 38, "height": 166.85, "area": 90, "use": None, "structure": None, "approved": None, "roof": None}
        ngii = {"ngii": {"a": {"NMLY": 38, "UFID": "N1", "ANNO": "", "NAME": ""}}, "ngii_iou": .95}
        shop = {"floor": 2, "cat1": "음식", "building_name": "", "road_address": ""}
        e = entry.build_entry(gather(props=props(floors=38, heightM=6.5, name="GS타워"), neighbours=[tower], shops=[shop], topShopFloor=2, **ngii), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["height"]["use"], e["height"]["from"]), (2, "s", 6.5, "v"))
        # a 100 m2 shape on the lot of a tower six times its size, which no other source knows
        main = {**tower, "rel": "parcel", "name": "", "floors": 12, "height": 34.44, "area": 730}
        e = entry.build_entry(gather(props=props(floors=12, heightM=4.0), neighbours=[main]), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["height"]["use"]), (1, "H", 4.0))
        # the lot's main building is lower than the floors the small shape carries
        e = entry.build_entry(gather(props=props(floors=17, heightM=2.6), neighbours=[{**main, "floors": 7, "height": 28.71}]), TABLE)
        self.assertEqual((e["floors"]["use"], e["height"]["use"]), (1, 2.6))

    def test_squashed_pair_takes_the_floors_two_sources_agree_on(self):
        ngii = {"ngii": {"a": {"NMLY": 4, "UFID": "N1", "ANNO": "", "NAME": ""}}, "ngii_iou": .95}
        e = entry.build_entry(gather(props=props(floors=8, heightM=15.1), reg=register(floors=8, height=15.1), **ngii), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["height"]["use"], e["height"]["from"]), (4, "n", 15.1, "v"))
        # OSM speaks for the fifteen floors, so the twelve of the digital map do not count
        ngii["ngii"]["a"]["NMLY"] = 12
        e = entry.build_entry(gather(props=props(floors=15, heightM=27.7), osm_same={"id": "osm/way/1", "t": {"building:levels": "15"}}, **ngii), TABLE)
        self.assertEqual((e["floors"]["use"], e["height"]["use"], e["height"]["from"]), (15, 53.1, "F"))
        e = entry.build_entry(gather(props=props(floors=5, heightM=6.6), reg=register(floors=6, height=17.3)), TABLE)
        self.assertEqual((e["floors"]["use"], e["height"]["use"], e["height"]["from"]), (6, 17.3, "r"))

    def test_a_low_school_loses_its_height_too(self):
        # 신북초등학교: 브이월드 4층 2.5m
        e = entry.build_entry(gather(props=props(floors=4, heightM=2.5)), TABLE)
        self.assertEqual((e["floors"]["use"], e["height"]["from"]), (4, "F"))
        self.assertGreater(e["height"]["use"], 10)

    def test_a_one_floor_shed_with_two_floors_written_loses_the_floors(self):
        # 성수동 창고: 브이월드와 대장 2층, 수치지도 1층, 3.7m
        ngii = {"ngii": {"a": {"NMLY": 1, "UFID": "N1", "ANNO": "", "NAME": ""}}, "ngii_iou": .95}
        e = entry.build_entry(gather(props=props(floors=2, heightM=3.7), reg=register(floors=2, height=3.7), **ngii), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["height"]["use"]), (1, "n", 3.7))

    def test_storeys_of_two_metres_and_single_floors_are_left_alone(self):
        for floors, height in ((10, 20.0), (2, 4.0), (1, 1.8)):
            e = entry.build_entry(gather(props=props(floors=floors, heightM=height)), TABLE)
            self.assertEqual((e["floors"]["use"], e["height"]["use"], e["height"]["from"]), (floors, height, "v"))

    def test_register_height_is_scaled_when_floors_differ(self):
        e = entry.build_entry(gather(props=props(floors=6, heightM=0.0), reg=register(floors=4, height=14.0), reg_block="register_floor_conflict"), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"]), (6, "v"))
        self.assertEqual((e["height"]["use"], e["height"]["from"], e["height"]["state"]), (21.0, "R", "찾는 중"))

    def test_missing_source_is_written_as_null_row(self):
        # nothing in V-World; the digital map has the floors: the sources looked at before it that had nothing are null rows
        n = {"a": {"UFID": "N1", "NMLY": 6, "ANNO": "", "NAME": "", "KIND": "BDK001"}}
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), ngii=n, ngii_iou=0.9, ngii_id="N1", ngii_geom=None), TABLE)
        rows = {r[0]: r for r in e["floors"]["seen"]}
        self.assertEqual(rows["r"], ["r", None, None])
        self.assertEqual(rows["b"], ["b", None, None])
        self.assertEqual(rows["n"][1], 6)
        self.assertEqual([r[0] for r in e["floors"]["seen"]], ["v", "r", "b", "n"])
        # a value taken at step 2 needs no null rows after it
        e = entry.build_entry(gather(props=props(floors=3, heightM=10.0)), TABLE)
        self.assertEqual([r[0] for r in e["floors"]["seen"]], ["v"])

    def test_computed_height_names_every_step_before_it(self):
        e = entry.build_entry(gather(props=props(floors=4, heightM=0.0, approved="1995-05-05")), TABLE)
        letters = [r[0] for r in e["height"]["seen"]]
        self.assertEqual(letters[:-1], ["v", "r", "b", "n", "o", "e", "s", "f", "N"])

    def test_height_from_floors(self):
        e = entry.build_entry(gather(props=props(floors=4, heightM=0.0, approved="1995-05-05")), TABLE)
        self.assertEqual((e["height"]["use"], e["height"]["from"]), (round(4 * 3.5 + .6, 2), "F"))

    def test_floors_from_height(self):
        e = entry.build_entry(gather(props=props(floors=0, heightM=14.0)), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"]), (4, "H"))

    def test_nothing_at_all(self):
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0)), TABLE)
        self.assertEqual((e["floors"]["use"], e["height"]["use"], e["height"]["from"]), (1, 3.8, "x"))
        self.assertIn("height", e["empty"])
        self.assertIn("floors", e["empty"])

    def test_row_keeps_its_own_measurements_on_shared_parcel(self):
        for marker in ({"other_building": True}, {"replaced_reuse": {"source": "register"}}):
            with self.subTest(marker=marker):
                e = entry.build_entry(gather(props=props(floors=2, heightM=8.0), **marker), TABLE)
                self.assertEqual((e["floors"]["use"], e["floors"]["from"]), (2, "v"))
                self.assertEqual((e["height"]["use"], e["height"]["from"]), (8.0, "v"))
                self.assertIn(["v", 2, "row1"], coded(e["floors"]["seen"]))

    def test_shop_floor_above_floors_rejects_floors(self):
        shops = [{"floor": 9, "cat1": "음식", "cat2": "", "cat3": "", "name": "a", "id": "1", "building_name": "", "road_address": "", "x": 0, "y": 0, "unit": "", "branch": "", "cat3_code": ""}]
        e = entry.build_entry(gather(props=props(floors=3, heightM=10.0), shops=shops, topShopFloor=9), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["floors"]["differs"]), (3, "v", True))

    def test_ngii_floors_need_overlap_and_no_sharing(self):
        n = {"a": {"UFID": "N1", "NMLY": 6, "ANNO": "", "NAME": "", "KIND": "BDK001"}}
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), ngii=n, ngii_iou=0.8, ngii_id="N1", ngii_geom=None), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"]), (6, "n"))
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), ngii=n, ngii_iou=0.6, ngii_id="N1", ngii_geom=None), TABLE)
        self.assertNotEqual(e["floors"]["from"], "n")
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), ngii=n, ngii_iou=0.95, ngii_id="N1", ngii_geom=None, shared=True), TABLE)
        self.assertEqual(e["floors"]["from"], "n")  # a shared outline is only flagged
        self.assertTrue(e["outline"]["shared"])

    def test_home_names_and_people_are_refused(self):
        e = entry.build_entry(gather(props=props(use="단독주택", name="행복하우스")), TABLE)
        self.assertIsNone(e["name"]["use"])
        e = entry.build_entry(gather(props=props(name="김민준")), TABLE)
        self.assertIsNone(e["name"]["use"])
        e = entry.build_entry(gather(props=props(name="종로타워")), TABLE)
        self.assertEqual(e["name"]["use"], "종로타워")

    def test_vworld_name_beats_the_register_name(self):
        e = entry.build_entry(gather(props=props(name="브이월드이름"), reg=register(name="대장이름")), TABLE)
        self.assertEqual((e["name"]["use"], e["name"]["from"]), ("브이월드이름", "v"))
        e = entry.build_entry(gather(props=props(name=""), reg=register(name="대장이름")), TABLE)
        self.assertEqual((e["name"]["use"], e["name"]["from"]), ("대장이름", "b"))

    def test_tile_roof_on_tall_building_refused(self):
        e = entry.build_entry(gather(props=props(floors=5, heightM=16.0), reg=register(roof="기와", roof_note="")), TABLE)
        self.assertIsNone(e["roof"]["use"])

    def test_future_year_refused(self):
        e = entry.build_entry(gather(props=props(approved="2030-01-01"), reg=register(approved="1999-03-03")), TABLE)
        self.assertEqual((e["approved"]["use"], e["approved"]["from"]), ("1999-03-03", "r"))

    def test_entrance_falls_to_longest_wall(self):
        e = entry.build_entry(gather(), TABLE)
        self.assertEqual(e["entrance"]["from"], "w")
        self.assertEqual(e["entrance"]["seen"][0], ["e", None, None])

    def test_reasons_carry_both_values(self):
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), reg=register(floors=4, height=14.0)), TABLE)
        text = next(r[3] for r in e["height"]["seen"] if r[0] == "v")
        self.assertIn("zero_or_negative", text)
        self.assertIn("대장 표제부 14m", text)
        text = next(r[3] for r in e["floors"]["seen"] if r[0] == "v")
        self.assertIn("대장 표제부 4층", text)

    def test_unused_valid_value_gets_a_reason_with_the_taken_value(self):
        e = entry.build_entry(gather(props=props(floors=10, heightM=35.0), reg=register(floors=10, height=36.0)), TABLE)
        text = next(r[3] for r in e["height"]["seen"] if r[0] == "r")
        self.assertIn("브이월드 35m", text)
        self.assertIn("다름", text)


if __name__ == "__main__":
    unittest.main()


class Descent(unittest.TestCase):
    def test_twin_building_gives_floors_and_height(self):
        twin = {"key": "gis_buildings/9", "tile": "0_0", "rel": "parcel", "floors": 12, "height": 38.0, "use": "업무시설", "structure": None, "approved": "2001-01-01", "roof": "flat", "area": 100.0}
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0, approved="", structure=""), neighbours=[twin]), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["floors"]["state"], e["floors"]["step"]), (12, "N", "끝남", "⑧"))
        self.assertEqual((e["height"]["use"], e["height"]["from"]), (38.0, "N"))
        self.assertEqual((e["approved"]["use"], e["approved"]["from"]), ("2001-01-01", "N"))
        self.assertEqual(e["roof"]["from"], "N")

    def test_small_neighbour_is_not_a_twin(self):
        small = {"key": "gis_buildings/9", "tile": "0_0", "rel": "parcel", "floors": 32, "height": 144.5, "use": "업무시설", "structure": None, "approved": None, "roof": None, "area": 28.0}
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), neighbours=[small]), TABLE)
        self.assertNotEqual(e["floors"]["from"], "N")

    def test_computed_values_stay_open_with_a_work_item(self):
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0, use="", structure="", approved="")), TABLE)
        self.assertEqual(e["floors"]["state"], "찾는 중")
        self.assertIn("floors", e["find"]["items"])
        self.assertIn("bearingDeg", e["find"]["look"])
        self.assertEqual(e["entrance"]["state"], "찾는 중")

    def test_shop_floor_is_a_source_for_floors(self):
        shops = [{"floor": 6, "cat1": "음식", "cat2": "", "cat3": "", "name": "a", "id": "1", "building_name": "", "road_address": "", "x": 0, "y": 0, "unit": "", "branch": "", "cat3_code": ""}]
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), shops=shops, topShopFloor=6), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"]), (6, "s"))


class Neighbours(unittest.TestCase):
    def test_neighbour_height_before_computed(self):
        sib = [{"key": "gis_buildings/2", "tile": "0_0", "floors": 65, "height": 199.0, "l": "o"}, {"key": "gis_buildings/3", "tile": "0_0", "floors": 65, "height": 199.0, "l": "v"}]
        e = entry.build_entry(gather(props=props(floors=65, heightM=0.0, use="공동주택"), siblings=sib), {})
        self.assertEqual((e["height"]["use"], e["height"]["from"]), (199.0, "N"))

    def test_other_floors_do_not_count(self):
        sib = [{"key": "gis_buildings/2", "tile": "0_0", "floors": 40, "height": 130.0, "l": "v"}]
        e = entry.build_entry(gather(props=props(floors=65, heightM=0.0, use="공동주택"), siblings=sib), {})
        self.assertEqual(e["height"]["from"], "F")

    def test_tower_takes_complex_name_even_for_homes(self):
        e = entry.build_entry(gather(props=props(floors=65, heightM=199.0, use="공동주택"), complexNames=["롯데캐슬 SKY-L65"]), {})
        self.assertEqual((e["name"]["use"], e["name"]["from"]), ("롯데캐슬 SKY-L65", "b"))
        e = entry.build_entry(gather(props=props(floors=5, heightM=15.0, use="공동주택"), complexNames=["단지"]), {})
        self.assertIsNone(e["name"]["use"])


class Review(unittest.TestCase):
    def test_unassigned_register_row_is_shown_with_its_values(self):
        row = register(serial="55", floors=27, height=86.92)
        g = gather(props=props(floors=0, heightM=0.0), reg_rows_unassigned=[row], reg_method="other_building_on_parcel")
        e = entry.build_entry(g, TABLE)
        seen = [r for r in e["floors"]["seen"] if r[0] == "r"]
        self.assertEqual(seen[0][1], 27)
        self.assertTrue(seen[0][3].startswith("other_building_on_parcel"))
        self.assertNotEqual(e["floors"]["use"], 27)

    def test_outline_under_4m2_is_kept_open(self):
        from shapely.geometry import Polygon
        from facts import grid
        x, y = grid.center(0, 0)
        tiny = Polygon([(x, y), (x + 1.5, y), (x + 1.5, y + 1.5), (x, y + 1.5)])
        e = entry.build_entry(gather(geom=tiny, area=tiny.area), TABLE)
        self.assertEqual((e["outline"]["use"], e["outline"]["state"]), ("v", "찾는 중"))
        self.assertIn("openReason", e["outline"])

    def test_neighbour_refs_name_the_tile(self):
        twin = {"key": "gis_buildings/9", "tile": "-3_-5", "rel": "parcel", "floors": 12, "height": 38.0, "use": "업무시설", "structure": None, "approved": None, "roof": None, "area": 100.0}
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), neighbours=[twin]), TABLE)
        self.assertIn(["N", 12, "gis_buildings/9@-3_-5"], [r[:3] for r in e["floors"]["seen"]])


class EntranceOnWall(unittest.TestCase):
    def test_point_off_the_outline_is_moved_to_its_wall(self):
        from facts import grid
        x, y = grid.center(0, 0)
        ent = {"xy": (x + 5, y - 6), "distM": 6.0, "source": "entrance", "ref": "e1", "attrs": {"entrcSe": "MED_CA"}}
        e = entry.build_entry(gather(entrances=[ent]), TABLE)
        point = e["entrance"]["use"]["point"]
        self.assertAlmostEqual(point[1], 0.0, places=1)          # z south of the middle: on the south wall y = 0 edge
        self.assertEqual(e["entrance"]["use"]["rawDistM"], 6.0)


    def test_entrance_of_another_building_is_not_used(self):
        from facts import grid
        x, y = grid.center(0, 0)
        rej = {"xy": (x + 5, y - 9), "distM": 9.0, "source": "entrance", "ref": "e9", "attrs": {}, "rejected": "점이 윤곽에서 9.0m 떨어져 있고 시설 '다른집'의 주소가 이 건물과 맞지 않음"}
        e = entry.build_entry(gather(entrance_rejects=[rej]), TABLE)
        self.assertEqual(e["entrance"]["from"], "w")
        self.assertEqual(e["entrance"]["state"], "찾는 중")
        row = next(r for r in e["entrance"]["seen"] if r[2] == "e9")
        self.assertTrue(row[3].startswith("entrance_of_another_building"))

    def test_raw_distance_is_on_the_entrance_item(self):
        from facts import grid
        x, y = grid.center(0, 0)
        ent = {"xy": (x + 5, y - 4), "distM": 4.0, "source": "entrance", "ref": "e1", "attrs": {"entrcSe": "MED_CA"}}
        e = entry.build_entry(gather(entrances=[ent]), TABLE)
        self.assertEqual(e["entrance"]["rawDistM"], 4.0)
        self.assertIn("rawPoint", e["entrance"])


class SeventhStep(unittest.TestCase):
    def test_permit_gives_floors_approved_use_when_the_register_is_empty(self):
        pm = {"serial": "9", "kind": "신축", "name": "", "permit": "2019-01-01", "start": "2019-03-01", "approved": "2020-05-05", "footprint": 100.0, "total": 400.0,
              "use": "업무시설", "households": 0, "floors": 4}
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0, approved="", use=""), permit=pm), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"]), (4, "m"))
        self.assertEqual((e["approved"]["use"], e["approved"]["from"]), ("2020-05-05", "m"))
        self.assertEqual((e["use"]["use"], e["use"]["from"]), ("업무시설", "m"))

    def test_apartment_complex_name_and_dong_floors(self):
        apt = {"complex": "C1", "name_gov": "래미안", "name_ledger": "래미안청량리", "dongs": 3, "households": 300, "approved": "2010", "road": "x 1", "dongFloors": 25, "dongName": "101동"}
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0, use="공동주택", block="101동"), apartment=apt), TABLE)
        self.assertEqual((e["name"]["use"], e["name"]["from"]), ("래미안청량리", "a"))   # an apartment complex's name is kept although a home's name is not
        self.assertEqual((e["floors"]["use"], e["floors"]["from"]), (25, "a"))

    def test_solar_floors_come_after_the_neighbours_and_before_the_estimate(self):
        sol = {"x": 0, "y": 0, "floors": 7, "height": 22.0, "area": 90.0, "name": ""}
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), solar=sol), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["floors"]["state"]), (7, "l", "끝남"))

    def test_floors_of_the_digital_map_outline_only_when_nothing_else_exists(self):
        under = {"floors": 5, "id": "u1", "cover": .92}
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), ngiiUnder=under), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"], e["height"]["from"]), (5, "n", "F"))
        self.assertGreater(e["height"]["use"], 12)
        e = entry.build_entry(gather(props=props(floors=3, heightM=0.0), ngiiUnder=under), TABLE)
        self.assertEqual((e["floors"]["use"], e["floors"]["from"]), (3, "v"))
        e = entry.build_entry(gather(props=props(floors=0, heightM=0.0), ngiiUnder={**under, "floors": 0}), TABLE)
        self.assertEqual((e["floors"]["from"], e["height"]["from"]), ("x", "x"))

    def test_closed_ledger_name_is_the_last_name_source(self):
        e = entry.build_entry(gather(props=props(), closedNames=["옛 청량빌딩"]), TABLE)
        self.assertEqual((e["name"]["use"], e["name"]["from"]), ("옛 청량빌딩", "c"))
