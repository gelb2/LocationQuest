"""Field checks of place features through the operator API as SOURCE-PIPELINE-CANON.md#현장-확인 describes them: a photo taken within
15 m of the place's photo point, the phone's position and an outcome."""
import json
import struct
import uuid
import zlib


def photo(tone=0, blank=False):
    """A small PNG: a light sign on a coloured field, so the covered-lens check passes. `tone` changes the bytes; `blank` leaves the sign out."""
    width, height = 64, 48
    field = bytes(((tone * 37) % 200, 90, 60))
    sign = field if blank else bytes((235, 235, 235))
    rows = b"".join(b"\0" + b"".join(sign if 8 <= x < 28 and 8 <= y < 24 else field for x in range(width)) for y in range(height))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows))
            + chunk(b"IEND", b""))


def multipart(fields, image):
    boundary = "lq" + uuid.uuid4().hex
    parts = [f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode() for name, value in fields.items()]
    if image is not None:
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="check.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
                     + image + b"\r\n")
    return b"".join(parts) + f"--{boundary}--\r\n".encode(), "multipart/form-data; boundary=" + boundary


def spot(query, place, north_m=0.0):
    """The place's first reviewed entrance, moved north by `north_m` metres."""
    latitude, longitude = query(f"""SELECT e.latitude, e.longitude FROM places p JOIN place_entrance_versions e ON e.place_version_id = p.current_public_version_id
                                    WHERE p.place_id = '{place}' AND e.verified_at <= now() ORDER BY e.verified_at, e.entrance_id LIMIT 1""").split("|")
    return float(latitude) + north_m / 111_195, float(longitude)


def send(request, path, fields, origin, cookie, image):
    body, kind = multipart(fields, image)
    status, _, answer = request("POST", path, body=body, Origin=origin, Cookie=cookie, **{"Content-Type": kind})
    try:
        return status, json.loads(answer)
    except ValueError:
        return status, {"page": answer[:200]}


def located(query, place, north_m=3.0, accuracy=8.0):
    latitude, longitude = spot(query, place, north_m)
    return {"latitude": latitude, "longitude": longitude, "accuracy": accuracy}


def check_feature(request, query, origin, cookie, place, feature, revision, outcome="confirmed", note="", seen="", north_m=3.0,
                  accuracy=8.0, image=b"", site=None, location=True):
    """Posts one field check. `image=None` sends no photo; the default is a fresh test photo."""
    fields = {"revision": revision, "outcome": outcome, "note": note, "seen": seen, **(located(query, place, north_m, accuracy) if location else {})}
    return send(request, f"/api/admin/places/{place}/features/{feature}", fields, site or origin, cookie,
                photo(int(uuid.uuid4().int % 997)) if image == b"" else image)


def add_feature(request, query, origin, cookie, place, kind, value, note="", north_m=3.0, image=b""):
    fields = {"kind": kind, "value": value, "note": note, **located(query, place, north_m)}
    return send(request, f"/api/admin/places/{place}/features", fields, origin, cookie, photo(int(uuid.uuid4().int % 997)) if image == b"" else image)
