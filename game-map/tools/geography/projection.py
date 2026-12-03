"""WGS84 to the local EPSG:5186 meter grid used by both renderers."""
from pyproj import Transformer
from shapely.geometry import box
from shapely.ops import transform


class LocalFrame:
    def __init__(self, spec):
        self.projected = spec["projection"]
        self.from_wgs = Transformer.from_crs("EPSG:4326", self.projected, always_xy=True)
        self.to_wgs = Transformer.from_crs(self.projected, "EPSG:4326", always_xy=True)
        self.east, self.north = self.from_wgs.transform(*spec["origin"])
        self.source_bounds = spec["bbox"]
        self.extent = self.to_local(box(*self.source_bounds), "EPSG:4326")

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
