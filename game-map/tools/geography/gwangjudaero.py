"""Convert reviewed city boundary rows into a local street section."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

from pyproj import CRS
import shapefile
from shapely.geometry import LineString, Polygon, box

from acquire import encoded
from geometry import coordinates

SHP_HASH = "c451794ab053099744c6ecbc0492eb313902b123f70967b7ff162c1017cad774"
ROAD = "osm/way/278682543"
TERMINAL = "osm/way/280058713"
ROWS = (2149, 988, 2806, 4452)
START, END = 179.4, 304
TRANSITION = 12


def extract(shp):
    if sha256(shp.read_bytes()).hexdigest() != SHP_HASH:
        raise ValueError("RDL_RBLN_LS: source SHP differs from the reviewed edition")
    if CRS.from_wkt(shp.with_suffix(".prj").read_text()).to_epsg() != 5186:
        raise ValueError("RDL_RBLN_LS: unexpected CRS")
    with shapefile.Reader(str(shp)) as reader:
        return {"crs": "EPSG:5186", "sourceSha256": SHP_HASH,
                "rows": {str(row): reader.shape(row).points for row in ROWS}}


def section(geometry, z):
    cut = geometry.intersection(LineString([(-90, z), (120, z)]))
    if cut.is_empty:
        raise ValueError(f"Gwangjudaero boundary absent at station {z}")
    left, _, right, _ = cut.bounds
    return left, right


def strip(west, east):
    shape = Polygon([*east, *reversed(west)])
    if not shape.is_valid or shape.area < 1:
        raise ValueError("Gwangjudaero strip does not form a valid polygon")
    return shape


def compile_frontage(path, frame, osm, road_buffer):
    snapshot = json.loads(path.read_text())
    if snapshot["crs"] != frame.projected or snapshot["sourceSha256"] != SHP_HASH:
        raise ValueError("Gwangjudaero boundary provenance does not match")
    boundaries = [frame.to_local(LineString(snapshot["rows"][str(row)]), frame.projected) for row in ROWS]
    road = next(item for item in osm if item[0] == ROAD and item[1].geom_type == "LineString")
    terminal = next(item[1] for item in osm if item[0] == TERMINAL and item[1].geom_type == "Polygon")
    old_road = road_buffer(road[1], road[2]["highway"])
    stations = {START, END, START + TRANSITION, END - TRANSITION, 240, 263, 289}
    stations.update(range(180, 304, 3))
    stations.update(z for line in [*boundaries, road[1], terminal.exterior] for _, z in line.coords if START < z < END)

    west_side, west_curb, east_curb, east_side, terminal_edge = [], [], [], [], []
    for z in sorted(stations):
        measured = [section(line, z) for line in boundaries]
        if any(right - left > .01 for left, right in measured):
            raise ValueError(f"Gwangjudaero has several crossings of one boundary at {z}")
        outer_left, inner_left, inner_right, outer_right = [left for left, _ in measured]
        if not outer_left < inner_left < inner_right < outer_right:
            raise ValueError(f"Gwangjudaero boundary order differs at {z}")
        span = min((z - START) / TRANSITION, (END - z) / TRANSITION, 1)
        blend = span * span * (3 - 2 * span)
        old_left, old_right = section(old_road, z)
        left = old_left + blend * (inner_left - old_left)
        right = old_right + blend * (inner_right - old_right)
        west_curb.append((left, z))
        east_curb.append((right, z))
        west_side.append((left - max(.2, blend) * (inner_left - outer_left), z))
        east_side.append((right + max(.2, blend) * (outer_right - inner_right), z))
        terminal_edge.append((section(terminal, z)[0], z))

    lane_count = int(road[2]["lanes"])
    lane_stations = [(left, right, z) for (left, z), (right, _) in zip(west_curb, east_curb)
                     if START + TRANSITION <= z <= END - TRANSITION]

    def across(fraction, shift=0, low=START, high=END):
        return coordinates((left + fraction * (right - left) + shift, z)
                           for left, right, z in lane_stations if low <= z <= high)

    paint = [{"type": "separator", "points": across(lane / lane_count)}
             for lane in range(1, lane_count) if 2 * lane != lane_count]
    paint.extend({"type": "median", "points": across(.5, offset)} for offset in (-.17, .17))
    mid = next(right - left for (left, z), (right, _) in zip(west_curb, east_curb) if z == 240)
    road_fields = {"widthM": round(mid, 2), "laneCount": lane_count, "markings": paint,
                   "divider": across(.5, low=263, high=289), "boundaryRows": [988, 2806]}
    shapes = [
        ("carriageway", strip(west_curb, east_curb), road_fields),
        ("west_sidewalk", strip(west_side, west_curb), {"boundaryRows": [2149, 988]}),
        ("east_sidewalk", strip(east_curb, east_side), {"boundaryRows": [2806, 4452]}),
        ("terminal_paving", strip(east_side, terminal_edge), {"boundaryRows": [4452], "buildingRef": TERMINAL}),
    ]
    x_min, _, x_max, _ = frame.extent.bounds
    return ROAD, box(x_min, START, x_max, END), shapes


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Extract the reviewed road boundary rows from the source SHP")
    parser.add_argument("shapefile", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with args.output.open("xb") as out:
        out.write(encoded(extract(args.shapefile)))
