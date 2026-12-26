import unittest
from unittest.mock import patch

from shapely.geometry import Polygon, box

from facts import parcels


class CandidateParcel(unittest.TestCase):
    def test_candidate_must_be_on_the_parcel(self):
        outline = box(1, 1, 5, 5)
        with patch.object(parcels, "boundary", return_value=(box(0, 0, 8, 8), (0, 9))):
            proof = parcels.check("p", outline)
            self.assertTrue(proof["ok"])
            self.assertEqual(proof["rows"], [0, 9])
            other = parcels.check("p", box(30.12, 1, 40, 5))
            self.assertFalse(other["ok"])
            self.assertEqual((other["distanceM"], other["share"]), (22.12, 0))
            self.assertFalse(parcels.check("p", box(8, 0, 15, 4))["ok"])
            self.assertFalse(parcels.check("p", box(7, 0, 16, 4))["ok"])
        with patch.object(parcels, "boundary", return_value=(None, ())):
            self.assertEqual(parcels.check("p", outline)["reason"], "no_parcel_boundary")
        with patch.object(parcels, "boundary", return_value=(Polygon(box(0, 0, 8, 8).exterior, [outline.exterior]), (1,))):
            self.assertFalse(parcels.check("p", box(2, 2, 4, 4))["ok"])

    def test_a_building_on_joined_lots_covers_its_main_parcel(self):
        with patch.object(parcels, "boundary", return_value=(box(0, 0, 8, 8), (3,))):
            wide = box(2, 0, 30, 8)  # 가운데 점은 옆 필지에 있고 대표 필지의 4분의 3을 덮는다
            self.assertFalse(parcels.check("p", wide)["ok"])
            self.assertEqual(parcels.check("p", wide, 2)["reason"], "on_joined_lots")
            self.assertFalse(parcels.check("p", box(7, 0, 30, 8), 2)["ok"])
