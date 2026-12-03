"""Merge supplemental public footprints while retaining each provider feature ID."""
from gzip import open as gzip_open
import json

from shapely import make_valid
from shapely.geometry import shape
from shapely.strtree import STRtree


def supplied_buildings(path, frame, primary):
    tree = STRtree(primary)
    with gzip_open(path, "rt", encoding="utf-8") as stream:
        document = json.load(stream)
    if document.get("type") != "FeatureCollection":
        raise ValueError("Expected a regional building FeatureCollection")
    for item in sorted(document["features"], key=lambda f: f["id"]):
        props = item.get("properties", {})
        if props.get("is_underground"):
            continue
        footprint = frame.to_local(make_valid(shape(item["geometry"])), "EPSG:4326").intersection(frame.extent)
        if footprint.is_empty or footprint.area < 8:
            continue
        overlaps = tree.query(footprint, predicate="intersects")
        if any(
            footprint.intersection(primary[index]).area / min(footprint.area, primary[index].area) >= 0.45
            for index in overlaps if primary[index].area > 0
        ):
            continue
        attributes = {
            "building": props.get("class") or "yes",
            "building:levels": str(props.get("num_floors") or ""),
            "height": str(props.get("height") or ""),
        }
        names = props.get("names") or {}
        origins = [
            {key: source.get(key) for key in ("dataset", "license", "record_id", "version")}
            for source in props.get("sources", [])
            if not source.get("property")
        ]
        yield f"building_coverage/{item['id']}", footprint, attributes | {"name": names.get("primary")}, props.get("version"), origins
