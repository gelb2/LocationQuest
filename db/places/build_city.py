"""Where the neighbourhoods lie on the city map that build_boards.mjs draws. The map holds the whole city inside its boundary."""
import math

WIDTH, HEIGHT, CENTRE, METRES = 380, 400, (37.4005, 127.2895), 29_600
# Each course belongs to the nearest point. The points also place the buttons, so they keep 50 px apart on a 390 px screen.
REGIONS = {"시내": (37.425, 127.245), "태전·오포": (37.380, 127.230), "초월": (37.390, 127.307), "곤지암": (37.351, 127.341), "신현": (37.363, 127.160),
           "남한산성": (37.479, 127.182), "퇴촌": (37.462, 127.310), "남종": (37.515, 127.315), "도척": (37.299, 127.331)}


def spans():
    """Degrees of latitude and longitude the map covers. A north-up approximation within 50 m over the city."""
    return round(METRES * HEIGHT / WIDTH / 111_000, 5), round(METRES / (111_320 * math.cos(math.radians(CENTRE[0]))), 5)


def place(at):
    """Percent from the left and the top of the map."""
    tall, wide = spans()
    return {"left": round(50 + (at[1] - CENTRE[1]) / wide * 100, 1), "top": round(50 - (at[0] - CENTRE[0]) / tall * 100, 1)}
