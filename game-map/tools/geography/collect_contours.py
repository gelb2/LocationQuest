"""Cut the city's five-metre contour lines to one region and its surroundings."""
import io
from zipfile import ZipFile

from pyproj import Transformer
import shapefile
from shapely.geometry import box, mapping, shape
from shapely.ops import transform

MARGIN = 520  # metres kept around the region
forward = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
backward = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform


def contour_lines(archive, bbox):
    region = box(*transform(forward, box(*bbox)).buffer(MARGIN).bounds)
    features = []
    with ZipFile(archive) as packed:
        stem = next(name for name in packed.namelist() if name.endswith(".shp"))[:-4]
        reader = shapefile.Reader(encoding="cp949", **{part: io.BytesIO(packed.read(f"{stem}.{part}")) for part in ("shp", "shx", "dbf")})
        for row in reader.iterShapeRecords(bbox=region.bounds):
            line = shape(row.shape.__geo_interface__).intersection(region).simplify(.4)
            if not line.is_empty:
                line = transform(lambda x, y, z=None: tuple(round(value, 7) for value in backward(x, y)), line)
                features.append({"type": "Feature", "id": f"contour/{row.record.oid}",
                                 "properties": {"altitudeM": row.record["ELE_ALT"]}, "geometry": mapping(line)})
    return features
