"""WGS84 to the national grid's tile, without libraries: the map's own series for EPSG:5186 (src/mapped/tile-index.js epsg5186) and the grid of geodata/cities.json."""
import math

WEST, NORTH, SIZE = 210240, 551040, 960


def epsg5186(lon, lat):
    a = 6378137
    f = 1 / 298.257222101
    e2 = f * (2 - f)
    e4, e6 = e2 * e2, e2 ** 3
    ep2 = e2 / (1 - e2)

    def meridian(phi):
        return a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * math.sin(2 * phi)
                    + (15 * e4 / 256 + 45 * e6 / 1024) * math.sin(4 * phi) - 35 * e6 / 3072 * math.sin(6 * phi))

    phi = math.radians(lat)
    sin, cos, tan = math.sin(phi), math.cos(phi), math.tan(phi)
    n = a / math.sqrt(1 - e2 * sin * sin)
    t, c, big = tan * tan, ep2 * cos * cos, math.radians(lon - 127) * cos
    x = n * (big + (1 - t + c) * big ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep2) * big ** 5 / 120)
    y = meridian(phi) - meridian(math.radians(38)) + n * tan * (big * big / 2 + (5 - t + 9 * c + 4 * c * c) * big ** 4 / 24 + (61 - 58 * t + t * t + 600 * c - 330 * ep2) * big ** 6 / 720)
    return 200000 + x, 600000 + y


def tile_of(lon, lat):
    x, y = epsg5186(lon, lat)
    return f"{math.floor((x - WEST) / SIZE)}_{math.floor((NORTH - y) / SIZE)}"
