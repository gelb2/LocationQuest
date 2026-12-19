"""지금 있는 필지번호(연속지적도). 재개발로 땅이 합쳐지면 옛 필지가 사라지고, 그 필지에 적힌 건물은 헐린 것일 수 있다."""
from functools import lru_cache

from . import paths
from .shp import open_folder


@lru_cache(maxsize=1)
def live():
    """The set of live parcel numbers, or None when the file is not here."""
    if not paths.PARCELS.is_dir():
        return None
    book = open_folder(paths.PARCELS)
    at, width = book.fields["PNU"]
    start, line, rows = book.header_end, book.line, book.rows
    return frozenset(bytes(book.dbf[start + i * line + at:start + i * line + at + width]).decode("ascii").strip() for i in range(rows))


def gone(pnu):
    """True when the parcel is not on the current cadastral map. False when it is, or when there is nothing to look in."""
    known = live()
    return bool(known and pnu and pnu not in known)
