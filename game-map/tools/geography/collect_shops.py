"""Keep the rows of 경기도 광주시 from the national shop list (data.go.kr 15083033) for collect_region.py.

Usage: collect_shops.py <15083033 zip> <raw folder>/shops.json
The zip holds one CSV per province. The rows keep every column; collect_register.py drops what a sign does not show."""
import argparse
import csv
from hashlib import sha256
import io
import json
from pathlib import Path
import zipfile

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with zipfile.ZipFile(args.archive) as archive:
        member = next(name for name in archive.namelist() if "_경기_" in name)
        text = archive.read(member).decode("utf-8-sig")
    rows = [row for row in csv.DictReader(io.StringIO(text, newline="")) if row["시군구명"] == "광주시"]
    data = json.dumps(rows, ensure_ascii=False).encode()
    args.output.write_bytes(data)
    print(member, len(rows), len(data), sha256(data).hexdigest())
