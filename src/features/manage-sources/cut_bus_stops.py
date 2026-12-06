"""Cuts the 경기도 광주시 rows out of the national bus stop list (data.go.kr 15067528) for the CMS upload.

정본: [받는 자료](../../../SOURCE-PIPELINE-CANON.md#받는-자료)

The national CSV is about 22 MB, over the 1 MB the CMS takes. This keeps its header line and every line whose 도시명 is 경기도 광주시,
byte for byte in the file's own encoding, and prints both files' SHA-256 so the archive can hold the national file and the cut.

    python3 -I src/features/manage-sources/cut_bus_stops.py <15067528.bin> <폴더>
"""
import csv
import hashlib
import io
import sys
from pathlib import Path

CITY = "경기도 광주시"


def decode(raw):
    for encoding in ("utf-8-sig", "cp949"):
        try:
            return raw.decode(encoding), encoding
        except UnicodeDecodeError:
            continue
    raise SystemExit("UTF-8도 CP949도 아닌 파일입니다.")


def main(source, folder):
    raw = Path(source).read_bytes()
    text, encoding = decode(raw)
    lines = raw.splitlines(keepends=True)
    rows = list(csv.DictReader(io.StringIO(text)))
    # One record per line: a quoted line break would shift the byte lines against the parsed rows.
    if len(rows) != len(lines) - 1 or "도시명" not in rows[0] or "정보수집일" not in rows[0]:
        raise SystemExit("머리 행과 한 줄에 한 정류장인 전국 버스정류장 위치정보가 아닙니다.")
    kept = [line for line, row in zip(lines[1:], rows) if row["도시명"] == CITY]
    dates = sorted({row["정보수집일"] for row in rows if row["도시명"] == CITY})
    if not kept:
        raise SystemExit("경기도 광주시 행이 없습니다.")
    cut = lines[0] + b"".join(kept)
    target = Path(folder) / f"bus-stops-41610-{dates[-1].replace('-', '')}.csv"
    target.write_bytes(cut)
    print(f"{source}: {len(raw):,}바이트, 정류장 {len(rows):,}곳, {encoding}, SHA-256 {hashlib.sha256(raw).hexdigest()}")
    print(f"{target}: {len(cut):,}바이트, 광주시 {len(kept):,}곳, 정보수집일 {', '.join(dates)}, SHA-256 {hashlib.sha256(cut).hexdigest()}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
