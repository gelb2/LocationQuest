"""Cut the city's five-metre contour lines to one region and its surroundings."""
from pyproj import Transformer
from shapely.geometry import box, mapping, shape
from shapely.ops import transform

from zipped import zipped_reader

MARGIN = 520  # metres kept around the region
forward = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
backward = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform


def contour_lines(archive, bbox):
    region = box(*transform(forward, box(*bbox)).buffer(MARGIN).bounds)
    features = []
    for row in zipped_reader(archive, encoding="cp949").iterShapeRecords(bbox=region.bounds):
        line = shape(row.shape.__geo_interface__).intersection(region).simplify(.4)
        if not line.is_empty:
            line = transform(lambda x, y, z=None: tuple(round(value, 7) for value in backward(x, y)), line)
            features.append({"type": "Feature", "id": f"contour/{row.record.oid}",
                             "properties": {"altitudeM": row.record["ELE_ALT"]}, "geometry": mapping(line)})
    return features
