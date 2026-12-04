"""Compile one source manifest into a validated, content-addressed scene."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

from acquire import encoded, get_input, publish
from elevation import Elevation
from building_source import supplied_buildings
from layers import base_layers, build_mobility, build_places, build_structures, build_vegetation, official_layers, road_buffer
from projection import LocalFrame
from vector_sources import OsmRegion
from gwangjudaero import compile_frontage
from register_buildings import apply_register
from street_layer import build_street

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
    water, surface = base_layers(osm, official, frame)
    elevation = Elevation(inputs["elevation"], frame, water, spec["elevationPitch"], spec.get("elevationMargin", 0))
    osm_footprints = [
        geom for _, geom, tags, _ in osm if tags.get("building", "no") not in ("no", "construction")
        and geom.geom_type in ("Polygon", "MultiPolygon")
    ]
    supplemental = list(supplied_buildings(inputs["building_coverage"], frame, osm_footprints))
    surveyed_street = compile_frontage(inputs["road_edges"], frame, osm, road_buffer) if "road_edges" in inputs else None

    layers = {
        "elevation": elevation.document(),
        "surface": surface,
        "mobility": build_mobility(osm, official, frame, elevation, water, surveyed_street),
        "structures": build_structures(osm, supplemental, frame, elevation, water),
        "vegetation": build_vegetation(official, frame.extent, elevation, water),
        "places": build_places(osm, official, spec, frame, elevation),
    }
    layers["street"] = build_street(inputs["street_objects"], frame, elevation, water, layers["mobility"])
    if tuple(layers) != LAYER_NAMES:
        raise ValueError("The regional renderer contract increased without a declared layer")
    if "building_register" in inputs:
        layers["structures"]["buildings"] = apply_register(
            layers["structures"]["buildings"], inputs["building_register"], frame, elevation, water, layers["mobility"]["roads"])
    counts = {}
    unique = set()
    for label in LAYER_NAMES[1:]:
        counts.update({name: len(features) for name, features in layers[label].items()})
        for features in layers[label].values():
            for item in features:
                if item["id"] in unique or item["source"] not in sources:
                    raise ValueError(f"Missing source or non-unique feature: {item['id']}")
                unique.add(item["id"])
    if min(counts[name] for name in ("water", "green", "roads",
                                      "bridges", "buildings", "trees", "landmarks")) < 1:
        raise ValueError("A required visual layer has no features")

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
