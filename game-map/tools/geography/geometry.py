"""Clip vector geometry and preserve polygon holes and multipart features."""
from shapely import make_valid
from shapely.geometry.polygon import orient
from shapely.ops import unary_union


def parts(geom, expected):
    if geom.is_empty:
        return
    if geom.geom_type == expected:
        yield geom
    elif hasattr(geom, "geoms"):
        for child in geom.geoms:
            yield from parts(child, expected)


def polygon_parts(geometry, extent, tolerance=0.35):
    clipped = make_valid(geometry).intersection(extent).simplify(tolerance, preserve_topology=True)
    return [orient(polygon, sign=1.0) for polygon in parts(clipped, "Polygon") if polygon.area >= 1]


def coordinates(sequence):
    return [[round(float(x), 2), round(float(z), 2)] for x, z, *_ in sequence]


def polygon_data(polygon):
    return (coordinates(polygon.exterior.coords), [coordinates(ring.coords) for ring in polygon.interiors])


def union_or_empty(values):
    return unary_union(values)
