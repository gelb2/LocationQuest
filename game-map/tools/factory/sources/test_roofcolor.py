"""Tests for the roof colour reader: the common colour, shadow and tree exclusion, the tile cast correction.

Run: python3 -m unittest game-map/tools/factory/sources/test_roofcolor.py   (the venv with numpy, Pillow, scipy)
"""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import roofcolor


class RoofColour(unittest.TestCase):
    def crop(self, colour, size=60):
        img = np.zeros((size, size, 3), np.uint8)
        img[:] = (30, 30, 30)
        img[10:50, 10:50] = colour
        mask = np.zeros((size, size), bool)
        mask[10:50, 10:50] = True
        return img, mask

    def test_blue_roof_keeps_its_saturation(self):
        img, mask = self.crop((40, 90, 160))
        m = roofcolor.measure(img, mask, (np.ones(3), np.zeros(3)))
        r, g, b = (int(m["dominant"]["hex"][i:i + 2], 16) for i in (1, 3, 5))
        self.assertTrue(b > r + 80 and abs(r - 40) < 8 and abs(b - 160) < 8, m["dominant"])
        self.assertTrue(m["usable"])

    def test_shadow_and_trees_are_left_out(self):
        img, mask = self.crop((150, 150, 150))
        img[10:30, 10:50] = (20, 20, 20)  # the upper half is in shadow
        m = roofcolor.measure(img, mask, (np.ones(3), np.zeros(3)))
        self.assertGreater(m["shadowFrac"], .4)
        self.assertEqual(m["dominant"]["hex"], "#969696")

    def test_cast_correction_makes_white_and_dark_neutral(self):
        gains = roofcolor.Gains.__new__(roofcolor.Gains)
        rng = np.random.default_rng(2)
        tile = np.zeros((256, 256, 3), np.float32)
        tile[:128] = (50, 62, 50)   # asphalt with a green cast
        tile[128:] = (215, 228, 215)  # white paint with a green cast
        tile += rng.normal(0, 2, tile.shape)
        tile = np.clip(tile, 0, 255).astype(np.uint8)

        class T:
            def get(self, x, y):
                return tile
        gains.tiles, gains.own, gains.cache = T(), {}, {}
        a, b = gains.at(0, 0)
        fixed_dark = np.array([50, 62, 50]) * a + b
        fixed_white = np.array([215, 228, 215]) * a + b
        self.assertLess(np.ptp(fixed_dark), 4)
        self.assertLess(np.ptp(fixed_white), 4)


if __name__ == "__main__":
    unittest.main()
