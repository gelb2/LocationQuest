# 정본: [수집부터 장면까지](../../../design/TERRAIN-DATA-CANON.md#수집부터-장면까지)
"""Compile one source manifest into a validated, content-addressed scene."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

from acquire import encoded, get_input, publish
from brooks import find_brooks
from elevation import Elevation
from layers import base_layers, city_records, build_mobility, build_places, build_structures, build_vegetation, city_walls, official_layers, road_buffer
from projection import LocalFrame
from vector_sources import OsmRegion
from gwangjudaero import compile_frontage
from official_buildings import build_official
from street_layer import SOURCE as STREET_SOURCE, build_street
from land_cover import build_cover

PROJECT = Path(__file__).resolve().parents[2]
LAYER_NAMES = ("elevation", "surface", "mobility", "structures", "vegetation", "places", "street")
KEEP = 60  # metres around the region whose features open with it. The rest comes after the region shows.


def compile_layers(spec, inputs, sources, frame, level=None):
    """The layers of a region, or of a tile when `level` gives the city's level of wide water."""
    osm = list(OsmRegion(inputs["osm"], frame, spec.get("patchedWater")).features())
    official = official_layers(inputs, sources, frame) | city_records(inputs, frame)
    narrow, brooks = find_brooks(osm, inputs, official, frame) if "streams" in inputs else ((), ())
    river, water, surface = base_layers(osm, official, frame, narrow, brooks, check=level is None)
    # A city without contour lines (Seoul) takes its ground from the surface model, its buildings and crowns taken off.
    elevation = Elevation(inputs["elevation"], inputs.get("contours"), frame, river, spec["elevationPitch"], spec.get("elevationMargin", 0), level,
                          cover=inputs.get("land_cover"))
    surveyed_street = compile_frontage(inputs["road_edges"], frame, osm, road_buffer) if "road_edges" in inputs else None

    mobility = build_mobility(osm, official, frame, elevation, water, surveyed_street, spec.get("roadWidths", {}), river if "streams" in inputs else None,
                              spec.get("skipTunnels", False))
    # A city that paves its squares (Seoul's 광화문광장) lays footway paving over OpenStreetMap's squares and pedestrian areas.
    squares = [geom for _, geom, tags, _ in osm if geom.geom_type in ("Polygon", "MultiPolygon") and (tags.get("place") == "square" or tags.get("highway") == "pedestrian")] \
        if spec.get("pavedSquares") else []
    street = build_street(inputs["street_objects"], frame, elevation, water, river, mobility, squares,
                          osm=osm, official_bridges=official["bridges"])
    street["fences"] += city_walls(osm, frame)
    layers = {
        "elevation": {**elevation.document(), "cover": build_cover(inputs, frame)},
        "surface": surface,
        "mobility": mobility,
        "structures": build_structures(osm, frame, elevation, water),
        "vegetation": build_vegetation(official, frame.extent, elevation, water),
        "places": build_places(osm, official, spec, frame, elevation),
        "street": street,
    }
    if tuple(layers) != LAYER_NAMES:
        raise ValueError("The regional renderer contract increased without a declared layer")
    layers["structures"]["buildings"] = build_official(
        inputs["gis_buildings"], inputs["building_register"], layers["structures"]["buildings"], frame, elevation, water)
    counts = {}
    unique = set()
    for label in LAYER_NAMES[1:]:
        counts.update({name: len(features) for name, features in layers[label].items()})
        for name, features in layers[label].items():
            for item in features:
                source = STREET_SOURCE if (label, name) == ("street", "footbridges") else item["source"]
                if item["id"] in unique or source not in sources:
                    raise ValueError(f"Missing source or non-unique feature: {item['id']}")
                unique.add(item["id"])
    # A tile of fields or woods may have no street.
    if level is None and min(counts[name] for name in ("roads", "buildings", "roadSurfaces", "landmarks")) < 1:
        raise ValueError("A required visual layer has no features")

    for label in LAYER_NAMES[1:]:
        for name, items in layers[label].items():
            layers[label][name] = [{key: value for key, value in item.items() if value is not None} for item in items]
    return layers


def compile_scene(catalog, cache, fetch):
    spec = json.loads(catalog.read_text())
    sources = spec["sources"]
    inputs = {
        key: get_input(source, catalog.parent, cache, fetch=fetch)
        for key, source in sources.items()
    }
    frame = LocalFrame(spec)
    layers = compile_layers(spec, inputs, sources, frame)
    layers, ring = split_ring(layers, frame) if spec.get("reachM") else (layers, None)
    counts = {name: len(features) for label in LAYER_NAMES[1:] for name, features in layers[label].items()}
    contents = {name: encoded({"schemaVersion": 1, "layer": name, "data": data}) for name, data in layers.items()}
    checks = {name: sha256(data).hexdigest() for name, data in contents.items()}
    release = sha256(encoded({"catalog": spec, "layers": checks})).hexdigest()
    files = {name: f"{name}-{checks[name][:12]}.json" for name in LAYER_NAMES}
    manifest = {
        "schemaVersion": 1, "id": spec["id"], "revision": release,
        "projection": spec["projection"], "originWgs84": spec["origin"], "bboxWgs84": spec["bbox"],
        "bounds": [round(value, 2) for value in frame.extent.bounds], "focus": [round(value, 2) for value in frame.focus.bounds],
        "axes": {"x": "east", "y": "up", "z": "south"}, "units": "m",
        "layers": {
            name: {"file": files[name], "sha256": checks[name], "bytes": len(contents[name])} for name in LAYER_NAMES
        },
        "sources": sources, "counts": counts,
    }
    return manifest, {"manifest.json": encoded(manifest), **{files[name]: contents[name] for name in LAYER_NAMES}}, ring and ring_files(spec, ring, release)


def split_ring(layers, frame):
    """What lies past the fixtures around the region goes to a second set of files that the map fetches after it opens."""
    west, north, east, south = frame.focus.bounds
    west, north, east, south = west - KEEP, north - KEEP, east + KEEP, south + KEEP
    def near(item):
        points = item.get("ring") or [item["point"]]
        return min(x for x, _ in points) < east and max(x for x, _ in points) > west and min(z for _, z in points) < south and max(z for _, z in points) > north
    core = {label: data if label in ("elevation", "places") else {name: [item for item in items if near(item)] for name, items in data.items()} for label, data in layers.items()}
    ring = {label: {name: [item for item in items if not near(item)] for name, items in data.items()} for label, data in layers.items() if label not in ("elevation", "places")}
    return core, ring


def ring_files(spec, ring, release):
    contents = {name: encoded({"schemaVersion": 1, "layer": name, "data": data}) for name, data in ring.items()}
    files = {name: f"{name}-{sha256(data).hexdigest()[:12]}.json" for name, data in contents.items()}
    manifest = {"schemaVersion": 1, "id": spec["id"], "scene": release,
                "layers": {name: {"file": files[name], "sha256": sha256(contents[name]).hexdigest(), "bytes": len(contents[name])} for name in contents},
                "counts": {name: len(features) for data in ring.values() for name, features in data.items()}}
    return {"manifest.json": encoded(manifest), **{files[name]: contents[name] for name in contents}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, default=PROJECT / "geodata/gyeongan.json")
    parser.add_argument("--cache", type=Path, default=PROJECT / ".terrain-cache")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--fetch", action="store_true")
    args = parser.parse_args()
    manifest, files, ring = compile_scene(args.catalog, args.cache, args.fetch)
    publish(args.output, files)
    if ring:
        publish(args.output.with_name(args.output.name + "-ring"), ring)
    print(json.dumps({"revision": manifest["revision"], "counts": manifest["counts"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
