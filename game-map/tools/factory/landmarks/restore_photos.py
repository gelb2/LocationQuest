# 정본: [사진과 이미지 보관](../../../../design/TERRAIN-DATA-CANON.md#사진과-이미지-보관)
"""명소 사진 출처 목록에서 원래 파일을 다시 받는다."""
import argparse
import hashlib
import json
import os
import re
import sys
from pathlib import Path, PurePosixPath
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit

from web import get

MANIFEST = Path(__file__).with_name("photo-sources.jsonl")


def read_rows(path):
    seen = set()
    with path.open(encoding="utf-8") as stream:
        for number, line in enumerate(stream, 1):
            if not line.strip():
                continue
            row = json.loads(line)
            name = row["file"]
            rel = PurePosixPath(name)
            url = urlsplit(row["url"])
            if (len(rel.parts) < 2 or rel.is_absolute() or ".." in rel.parts
                    or rel.as_posix() != name or "\\" in name or name in seen
                    or url.scheme not in ("https", "http") or not url.hostname or url.username is not None
                    or not re.fullmatch("[0-9a-f]{64}", row["sha256"]) or row["bytes"] <= 0):
                raise ValueError(f"출처 목록 {number}행의 파일 정보가 잘못됐습니다")
            seen.add(name)
            yield row


def selected(row, args):
    folder = PurePosixPath(row["file"]).parent
    return (
        (not args.folder or any(folder.is_relative_to(PurePosixPath(x)) for x in args.folder))
        and (not args.landmark or folder.name in args.landmark)
        and (not args.site or row["site"] in args.site)
    )


def restore(row, root):
    target = root / row["file"]
    if not target.resolve().is_relative_to(root):
        raise ValueError("저장 경로가 지정한 폴더 밖을 가리킵니다")
    if target.is_file():
        return "건너뜀"
    if target.exists():
        raise ValueError("저장할 자리에 폴더가 있습니다")
    body, status, _ = get(row["url"], binary=True, timeout=60)
    if status != 200:
        raise ValueError(f"받기 실패 (HTTP 상태 {status})")
    sha = hashlib.sha256(body).hexdigest()
    if sha != row["sha256"] or len(body) != row["bytes"]:
        raise ValueError(f"파일 불일치 (SHA-256 {sha}, {len(body)}바이트)")
    target.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=target.parent, delete=False) as part:
        temp = Path(part.name)
        try:
            part.write(body)
            part.close()
            os.link(temp, target)
        except FileExistsError:
            if not target.is_file():
                raise
            return "건너뜀"
        finally:
            temp.unlink()
    return "복구"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True, help="사진을 쓸 폴더")
    parser.add_argument("--manifest", type=Path, default=MANIFEST, help="출처 목록 JSONL")
    parser.add_argument("--folder", action="append", help="목록 안의 폴더와 하위 폴더")
    parser.add_argument("--landmark", action="append", help="명소 ID 또는 find 아래 검색 이름")
    parser.add_argument("--site", action="append", help="목록의 출처 이름")
    args = parser.parse_args()
    root = args.output.resolve()
    matched = False
    failed = 0
    try:
        for row in read_rows(args.manifest):
            if not selected(row, args):
                continue
            matched = True
            try:
                status = restore(row, root)
                print(f"{status} {row['file']}")
            except (OSError, ValueError) as error:
                failed += 1
                print(f"실패 {row['file']} ({error})", file=sys.stderr)
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.error(f"출처 목록 읽기 실패 ({error})")
    if not matched:
        parser.error("조건에 맞는 사진이 없습니다")
    return int(failed != 0)


if __name__ == "__main__":
    raise SystemExit(main())
