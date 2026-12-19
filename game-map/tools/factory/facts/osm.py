"""OpenStreetMap 서울 (Geofabrik 2026-12-11 추출): building outlines with their tags, building parts, entrances, named places."""
import numpy as np
import osmium
import shapely
from pyproj import Transformer

from . import shards
from .paths import OSM

TO_GRID = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True)
BUILDINGS, PARTS, ENTRANCES, PLACES = "osm-buildings", "osm-parts", "osm-entrances", "osm-places"
SITE_LANDUSE = {"residential", "commercial", "retail", "industrial", "institutional", "construction", "education", "religious"}
PLACE_KEYS = ("amenity", "shop", "tourism", "historic", "leisure", "office", "railway", "public_transport", "man_made", "craft")
DROP = {"source", "created_by", "note", "fixme", "FIXME"}


def grid_geometry(geometry):
    return shapely.transform(geometry, lambda c: np.column_stack(TO_GRID.transform(c[:, 0], c[:, 1])))


def polygon_parts(geometry):
    geoms = geometry.geoms if geometry.geom_type == "MultiPolygon" else [geometry]
    return [[np.round(np.array(g.exterior.coords), 2).tolist(), [np.round(np.array(h.coords), 2).tolist() for h in g.interiors]]
            for g in geoms if g.geom_type == "Polygon" and not g.is_empty]


def cut():
    factory = osmium.geom.WKBFactory()
    spills = {name: shards.Spill(name) for name in (BUILDINGS, PARTS, ENTRANCES, PLACES)}
    counts = dict.fromkeys(spills, 0)
    for obj in osmium.FileProcessor(str(OSM)).with_locations().with_areas():
        tags = {t.k: t.v for t in obj.tags if t.k not in DROP}
        if obj.is_node():
            if not tags:
                continue
            x, y = TO_GRID.transform(obj.location.lon, obj.location.lat)
            if "entrance" in tags or tags.get("railway") == "subway_entrance":
                spills[ENTRANCES].add(x, y, x, y, {"id": f"osm/node/{obj.id}", "t": tags, "x": round(x, 2), "y": round(y, 2)})
                counts[ENTRANCES] += 1
            elif tags.get("name") and any(k in tags for k in PLACE_KEYS):
                spills[PLACES].add(x, y, x, y, {"id": f"osm/node/{obj.id}", "t": tags, "x": round(x, 2), "y": round(y, 2)})
                counts[PLACES] += 1
        elif obj.is_area():
            building, part = "building" in tags, "building:part" in tags
            named_place = bool(tags.get("name")) and (any(k in tags for k in PLACE_KEYS) or tags.get("landuse") in SITE_LANDUSE or tags.get("type") == "site")
            if not (building or part or named_place):
                continue
            try:
                geometry = shapely.from_wkb(factory.create_multipolygon(obj))
            except RuntimeError:
                continue
            geometry = grid_geometry(geometry)
            if geometry.is_empty:
                continue
            ident = f"osm/{'way' if obj.from_way() else 'relation'}/{obj.orig_id()}"
            west, south, east, north = geometry.bounds
            if building:
                name = BUILDINGS
            elif part:
                name = PARTS
            else:
                point = geometry.representative_point()
                item = {"id": ident, "t": tags, "x": round(point.x, 2), "y": round(point.y, 2), "area": True}
                if geometry.area < 2_000_000:
                    item["p"] = polygon_parts(geometry)
                spills[PLACES].add(west, south, east, north, item)
                counts[PLACES] += 1
                continue
            spills[name].add(west, south, east, north, {"id": ident, "t": tags, "p": polygon_parts(geometry)})
            counts[name] += 1
    for spill in spills.values():
        spill.close()
    return counts


def load(name, tile):
    return shards.read(name, tile)
