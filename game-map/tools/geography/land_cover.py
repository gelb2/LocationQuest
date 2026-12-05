"""Satellite land cover resampled onto the local grid of a region."""
from gzip import open as gzip_open
import json
import math

import numpy as np


def features(path):
    with gzip_open(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)["features"]


def positions(area):
    (x, z), pitch = area["origin"], area["pitch"]
    return np.array([(x + col * pitch, z + row * pitch) for row in range(area["rows"]) for col in range(area["cols"])], float)


def land_cover(item, frame, reach, pitch):
    """Resamples the satellite classes onto the local grid. One digit per cell."""
    count = reach * 2 // pitch + 1
    source, area = item["properties"], {"origin": [-reach, -reach], "pitch": pitch, "cols": count, "rows": count}
    cells = []
    for x, z in positions(area):
        lon, lat = frame.geo(x, z)
        col, row = int((lon - source["west"]) / source["step"]), int((source["north"] - lat) / source["step"])
        col, row = min(source["cols"] - 1, max(0, col)), min(source["rows"] - 1, max(0, row))
        cells.append(source["cells"][row * source["cols"] + col])
    return {**area, "cells": "".join(cells)}


def build_cover(inputs, frame):
    """Ten metre cells over the whole extent, so woods and grass are told apart wherever the region is drawn."""
    reach = math.ceil(max(map(abs, frame.extent.bounds)) / 10 + 2) * 10
    return land_cover(features(inputs["land_cover"])[0], frame, reach, 10)
