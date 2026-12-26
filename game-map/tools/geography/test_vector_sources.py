# 정본: [한강 물가](../../../design/TERRAIN-DATA-CANON.md#한강-물가)
"""python3 -m unittest discover -s game-map/tools/geography -p 'test_*.py' (requirements.txt의 꾸러미가 있는 환경)"""
import contextlib
import gzip
import io
from pathlib import Path
import sys
import tempfile
import unittest

from shapely.affinity import scale
from shapely.geometry import box

sys.path.insert(0, str(Path(__file__).resolve().parent))
from vector_sources import OsmRegion  # noqa: E402


class Frame:
    """경위도 0.001을 100m로 보는 틀."""
    extent = box(0, 0, 1000, 1000)

    def to_local(self, geometry, _):
        return scale(geometry, 100000, 100000, origin=(0, 0))


def region(name, tags, size, whole, **options):
    """한 변이 size인 네모 관계. whole이 아니면 넷째 변이 파일에 없다."""
    corners = [(0, 0), (size, 0), (size, size), (0, size)]
    nodes = "".join(f'<node id="{i}" lon="{x}" lat="{y}"/>' for i, (x, y) in enumerate(corners))
    ways = "".join(f'<way id="{i}"><nd ref="{i}"/><nd ref="{(i + 1) % 4}"/></way>' for i in range(4 if whole else 3))
    text = f'<osm>{nodes}{ways}<relation id="7">' + "".join(f'<member type="way" ref="{i}" role="outer"/>' for i in range(4)) \
        + "".join(f'<tag k="{k}" v="{v}"/>' for k, v in {"type": "multipolygon", "name": name, **tags}.items()) + "</relation></osm>"
    path = Path(tempfile.mkdtemp()) / "tile.osm.gz"
    path.write_bytes(gzip.compress(text.encode()))
    return OsmRegion(path, Frame(), **options)


def read(source):
    said = io.StringIO()
    with contextlib.redirect_stderr(said):
        return [sid for sid, *_ in source.features()], said.getvalue()


class DroppedRelations(unittest.TestCase):
    def test_whole_relation_is_kept(self):
        self.assertEqual(read(region("한강", {"natural": "water"}, .005, True)), (["osm/relation/7"], ""))

    def test_wide_water_stops_the_build(self):
        with self.assertRaisesRegex(ValueError, "한강.*빠진 선 1개"):
            read(region("한강", {"natural": "water"}, .005, False))

    def test_wide_water_patched_later_is_said(self):
        found, said = read(region("한강", {"natural": "water"}, .005, False, patched={"7": "han_banks.py"}))
        self.assertEqual(found, [])
        self.assertIn("버린 관계 7 한강", said)

    def test_small_water_and_woods_are_said(self):
        for tags, size in (({"natural": "water"}, .001), ({"natural": "wood"}, .005)):
            source = region("숲", tags, size, False)
            found, said = read(source)
            self.assertEqual((found, source.dropped[0][3]), ([], 1))
            self.assertIn("빠진 선 1개", said)


if __name__ == "__main__":
    unittest.main()
