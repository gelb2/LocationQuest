"""Tests for the roof reader: tile pixel conversion, register roof labels, features of a synthetic roof.

Run: python3 -m unittest game-map/tools/factory/sources/test_roofs.py   (the venv with numpy, Pillow, scipy, scikit-learn)
"""
import math
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import roofs


class Roofs(unittest.TestCase):
    def test_label_of_register_roofs(self):
        self.assertEqual(roofs.label_of({"지붕코드명": "(철근)콘크리트", "기타지붕명": "평스라브"}), "평지붕")
        self.assertEqual(roofs.label_of({"지붕코드명": "기와", "기타지붕명": "세멘와즙"}), "기와")
        self.assertEqual(roofs.label_of({"지붕코드명": "슬레이트", "기타지붕명": "스레트즙"}), "슬레이트")
        self.assertEqual(roofs.label_of({"지붕코드명": "기타지붕", "기타지붕명": "샌드위치판넬"}), "금속")
        self.assertIsNone(roofs.label_of({"지붕코드명": "기타지붕", "기타지붕명": "초즙"}))

    def test_pixels_of_a_known_point(self):
        class Id:
            def transform(self, x, y):
                return x, y
        px, py = roofs.to_pixels([[127.045007, 37.58012]], Id())
        self.assertEqual((int(px[0] // 256), int(py[0] // 256)), (447166, 203006))

    def test_clay_colour_and_texture_separate_from_gray_flat(self):
        rng = np.random.default_rng(1)
        h = w = 40
        flat = np.full((h, w, 3), 150, np.uint8) + rng.integers(0, 4, (h, w, 3), dtype=np.uint8)
        tile = np.zeros((h, w, 3), np.uint8)
        for y in range(h):
            tile[y, :] = (150, 80, 60) if (y // 3) % 2 else (110, 55, 40)
        mask = np.ones((h, w), bool)
        a, b = roofs.features(flat, mask, 100), roofs.features(tile, mask, 100)
        i = roofs.NAMES.index
        self.assertGreater(b[i("clayFrac")], a[i("clayFrac")])
        self.assertGreater(b[i("grad")], a[i("grad")])
        self.assertGreater(a[i("grayFrac")], b[i("grayFrac")])


if __name__ == "__main__":
    unittest.main()
