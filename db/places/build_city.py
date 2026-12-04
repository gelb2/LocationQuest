"""Where the neighbourhoods lie on the city map that build_boards.mjs draws."""
import math

WIDTH, HEIGHT, CENTRE, METRES = 960, 860, (37.4145, 127.2535), 20_500
REGIONS = {"시내": (37.420, 127.251), "태전·오포": (37.380, 127.230), "초월": (37.398, 127.298), "곤지암": (37.351, 127.341), "신현": (37.363, 127.160), "남한산성": (37.479, 127.182)}


def place(at):
    """Percent from the left and the top of the map. A north-up approximation within 50 m over the city."""
    unit = METRES / WIDTH
    return {"left": round(50 + (at[1] - CENTRE[1]) * 111_320 * math.cos(math.radians(CENTRE[0])) / unit / WIDTH * 100, 1),
            "top": round(50 - (at[0] - CENTRE[0]) * 111_000 / unit / HEIGHT * 100, 1)}
