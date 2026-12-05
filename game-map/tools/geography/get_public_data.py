"""Download data.go.kr file datasets by number without logging in.

Usage: get_public_data.py <folder> <number>...
Each file is saved as <folder>/<number>.bin. The line printed for it holds the served file name, whose date is the edition
(경기도_광주시_도로면_20251120.zip), and the SHA-256 to compare with game-map/geodata/builds.json."""
import argparse
from hashlib import file_digest
import json
from pathlib import Path
import re
import subprocess

SITE = "https://www.data.go.kr"


def curl(*args):
    return subprocess.run(["curl", "-s", "-m", "280", *args], capture_output=True, check=True).stdout


def download(folder, number):
    page = curl(f"{SITE}/data/{number}/fileData.do").decode("utf-8", "replace")
    found = re.search(r"fn_fileDataDown\('(\d+)',\s*'([^']+)',\s*'[^']*',\s*'(\d*)'", page)
    if not found:
        raise SystemExit(f"{number}: the page offers no file to download")
    serial = found[3] or "1"
    info = json.loads(curl("-X", "POST", f"{SITE}/tcs/dss/selectFileDataDownload.do", "-H", "X-Requested-With: XMLHttpRequest",
                           "--data-urlencode", f"publicDataPk={found[1]}", "--data-urlencode", f"publicDataDetailPk={found[2]}",
                           "--data-urlencode", f"fileDetailSn={serial}"))
    target = folder / f"{number}.bin"
    headers = curl("-D", "-", "-o", str(target),
                   f"{SITE}/cmm/cmm/fileDownload.do?atchFileId={info['atchFileId']}&fileDetailSn={info.get('fileDetailSn') or serial}")
    name = re.search(r'filename="?([^"\r\n]+)', headers.decode("utf-8", "replace"))
    with target.open("rb") as stream:
        print(number, name[1] if name else "?", target.stat().st_size, file_digest(stream, "sha256").hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder", type=Path)
    parser.add_argument("numbers", nargs="+")
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=True)
    for number in args.numbers:
        download(args.folder, number)
