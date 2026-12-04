"""Cut the city's five-metre contour lines to one region and its surroundings."""
import argparse
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
from zipfile import ZipFile

from pyproj import Transformer
import shapefile
from shapely.geometry import box, mapping, shape
from shapely.ops import transform

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="광주시 등고선 ZIP")
    parser.add_argument("output", type=Path)
    parser.add_argument("--bbox", nargs=4, type=float, default=(127.2541, 37.4079, 127.2667, 37.4152))
    parser.add_argument("--margin", type=float, default=520, help="metres kept around the region")
    args = parser.parse_args()
    forward = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
    backward = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform
    region = box(*transform(forward, box(*args.bbox)).buffer(args.margin).bounds)
    features = []
    with ZipFile(args.archive) as archive:
        stem = next(name for name in archive.namelist() if name.endswith(".shp"))[:-4]
        reader = shapefile.Reader(encoding="cp949", **{part: io.BytesIO(archive.read(f"{stem}.{part}")) for part in ("shp", "shx", "dbf")})
        for row in reader.iterShapeRecords(bbox=region.bounds):
            line = shape(row.shape.__geo_interface__).intersection(region).simplify(.4)
            if not line.is_empty:
                line = transform(lambda x, y, z=None: tuple(round(value, 7) for value in backward(x, y)), line)
                features.append({"type": "Feature", "id": f"contour/{row.record.oid}",
                                 "properties": {"altitudeM": row.record["ELE_ALT"]}, "geometry": mapping(line)})
    packed = io.BytesIO()
    with gzip.GzipFile(fileobj=packed, mode="wb", mtime=0, filename="") as stream:
        stream.write(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")).encode())
    args.output.write_bytes(packed.getvalue())
    print(len(features), len(packed.getvalue()), sha256(packed.getvalue()).hexdigest())
