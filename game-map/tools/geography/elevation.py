"""Resample the Copernicus DSM, keeping its vertical reference explicit."""
import math
from statistics import median

import numpy as np
import rasterio
from shapely.geometry import Point


class Elevation:
    def __init__(self, path, frame, water, pitch, margin):
        self.frame = frame
        self.water = water
        west, north, east, south = frame.extent.bounds
        self.x = math.floor((west-margin) / pitch) * pitch
        self.z = math.floor((north-margin) / pitch) * pitch
        self.pitch = pitch
        self.cols = math.ceil((east + margin - self.x) / pitch) + 1
        self.rows = math.ceil((south + margin - self.z) / pitch) + 1
        with rasterio.open(path) as dataset:
            if dataset.crs.to_epsg() != 4326:
                raise ValueError("Expected a WGS84 Copernicus tile")
            source = dataset.read(1, masked=True)
            pixel = ~dataset.transform
            self.samples = [
                self.sample(source, pixel, *frame.geo(x, z))
                for x, z in self.positions()
            ]
        wet_samples = [v for (x, z), v in zip(self.positions(), self.samples) if water.covers(Point(x, z))]
        if len(wet_samples) < 8:
            raise ValueError("Not enough water DSM cells to set a visual datum")
        self.datum = round(median(wet_samples), 2)
        # Preserve the DSM away from the observed shoreline. A small blending
        # band clears shoreline triangles from the separate water plane.
        self.heights = [
            round(self.clear_surface(x, z, y - self.datum), 2)
            for (x, z), y in zip(self.positions(), self.samples)
        ]

    def positions(self):
        for row in range(self.rows):
            for col in range(self.cols):
                yield self.x + col * self.pitch, self.z + row * self.pitch

    @staticmethod
    def sample(values, pixel, lon, lat):
        col, row = pixel * (lon, lat)
        col -= 0.5
        row -= 0.5
        x, z = math.floor(col), math.floor(row)
        if x < 0 or z < 0 or x + 1 >= values.shape[1] or z + 1 >= values.shape[0]:
            raise ValueError("Rendered extent escapes the Copernicus tile")
        corners = values[z:z+2, x:x+2]
        if np.ma.getmaskarray(corners).any() or not np.isfinite(corners).all():
            raise ValueError("Missing DSM cell in scene extent")
        u, v = col - x, row - z
        return float((1-v) * ((1-u)*corners[0,0] + u*corners[0,1]) + v * ((1-u)*corners[1,0] + u*corners[1,1]))

    def clear_surface(self, x, z, height):
        distance = self.water.distance(Point(x, z))
        blend = min(1, distance / (self.pitch * 0.65))
        return (-0.55 * (1-blend) + height*blend) if blend < 1 else height

    def ground_at(self, x, z):
        col, row = (x-self.x)/self.pitch, (z-self.z)/self.pitch
        c, r = min(self.cols-2, max(0, int(col))), min(self.rows-2, max(0, int(row)))
        u, v = min(1, max(0, col-c)), min(1, max(0, row-r))
        position = r*self.cols+c
        a, b, c, d = (self.heights[position+offset] for offset in (0, 1, self.cols, self.cols+1))
        if u + v <= 1:
            return a + u * (b-a) + v * (c-a)
        return d + (1-u)*(c-d) + (1-v)*(b-d)

    def document(self):
        return {
            "source": "elevation", "kind": "dsm", "verticalReference": "EGM2008",
            "datumM": self.datum, "origin": [self.x, self.z], "pitch": self.pitch,
            "cols": self.cols, "rows": self.rows, "waterY": 0,
            "rawRangeM": [round(min(self.samples), 2), round(max(self.samples), 2)], "heights": self.heights,
        }
