"""EDITOR-PLAN 21.8: V-World buildings on a parcel that no longer exists in the register (redevelopment), judged by more than one source.

Signals for a V-World shape:
  no_register_row   the parcel has no main building row in the live register
  ngii_absent       the 2024 digital map has no building over the shape (under 30% of the shape covered)
  ngii_larger       the digital map has a building over it that is at least twice as large, or three floors higher
  closed_register   the closed register (OA-22432) has a pulled-down (말소·폐쇄) main building row on the parcel
A shape is a candidate when the register has no row and the digital map says there is no building or a much bigger one. It is
taken out when the closed register also says the building is gone. The redevelopment-project stage and aerial pictures are not read yet,
so a candidate with one source stays in the tile as `찾는 중`."""
from . import rules


def evaluate(shape_area, floors, register_rows, closed_rows, ngii_overlaps, aerial=None):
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
    candidate = "no_register_row" in signals and ("ngii_absent" in signals or "ngii_larger" in signals)
    decision = "none"
    if candidate:
        # a roof that the aerial picture shows keeps the building, whatever the others say; a ground that the picture shows empty is the third source
        if "aerial_roof" in signals:
            decision = "kept_roof"
        else:
            decision = "confirmed" if ("closed_register" in signals or "aerial_gone" in signals) else "candidate"
    return {"signals": signals, "decision": decision}
