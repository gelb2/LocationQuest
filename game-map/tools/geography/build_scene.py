# 정본: [수집부터 장면까지](../../../design/TERRAIN-DATA-CANON.md#수집부터-장면까지)
"""Compile one source manifest into a validated, content-addressed scene."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

from acquire import encoded, get_input, publish
from brooks import find_brooks
from elevation import Elevation
from layers import base_layers, build_mobility, build_places, build_structures, build_vegetation, city_walls, official_layers, road_buffer
from projection import LocalFrame
from vector_sources import OsmRegion
from gwangjudaero import compile_frontage
from official_buildings import build_official
from street_layer import build_street
from surroundings import build_surroundings

PROJECT = Path(__file__).resolve().parents[2]
LAYER_NAMES = ("elevation", "surface", "mobility", "structures", "vegetation", "places", "street")


def compile_scene(catalog, cache, fetch):
    spec = json.loads(catalog.read_text())
    sources = spec["sources"]
    inputs = {
        key: get_input(source, catalog.parent, cache, fetch=fetch)
        for key, source in sources.items()
    }
    frame = LocalFrame(spec)
    osm = list(OsmRegion(inputs["osm"], frame).features())
    official = official_layers(inputs, sources, frame)
    narrow, brooks = find_brooks(osm, inputs, official, frame) if "streams" in inputs else ((), ())
    river, water, surface = base_layers(osm, official, frame, narrow, brooks)
    elevation = Elevation(inputs["elevation"], inputs["contours"], frame, river, spec["elevationPitch"], spec.get("elevationMargin", 0))
    surveyed_street = compile_frontage(inputs["road_edges"], frame, osm, road_buffer) if "road_edges" in inputs else None

    mobility = build_mobility(osm, official, frame, elevation, water, surveyed_street, spec.get("roadWidths", {}), river if "streams" in inputs else None)
    street = build_street(inputs["street_objects"], frame, elevation, water, river, mobility)
    street["fences"] += city_walls(osm, frame)
    layers = {
        "elevation": {**elevation.document(), "surroundings": build_surroundings(inputs, frame, elevation)},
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
        for features in layers[label].values():
            for item in features:
                if item["id"] in unique or item["source"] not in sources:
                    raise ValueError(f"Missing source or non-unique feature: {item['id']}")
                unique.add(item["id"])
    if min(counts[name] for name in ("roads", "buildings", "roadSurfaces", "landmarks")) < 1:
        raise ValueError("A required visual layer has no features")

    for label in LAYER_NAMES[1:]:
        for name, items in layers[label].items():
            layers[label][name] = [{key: value for key, value in item.items() if value is not None} for item in items]
    contents = {name: encoded({"schemaVersion": 1, "layer": name, "data": data}) for name, data in layers.items()}
    checks = {name: sha256(data).hexdigest() for name, data in contents.items()}
    release = sha256(encoded({"catalog": spec, "layers": checks})).hexdigest()
    files = {name: f"{name}-{checks[name][:12]}.json" for name in LAYER_NAMES}
    manifest = {
        "schemaVersion": 1, "id": spec["id"], "revision": release,
        "projection": spec["projection"], "originWgs84": spec["origin"], "bboxWgs84": spec["bbox"],
        "bounds": [round(value, 2) for value in frame.extent.bounds],
        "axes": {"x": "east", "y": "up", "z": "south"}, "units": "m",
        "layers": {
            name: {"file": files[name], "sha256": checks[name], "bytes": len(contents[name])} for name in LAYER_NAMES
        },
        "sources": sources, "counts": counts,
    }
    return manifest, {"manifest.json": encoded(manifest), **{files[name]: contents[name] for name in LAYER_NAMES}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, default=PROJECT / "geodata/gyeongan.json")
    parser.add_argument("--cache", type=Path, default=PROJECT / ".terrain-cache")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--fetch", action="store_true")
    args = parser.parse_args()
    manifest, files = compile_scene(args.catalog, args.cache, args.fetch)
    publish(args.output, files)
    print(json.dumps({"revision": manifest["revision"], "counts": manifest["counts"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
