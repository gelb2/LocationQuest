"""EDITOR-PLAN 21.8: V-World buildings on a parcel that no longer exists in the register (redevelopment), judged by more than one source.

Signals for a V-World shape:
  no_register_row   the parcel has no main building row in the live register
  ngii_absent       the 2024 digital map has no building over the shape (under 30% of the shape covered)
  ngii_larger       the digital map has a building over it that is at least twice as large, or three floors higher
  closed_register   the closed register (OA-22432) has a pulled-down (말소·폐쇄) main building row on the parcel
  parcel_gone       the parcel number is not on the current cadastral map (2026-12); with no building of this outline on the digital map it is taken out
A shape is a candidate when the register has no row and the digital map says there is no building or a much bigger one. It is
taken out when the closed register also says the building is gone. The redevelopment-project stage and aerial pictures are not read yet,
so a candidate with one source stays in the tile as `찾는 중`."""
from . import rules


STAGE_WORDS = ("이주", "철거", "착공", "준공", "관리처분")  # a project in one of these stages: its old buildings are going or gone


def evaluate(shape_area, floors, register_rows, closed_rows, ngii_overlaps, aerial=None, redevelopment=()):
    """ngii_overlaps: [(covered_share_of_shape, ngii_area, ngii_floors)]. Returns {"signals": [...], "decision": candidate|confirmed|none}."""
    signals = []
    mains = [r for r in register_rows if r["role"] != "부속건축물"]
    if not mains:
        signals.append("no_register_row")
    covered = sum(c for c, _, _ in ngii_overlaps)
    if covered < 0.3:
        signals.append("ngii_absent")
    elif any(c >= 0.3 and (a >= 2 * shape_area or (nf or 0) >= (floors or 0) + 3) for c, a, nf in ngii_overlaps):
        signals.append("ngii_larger")
    gone = [r for r in closed_rows if r["kind"] in ("말소", "폐쇄") and r["role"] != "부속건축물"]
    if gone:
        signals.append("closed_register")
    if aerial in ("roof", "gone"):
        signals.append("aerial_" + aerial)
    if any(any(word in (r.get("stage") or "") for word in STAGE_WORDS) for r in redevelopment):
        signals.append("redevelopment_stage")
    candidate = "no_register_row" in signals and ("ngii_absent" in signals or "ngii_larger" in signals)
    decision = "none"
    if candidate:
        # a roof that the aerial picture shows keeps the building, whatever the others say; a ground that the picture shows empty is the third source
        if "aerial_roof" in signals:
            decision = "kept_roof"
        else:
            decision = "confirmed" if ("closed_register" in signals or "aerial_gone" in signals or "redevelopment_stage" in signals) else "candidate"
    return {"signals": signals, "decision": decision}


def aerial_tile_covers(col, row):
    """Whether sources has aerial tiles (z19, F/sources/downloads/vworld-tiles/<zone>/19/<x>/<y>.jpeg) over the middle of a map tile."""
    import math
    from pyproj import Transformer
    from . import grid
    from .paths import SEOUL
    east, north = grid.center(col, row)
    lon, lat = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform(east, north)
    n = 2 ** 19
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    root = SEOUL / "factory" / "sources" / "downloads" / "vworld-tiles"
    return any((zone / "19" / str(x) / f"{y}.jpeg").exists() for zone in root.glob("*") if zone.is_dir())
