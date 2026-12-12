"""Keep the rows of one city from the national shop list (data.go.kr 15083033) for collect_region.py and build_tiles.py.

Usage: collect_shops.py <15083033 zip> <raw folder>/shops.ndjson [--province 경기 --district 광주시 | --province 서울] [--bbox W S E N]
The zip holds one CSV per province. The CSV is read a row at a time and the kept rows are written a row a line (NDJSON).
--bbox keeps only the rows within a box, for a city built a part at a time.
The rows keep every column; collect_register.py drops what a sign does not show."""
import argparse
import csv
from hashlib import file_digest
import io
from pathlib import Path
import zipfile

import ndjson


def rows(archive, province, district, bbox):
    with zipfile.ZipFile(archive) as packed:
        member = next(name for name in packed.namelist() if f"_{province}_" in name)
        with packed.open(member) as raw:
            for row in csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline="")):
                if district and row["시군구명"] != district:
                    continue
                if bbox:
                    if not (row["경도"] and row["위도"]):
                        continue
                    lon, lat = float(row["경도"]), float(row["위도"])
                    if not (bbox[0] < lon < bbox[2] and bbox[1] < lat < bbox[3]):
                        continue
                yield row


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--province", default="경기")
    parser.add_argument("--district", default="광주시", help="시군구명; empty keeps the whole province")
    parser.add_argument("--bbox", nargs=4, type=float)
    args = parser.parse_args()
    count = ndjson.write(args.output, rows(args.archive, args.province, args.district, args.bbox))
    with args.output.open("rb") as stream:
        print(args.output, count, args.output.stat().st_size, file_digest(stream, "sha256").hexdigest())
