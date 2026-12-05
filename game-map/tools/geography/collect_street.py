"""Reduce the city's street datasets to one region. Only shape, kind, name and size are kept."""
import csv
import io
from zipfile import ZipFile

from pyproj import Transformer
import shapefile
from shapely.geometry import box, mapping, shape
from shapely.ops import transform

# data.go.kr dataset → (feature kind, kept attributes)
DATASETS = {
    "15120688": ("road_surface", {"FTR_CDE": "code"}),
    "15120746": ("crosswalk", {}),
    "15120737": ("hump", {}),
    "15120728": ("parking", {"PRK_NAM": "name"}),
    "15101144": ("lamp", {"PLS_HIT": "heightM"}),
    "15120724": ("stop", {"STT_NAM": "name"}),
    "15036910": ("fence", {"WOL_HIT": "heightM"}),
    "15120742": ("alley_lamp", {}),
    "15036928": ("retaining_wall", {"MAX_HIT": "heightM"}),
    "15120686": ("garden_wall", {}),
    "15120858": ("revetment", {}),
    "15120863": ("revetment_low", {}),
    "15101132": ("sidewalk", {}),
    "15120850": ("weir", {}),
    "15120729": ("median", {"RGR_HIT": "heightM"}),
    "15120739": ("traffic_sign", {"AET_CDE": "code"}),
    "15120690": ("guide_sign", {"DPG_HIT": "heightM"}),
    "15120708": ("hydrant", {}),
    "15121143": ("power_box", {}),
    "15120820": ("utility_pole", {}),
}
# The paving dataset mixes carriageways and footways. The occupancy dataset mixes everything that stands on city ground.
ONLY = {"15101132": ("FTR_CDE", "AZ901"), "15120820": ("JYP_CDE", "JYP005")}
SIGNALS = "15091505"
# Ground that is seen from as far as anything is drawn: carriageways, footways, crossings, car parks, river banks and weirs.
GROUND = {"road_surface", "crosswalk", "parking", "sidewalk", "revetment", "revetment_low", "weir"}


def shapes(path, region, to_wgs):
    with ZipFile(path) as archive:
        stem = next(name for name in archive.namelist() if name.lower().endswith(".shp"))[:-4]
        members = {name.lower(): name for name in archive.namelist()}
        reader = shapefile.Reader(encoding="cp949", encodingErrors="replace", **{
            part: io.BytesIO(archive.read(members[f"{stem}.{part}".lower()])) for part in ("shp", "shx", "dbf")})
        for row in reader.iterShapeRecords(bbox=region.bounds):
            if row.shape.shapeType == shapefile.NULL:
                continue
            geometry = shape(row.shape.__geo_interface__)
            if geometry.intersects(region):
                yield row.record.oid, transform(to_wgs, geometry), row.record.as_dict()


def collect(folder, bbox, ground=True, fixtures=True):
    """Ground kinds, the small fixtures that stand on it, or both."""
    forward = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
    backward = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform
    region = transform(forward, box(*bbox))
    features = []
    for dataset, (kind, kept) in DATASETS.items():
        if not (ground if kind in GROUND else fixtures):
            continue
        for row, geometry, record in shapes(folder / f"{dataset}.bin", region, backward):
            if dataset in ONLY and record[ONLY[dataset][0]] != ONLY[dataset][1]:
                continue
            rounded = transform(lambda x, y, z=None: (round(x, 7), round(y, 7)), geometry)
            features.append({"type": "Feature", "id": f"{kind}/{row}", "properties": {
                "kind": kind, **{name: record[key] for key, name in kept.items() if record.get(key) not in (None, "", 0, 0.0)}},
                "geometry": mapping(rounded)})
    if not fixtures:
        return features
    with (folder / f"{SIGNALS}.bin").open(encoding="cp949", errors="replace", newline="") as stream:
        for index, row in enumerate(csv.DictReader(stream)):
            if row["경도"] and bbox[0] < float(row["경도"]) < bbox[2] and bbox[1] < float(row["위도"]) < bbox[3]:
                features.append({"type": "Feature", "id": f"signal/{index}", "properties": {"kind": "signal"}, "geometry": {
                    "type": "Point", "coordinates": [round(float(row["경도"]), 7), round(float(row["위도"]), 7)]}})
    return features
