"""The city and hills around the region, reduced to what can be told apart from a distance."""
from gzip import open as gzip_open
import json
import math

import numpy as np
import rasterio
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter
from shapely import make_valid
from shapely.geometry import box, shape

from geometry import parts

NEAR, FAR = (2400, 60), (6400, 160)  # half width of each height grid and its spacing, in metres


def features(path):
    with gzip_open(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)["features"]


def rings(geometry):
    return [[[[round(x), round(z)] for x, z in ring.coords] for ring in (polygon.exterior, *polygon.interiors)]
            for polygon in parts(geometry, "Polygon") if polygon.area > 60]


def grid(reach, pitch):
    count = reach * 2 // pitch + 1
    return {"origin": [-reach, -reach], "pitch": pitch, "cols": count, "rows": count}


def positions(area):
    (x, z), pitch = area["origin"], area["pitch"]
    return np.array([(x + col * pitch, z + row * pitch) for row in range(area["rows"]) for col in range(area["cols"])], float)


def land_cover(item, frame, reach, pitch):
    """Resamples the satellite classes onto the local grid. One digit per cell."""
    source, area = item["properties"], grid(reach, pitch)
    cells = []
    for x, z in positions(area):
        lon, lat = frame.geo(x, z)
        col, row = int((lon - source["west"]) / source["step"]), int((source["north"] - lat) / source["step"])
        col, row = min(source["cols"] - 1, max(0, col)), min(source["rows"] - 1, max(0, row))
        cells.append(source["cells"][row * source["cols"] + col])
    return {**area, "cells": "".join(cells)}


def build_surroundings(inputs, frame, elevation):
    city, outlines, covers = (features(inputs[name]) for name in ("surroundings", "far_buildings", "land_cover"))
    with rasterio.open(inputs["elevation"]) as dataset:
        surface, pixel = dataset.read(1, masked=True), ~dataset.transform
    satellite = lambda x, z: elevation.sample(surface, pixel, *frame.geo(x, z))

    points, levels = [], []
    for item in city:
        if item["properties"]["kind"] != "contour":
            continue
        for line in parts(frame.to_local(shape(item["geometry"]), "EPSG:4326"), "LineString"):
            for x, z in line.segmentize(60).coords if line.length else ():
                points.append((x, z))
                levels.append(item["properties"]["altitudeM"])
    bare = LinearNDInterpolator(points, levels)
    near, far = grid(*NEAR), grid(*FAR)
    for area in (near, far):
        spots = positions(area)
        heights = np.array([satellite(x, z) for x, z in spots])
        if area is near:
            # Contours describe the ground itself. The satellite surface fills the corners they do not reach.
            ground = bare(spots)
            heights = np.where(np.isnan(ground), heights, ground)
        heights = gaussian_filter(heights.reshape(area["rows"], area["cols"]), .6, mode="nearest").ravel()
        area["heights"] = [round(float(value - elevation.datum), 1) for value in heights]

    shown = box(*frame.extent.bounds)
    streets = []
    for item in city:
        if item["properties"]["kind"] == "street":
            streets += rings(frame.to_local(shape(item["geometry"]), "EPSG:4326").difference(shown.buffer(-3)))
    boxes, rivers = [], []
    for item in outlines:
        outline = make_valid(frame.to_local(shape(item["geometry"]), "EPSG:4326"))
        if item["properties"]["kind"] == "water":
            rivers += rings(outline.difference(shown.buffer(-1)))
            continue
        if shown.buffer(3).contains(outline.centroid):
            continue
        ring = list(outline.exterior.coords)
        length, width = math.dist(ring[0], ring[1]), math.dist(ring[1], ring[2])
        center = outline.centroid
        ground = float(bare(center.x, center.y))
        if math.isnan(ground):
            continue
        # The 30 m satellite surface only separates tall blocks from low ones.
        rise = satellite(center.x, center.y) - ground
        limit = 11 if length * width < 160 else 20 if length * width < 420 else 62
        height = min(30, item["properties"].get("floors", 0)) * 3 or min(limit, max(5.6 if length * width < 260 else 7.6, rise * 1.2))
        boxes.append([round(center.x, 1), round(center.y, 1), round(length, 1), round(width, 1),
                      round(math.atan2(ring[1][1] - ring[0][1], ring[1][0] - ring[0][0]), 2), round(height, 1), round(ground - elevation.datum, 1)])
    inside = max(840, math.ceil(max(map(abs, frame.extent.bounds)) / 10 + 2) * 10)
    by_step = sorted(covers, key=lambda item: item["properties"]["step"])
    return {"near": near, "far": far, "cover": land_cover(by_step[0], frame, inside, 10), "farCover": land_cover(by_step[1], frame, 6400, 40),
            "streets": streets, "water": rivers, "buildings": boxes}
