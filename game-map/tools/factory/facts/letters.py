"""The one-letter names of the sources in the facts file (EDITOR-PLAN 1.3), and the order each fact takes them in (4.3)."""
SOURCES = {
    "v": "vworld", "r": "register-title", "b": "register-basic", "n": "ngii-building", "o": "osm", "e": "entrances", "s": "shops",
    "f": "public-facility", "u": "user", "w": "longest-wall", "k": "current-rule", "m": "permits", "a": "apartments", "l": "solar-2018", "g": "gba", "c": "closed-register-names", "N": "neighbour", "R": "height-from-register-ratio", "F": "height-from-floors", "H": "floors-from-height", "x": "floor-area-estimate", "p": "photo", "g": "street",
}
CHAIN = "uvrbnoesfN"  # EDITOR-PLAN 21.2: 1 user, 2 V-World, 3 register, 4 register overview, 5 digital map, 6 OSM, 7 entrances / shops / public facilities, 8 neighbours
ORDER = {  # the order a fact falls back through (4.3), every step of CHAIN named so that a step looked at and empty can be written as a null row
    "floors": "uvrbnoesfmaNlHx", "height": "uvrbnoesfNRFgx", "outline": "von", "use": "uvrbnfesomN", "structure": "uvrbnoesfN", "approved": "uvrbnoesfmN",
    "name": "uvrbfsneomacN", "roof": "uorbnesfNk", "address": "rso", "entrance": "eow",
}
