"""Bare ground from the city's contour lines. The Copernicus surface model only sets the water level.
A city without contour lines (Seoul) takes its ground from the surface model itself, with tree crowns and buildings taken off."""
from gzip import open as gzip_open
import json
import math
from statistics import median

import numpy as np
import rasterio
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
from scipy.ndimage import gaussian_filter, grey_opening, map_coordinates
from shapely.geometry import Point, shape

from geometry import parts

SPACING = 8  # metres between samples along a contour
# The surface model of a city without contours. Display values (TERRAIN-DATA-CANON 자료값과 표현값), checked on Namsan:
CROWN = 8  # metres the radar surface stands above the ground under woods (ESA WorldCover class 10)
OPENING = 84  # metres: a building or a clump narrower than this is taken off the surface by a grey opening


class Elevation:
    def __init__(self, path, contours, frame, water, pitch, margin, level=None, cover=None):
        """`level` gives the city's level of wide water at a local point. With it heights are above sea level, as on every tile.
        Without `contours` the ground comes from the surface model at `path`, and `cover` (the land cover feature) tells woods."""
        self.frame = frame
        self.water = water
        self.level = level
        west, north, east, south = frame.extent.bounds
        self.x = math.floor((west-margin) / pitch) * pitch
        self.z = math.floor((north-margin) / pitch) * pitch
        self.pitch = pitch
        self.cols = math.ceil((east + margin - self.x) / pitch) + 1
        self.rows = math.ceil((south + margin - self.z) / pitch) + 1
        if level:
            self.datum = 0
            ground = self.contour_ground(contours) if contours else self.surface_ground(path, cover)
            here = level(0, 0)
            self.waterY = round(here, 2) if not water.is_empty and here is not None else math.floor(min(ground)) - 1
            self.heights = [round(self.clear_surface(x, z, y), 2) for (x, z), y in zip(self.positions(), ground)]
            return
        self.waterY = 0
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
        self.datum = round(median(wet_samples), 2) if len(wet_samples) >= 8 else None
        # The surface model includes roofs and tree tops, so it cannot carry streets. Contours describe the ground itself.
        ground = self.contour_ground(contours)
        if self.datum is None:
            # Without a river the lowest ground lies just above zero.
            self.datum = math.floor(min(ground)) - 1
        self.heights = [
            round(self.clear_surface(x, z, y - self.datum), 2)
            for (x, z), y in zip(self.positions(), ground)
        ]

    def contour_ground(self, path):
        with gzip_open(path, "rt", encoding="utf-8") as stream:
            features = json.load(stream)["features"]
        points, levels = [], []
        for item in features:
            for line in parts(self.frame.to_local(shape(item["geometry"]), "EPSG:4326"), "LineString"):
                for step in range(max(1, int(line.length // SPACING)) + 1):
                    point = line.interpolate(min(line.length, step * SPACING))
                    points.append((point.x, point.y))
                    levels.append(item["properties"]["altitudeM"])
        for polygon in parts(self.water, "Polygon") if self.datum is not None else ():
            for x, z in polygon.exterior.segmentize(SPACING).coords:
                level = self.level(x, z) if self.level else self.datum
                # Without a level of wide water (a city's first tiles on a hill) a pond's shore lies on the contours as they are.
                if level is not None:
                    points.append((x, z))
                    levels.append(level)
        positions = np.array(list(self.positions()))
        values = LinearNDInterpolator(points, levels)(positions)
        missing = np.isnan(values)
        values[missing] = NearestNDInterpolator(points, levels)(positions[missing])
        # Straight facets between contours would show as terraces.
        return gaussian_filter(values.reshape(self.rows, self.cols), 18 / self.pitch, mode="nearest").ravel().tolist()

    def surface_ground(self, path, cover):
        """Ground from a Copernicus surface model: woods lowered by CROWN, then whatever stands narrower than OPENING taken off,
        then smoothed as the contour ground is. Only the window of the model around the frame is read."""
        import rasterio
        from rasterio.windows import from_bounds
        positions = np.array(list(self.positions()))
        lon, lat = (np.array(values) for values in self.frame.to_wgs.transform(self.frame.east + positions[:, 0], self.frame.north - positions[:, 1]))
        with rasterio.open(path) as dataset:
            window = from_bounds(lon.min() - .002, lat.min() - .002, lon.max() + .002, lat.max() + .002, dataset.transform).round_offsets().round_lengths()
            values = dataset.read(1, window=window).astype(np.float64)
            col, row = ~dataset.window_transform(window) * (lon, lat)
        surface = map_coordinates(values, [row - .5, col - .5], order=1, mode="nearest").reshape(self.rows, self.cols)
        if cover:
            with gzip_open(cover, "rt", encoding="utf-8") as stream:
                found = json.load(stream)["features"][0]["properties"]
            cells = np.frombuffer(found["cells"].encode(), np.uint8).reshape(found["rows"], found["cols"]) - ord("0")
            c = np.clip(((lon - found["west"]) / found["step"]).astype(int), 0, found["cols"] - 1)
            r = np.clip(((found["north"] - lat) / found["step"]).astype(int), 0, found["rows"] - 1)
            # Digit 0 is class 10, tree cover.
            woods = (cells[r, c] == 0).astype(np.float64).reshape(self.rows, self.cols)
            surface -= CROWN * gaussian_filter(woods, 24 / self.pitch, mode="nearest")
        size = max(1, round(OPENING / self.pitch)) | 1
        opened = grey_opening(surface, size=(size, size), mode="nearest")
        return gaussian_filter(opened, 18 / self.pitch, mode="nearest").ravel().tolist()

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
        if self.water.is_empty:
            return height
        known = self.level(x, z) if self.level else 0
        if known is None:
            # A tile of a city whose built tiles hold no wide water: its ponds lie on the ground as it is.
            return height
        distance = self.water.distance(Point(x, z))
        blend = min(1, distance / 15.6)
        below = known - 0.55
        return (below * (1-blend) + height*blend) if blend < 1 else height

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
            "source": "contours", "kind": "dtm", "verticalReference": "EGM2008 water level · city contours",
            "datumM": self.datum, "origin": [self.x, self.z], "pitch": self.pitch,
            "cols": self.cols, "rows": self.rows, "waterY": self.waterY,
            "rawRangeM": [round(min(self.heights) + self.datum, 2), round(max(self.heights) + self.datum, 2)], "heights": self.heights,
        }
