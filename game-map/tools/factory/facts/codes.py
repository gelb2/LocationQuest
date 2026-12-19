"""Reads that are checks or code tables: the entrance definition file (OA-21699, hwpx) and the hash of the whole-Korea OSM file."""
import hashlib
import json
import re
from zipfile import ZipFile

from .paths import ENTRANCE_DEFS, OSM_KOREA, OUT


def entrance_codes():
    """{code: meaning} from the definition table of the entrance files, e.g. MED_CA -> 주 출입구. Written to F/facts/entrance-codes.json.
    Returns (paragraphs read, codes)."""
    with ZipFile(ENTRANCE_DEFS) as archive:
        text = "\n".join(archive.read(n).decode("utf-8") for n in sorted(archive.namelist()) if n.startswith("Contents/section") and n.endswith(".xml"))
    paragraphs = re.findall(r"<hp:p\b", text)
    plain = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text))
    codes = {}
    for code, meaning in re.findall(r"([A-Z]{2,4}_[A-Z]{1,3}) \(([^)]+)\)", plain):
        codes.setdefault(code, meaning.strip())
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "entrance-codes.json").write_text(json.dumps(codes, ensure_ascii=False, indent=1, sort_keys=True))
    return len(paragraphs), codes


def korea_md5():
    """Whether the whole-Korea OSM extract still has the MD5 that its .md5 file states. Returns (ok, md5)."""
    stated = OSM_KOREA.with_name(OSM_KOREA.name + ".md5").read_text().split()[0].lower()
    h = hashlib.md5()
    with OSM_KOREA.open("rb") as stream:
        for block in iter(lambda: stream.read(1 << 24), b""):
            h.update(block)
    return h.hexdigest() == stated, h.hexdigest()
