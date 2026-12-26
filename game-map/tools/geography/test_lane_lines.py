# 정본: [이면도로의 선](../../../design/TERRAIN-DATA-CANON.md#이면도로의-선)
"""python3 -m unittest discover -s game-map/tools/geography -p 'test_*.py' (requirements.txt의 꾸러미와 pyproj, pyshp가 있는 환경)"""
import math
from pathlib import Path
import sys
import unittest

from shapely.geometry import LineString, box

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lane_lines  # noqa: E402


def ground(mids, houses=(), face=(), paved=None, half=480):
    """화면의 포장은 따로 주지 않으면 도로면과 같다."""
    return lane_lines.Ground(face, [LineString(m) for m in mids], houses, face if paved is None else paved, half)


def relay(made, lines):
    before, after, _, _ = lane_lines.relay_lines(made, lines, lambda p: False)
    return before, after


def jumps(line):
    """가로로 그은 원래 선에서, 옮긴 이웃한 점이 옆으로 8m 넘게 벌어진 자리."""
    return sum(abs(q[1] - p[1]) > 8 and abs(q[1] - p[1]) > abs(q[0] - p[0]) for p, q in zip(line, line[1:]))


def crossed(made, lines):
    return set().union(*[made.crossed(line) for line in lines])


def road(identity, line, width=6, **more):
    ring = [list(p) for p in LineString(line).buffer(width / 2, cap_style="flat").exterior.coords]
    return {"id": identity, "source": "osm", "sourceId": identity.split(":")[0], "role": "residential", "widthM": width, "ring": ring, "holes": [],
            "point": list(line[0]), "centerlines": [[list(p) for p in line]], **more}


class Relay(unittest.TestCase):
    def test_moves_a_stretch_onto_the_surveyed_line(self):
        made = ground([[(-20, 6), (120, 6)]])
        _, after = relay(made, [[(0, 0), (100, 0)]])
        self.assertLess(max(abs(z - 6) for _, z in after[0]), .5)

    def test_a_junction_moves_once(self):
        made = ground([[(-20, 6), (120, 6)], [(58, -20), (58, 120)]])
        _, after = relay(made, [[(0, 0), (50, 0), (100, 0)], [(50, 0), (50, 100)]])
        end = after[1][0]
        self.assertLess(min(math.dist(end, p) for p in after[0]), 1)

    def test_no_neighbouring_points_part_by_more_than_eight_metres(self):
        # 실측 길이 토막의 절반에만 있고 11m 떨어져 있다.
        made = ground([[(-5, 11), (51, 11)]])
        _, after = relay(made, [[(x, 0) for x in range(0, 101, 2)]])
        self.assertEqual(jumps(after[0]), 0)

    def test_takes_no_new_house(self):
        made = ground([[(-20, 9), (120, 9)]], houses=[box(38.5, 3, 47.5, 11)])
        before, after = relay(made, [[(0, 0), (100, 0)]])
        self.assertEqual(crossed(made, after) - crossed(made, before), set())
        self.assertEqual(jumps(after[0]), 0)

    def test_leaves_a_house_for_the_surveyed_line_on_the_road_surface(self):
        made = ground([[(-20, 6), (120, 6)]], houses=[box(40, -2, 50, 2)], face=[box(-20, -1, 120, 9)])
        before, after = relay(made, [[(0, 0), (100, 0)]])
        self.assertEqual(len(crossed(made, before)), 1)
        self.assertEqual(crossed(made, after), set())

    def test_two_tiles_meet_at_the_same_place(self):
        west = ground([[(400, 7), (560, 7)]])
        east = ground([[(-560, 7), (-400, 7)]])
        _, a = relay(west, [[(420, 0), (480, 0)]])
        _, b = relay(east, [[(-480, 0), (-420, 0)]])
        self.assertLess(math.dist((a[0][-1][0] - 960, a[0][-1][1]), b[0][0]), 1)
        self.assertLess(abs(a[0][-1][1] - 7), .5)

    def test_keeps_the_line_and_a_band_where_nothing_is_surveyed(self):
        house = box(40, -1, 46, 8)
        made = ground([], houses=[house])
        rows, result = lane_lines.relay("0_0", [road("osm/way/1:0", [(0, 0), (100, 0)])], made)
        self.assertEqual([p for row in rows for line in row["centerlines"] for p in line], [[0, 0], [100, 0]])
        self.assertFalse(any(row.get("recorded") for row in rows))
        band = [lane_lines.poly(row) for row in rows]
        self.assertAlmostEqual(sum(p.intersection(house).area for p in band), 0, delta=.1)
        self.assertGreater(sum(p.area for p in band), 500)
        self.assertEqual(result["count"]["건물 밖에서 칠 없는 8m 구간"], 0)
        self.assertEqual({row["widthM"] for row in rows}, {6})

    def test_a_loop_is_painted_where_it_is_bare(self):
        # 고리의 시작점은 포장 밖에 있고, 먼 쪽만 도로면 위에 있다.
        loop = [(0, 0), (30, 0), (30, 100), (0, 100), (0, 0)]
        made = ground([], face=[box(-5, 20, 35, 105)])
        rows, result = lane_lines.relay("0_0", [road("osm/way/1:0", loop)], made)
        self.assertEqual(result["count"]["건물 밖에서 칠 없는 8m 구간"], 0)
        self.assertLess(sum(lane_lines.poly(row).area for row in rows), 6 * 90)

    def test_a_road_on_the_surface_gets_no_band_and_loses_only_paint_outside_it(self):
        made = ground([], face=[box(-10, -3, 60, 3)])
        marks = [{"type": "solid", "points": [[0, 1], [50, 1]]}, {"type": "solid", "points": [[0, 20], [50, 20]]}]
        rows, _ = lane_lines.relay("0_0", [road("osm/way/1:0", [(0, 0), (50, 0)], markings=marks)], made)
        self.assertTrue(rows[0]["recorded"])
        self.assertEqual(rows[0]["markings"], marks[:1])

    def test_a_short_break_between_two_bands_is_painted_over(self):
        # 가운데 12m 는 길의 한쪽 1m 만 포장이 받친다. 선만 보면 포장 위라 띠가 두 토막이 된다.
        made = ground([], face=[], paved=[box(44, 0, 56, 1)])
        rows, _ = lane_lines.relay("0_0", [road("osm/way/1:0", [(0, 0), (100, 0)])], made)
        self.assertEqual(len(rows), 1)
        self.assertAlmostEqual(lane_lines.poly(rows[0]).area, 600, delta=15)

    def test_a_break_the_surface_carries_stays_open(self):
        for paved in ([box(44, -3, 56, 3)], [box(30, 0, 70, 1)]):  # 너비를 다 받치는 12m, 24m보다 긴 40m
            rows, _ = lane_lines.relay("0_0", [road("osm/way/1:0", [(0, 0), (100, 0)])], ground([], face=[], paved=paved))
            self.assertEqual(len(rows), 2)

    def test_a_scrap_behind_a_house_is_not_painted(self):
        # 길 한가운데 선 집 뒤로 폭 1m, 길이 10m 가 남는다. 길의 선은 그 자투리를 지나지 않는다.
        made = ground([], houses=[box(40, -5, 42, 5), box(40, -5, 50, 2), box(48, -5, 50, 5)])
        rows, _ = lane_lines.relay("0_0", [road("osm/way/1:0", [(0, 0), (100, 0)])], made)
        self.assertEqual(len(rows), 2)
        self.assertGreater(min(lane_lines.poly(row).area for row in rows), 200)

    def test_a_second_run_changes_nothing(self):
        made = ground([[(-20, 6), (120, 6)]])
        rows, _ = lane_lines.relay("0_0", [road("osm/way/1:0", [(0, 0), (100, 0)])], made)
        again, result = lane_lines.relay("0_0", rows, made)
        self.assertIsNone(result)
        self.assertEqual(again, rows)


if __name__ == "__main__":
    unittest.main()
