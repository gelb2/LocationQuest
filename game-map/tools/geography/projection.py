"""WGS84 to the local EPSG:5186 meter grid used by both renderers."""
import math

from pyproj import Transformer
from shapely.geometry import box
from shapely.ops import transform


def widened(bbox, reach):
    """A WGS84 box grown by `reach` metres on every side."""
    west, south, east, north = bbox
    lon, lat = reach / (111320 * math.cos(math.radians((south + north) / 2))), reach / 110940
    return [round(west - lon, 5), round(south - lat, 5), round(east + lon, 5), round(north + lat, 5)]


class LocalFrame:
    def __init__(self, spec):
        self.projected = spec["projection"]
        self.from_wgs = Transformer.from_crs("EPSG:4326", self.projected, always_xy=True)
        self.to_wgs = Transformer.from_crs(self.projected, "EPSG:4326", always_xy=True)
        if "tile" in spec:
            # A tile is a square of the city grid around its own middle. Its features are worked out `grow` metres past it.
            tile = spec["tile"]
            self.east, self.north = tile["center"]
            half, grow = tile["size"] / 2, tile["grow"]
            self.extent, self.focus = box(-half - grow, -half - grow, half + grow, half + grow), box(-half, -half, half, half)
            return
        self.east, self.north = self.from_wgs.transform(*spec["origin"])
        # The region is drawn the same way as far as the fog lets anything be seen from inside it.
        self.source_bounds = widened(spec["bbox"], spec.get("reachM", 0))
        self.extent = self.to_local(box(*self.source_bounds), "EPSG:4326")
        self.focus = self.to_local(box(*spec["bbox"]), "EPSG:4326")

    def to_local(self, geometry, crs):
        converter = Transformer.from_crs(crs, self.projected, always_xy=True)

        def converted(x, y, z=None):
            e, n = converter.transform(x, y)
            if hasattr(e, "__len__"):
                return ([v - self.east for v in e], [self.north - v for v in n])
            return e - self.east, self.north - n

        return transform(converted, geometry)

    def geo(self, x, z):
        return self.to_wgs.transform(self.east + x, self.north - z)
