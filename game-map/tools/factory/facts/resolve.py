"""Chooses each fact of one building from the sources that name it, with the trail: what was adopted and from where, what was
dropped and why, where two sources disagree, and what no source has (the "to find" list)."""
import re

from . import rules

REQUIRED = ("name", "height_m", "floors", "use", "structure", "year", "roof_shape", "roof_material", "address_road", "address_lot", "entrances")
LANDMARK_ONLY = ("roof_color", "wall_color", "wall_material")
RANK = {field: {source: index for index, source in enumerate(order)} for field, order in rules.PRIORITY.items()}


def candidate(source, value, ref, reason=None, note=None):
    out = {"source": source, "value": value, "ref": ref}
    if reason:
        out["blocked"] = reason
    if note:
        out["note"] = note
    return out


def empty(value):
    return value is None or value == "" or (isinstance(value, (list, tuple, dict)) and not value)


def sorted_candidates(field, items):
    order = RANK.get(field, {})
    return sorted((c for c in items if not empty(c["value"]) or c.get("blocked")), key=lambda c: order.get(c["source"], 99))


def pick(field, items, reason_of):
    """Adopts the first candidate in source order that passes `reason_of`. Returns (chosen candidate or None, trail)."""
    trail, chosen = [], None
    for item in sorted_candidates(field, items):
        reason = item.get("blocked") or reason_of(item)
        entry = {k: v for k, v in item.items() if k != "blocked"}
        if reason:
            entry.update(status="discarded", reason=reason)
        elif chosen is None:
            chosen = item
            entry["status"] = "adopted"
        else:
            entry["status"] = "unused"
        trail.append(entry)
    return chosen, trail


def fact(field, chosen, method="direct"):
    first = rules.PRIORITY[field][0] if field in rules.PRIORITY else None
    out = {"value": chosen["value"], "source": chosen["source"], "ref": chosen["ref"], "method": method,
           "fallback": bool(first and chosen["source"] != first and method == "direct")}
    if chosen.get("note"):
        out["note"] = chosen["note"]
    return out


def choose_height_floors(heights, floors, use):
    """Joint choice: a height and a floor count that agree. Prefers both from one source, then the best of each that fit together.
    Returns (height candidate, floors candidate, trail of heights, trail of floors, incoherent)."""
    h_ok = [c for c in sorted_candidates("height_m", heights) if not c.get("blocked") and rules.height_reason(c["value"], None, use) is None]
    f_ok = [c for c in sorted_candidates("floors", floors) if not c.get("blocked") and rules.floors_reason(c["value"]) is None]
    pair, incoherent = None, False
    for h in h_ok:
        same = [f for f in f_ok if f["source"] == h["source"]]
        if same and rules.height_reason(h["value"], same[0]["value"], use) is None:
            pair = (h, same[0])
            break
    if pair is None:
        for h in h_ok:
            fit = [f for f in f_ok if rules.height_reason(h["value"], f["value"], use) is None]
            if fit:
                pair = (h, fit[0])
                break
    if pair is None and (h_ok or f_ok):
        h = h_ok[0] if h_ok else None
        f = next((f for f in f_ok if h and f["source"] == h["source"]), f_ok[0] if f_ok else None)
        pair, incoherent = (h, f), bool(h and f)
    h, f = pair or (None, None)

    def trail(field, items, adopted, reason_of, other):
        out = []
        for item in sorted_candidates(field, items):
            reason = item.get("blocked") or reason_of(item)
            entry = {k: v for k, v in item.items() if k != "blocked"}
            if reason:
                entry.update(status="discarded", reason=reason)
            elif item is adopted:
                entry["status"] = "adopted"
            else:
                entry["status"] = "unused"
                if other is not None and field == "height_m" and rules.height_reason(item["value"], other["value"], use):
                    entry.update(status="discarded", reason="floors_mismatch")
                if other is not None and field == "floors" and rules.height_reason(other["value"], item["value"], use):
                    entry.update(status="discarded", reason="height_mismatch")
            out.append(entry)
        return out

    return h, f, trail("height_m", heights, h, lambda c: rules.height_reason(c["value"], None, use), f), \
        trail("floors", floors, f, lambda c: rules.floors_reason(c["value"]), h), incoherent


def norm_name(text):
    return re.sub(r"[\s()（）·.\-_,]", "", text or "").lower()


def same_name(a, b):
    a, b = norm_name(a), norm_name(b)
    return bool(a and b and (a == b or (min(len(a), len(b)) >= 3 and (a in b or b in a))))


def disagreements(field, trail):
    """Pairs of valid values from different sources that differ beyond what a rounding or a survey date explains."""
    valid = [t for t in trail if t["status"] in ("adopted", "unused")]
    if len(valid) < 2:
        return None
    first = valid[0]
    differing = []
    for other in valid[1:]:
        a, b = first["value"], other["value"]
        if field == "height_m":
            different = rules.height_differs(a, b)
        elif field == "year":
            different = abs(int(str(a)[:4]) - int(str(b)[:4])) > 1
        elif field == "name":
            different = not same_name(a, b)
        elif field == "use":
            different = str(a)[:2] != str(b)[:2]
        elif field == "structure":
            different = not (str(a)[:2] == str(b)[:2])
        else:
            different = a != b
        if different and other["source"] != first["source"]:
            differing.append(other)
    if not differing:
        return None
    return {"field": field, "values": {first["source"]: first["value"], **{d["source"]: d["value"] for d in differing}}}
