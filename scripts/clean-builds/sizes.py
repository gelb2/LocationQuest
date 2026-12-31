"""지우면 비는 양. APFS 사본은 내용을 나눠 쓰므로 겉보기 크기를 더하면 실제로 비는 양보다 크다.
정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
표준 입력으로 지울 차례대로 경로의 JSON 배열을 받고, 경로마다 겉보기 크기와 차례로 지울 때 새로 비는 양을 JSON으로 낸다. 파일을 고치지 않는다."""
import ctypes
import json
import os
import stat
import struct
import sys

LIBC = ctypes.CDLL(None, use_errno=True)


class Attributes(ctypes.Structure):
    _fields_ = [("count", ctypes.c_ushort), ("reserved", ctypes.c_ushort), ("common", ctypes.c_uint), ("volume", ctypes.c_uint),
                ("directory", ctypes.c_uint), ("file", ctypes.c_uint), ("fork", ctypes.c_uint)]


# ATTR_CMN_RETURNED_ATTRS, 그리고 ATTR_CMNEXT_PRIVATESIZE | CLONEID | CLONE_REFCNT. 옵션은 FSOPT_NOFOLLOW | FSOPT_ATTR_CMN_EXTENDED 다(sys/attr.h).
WANTED = 0x8 | 0x100 | 0x1000
SPEC = Attributes(5, 0, 0x80000000, 0, 0, 0, WANTED)
BUFFER = ctypes.create_string_buffer(64)


def shared(path):
    """이 파일에만 있는 바이트, 내용의 번호, 그 내용을 나눠 쓰는 파일의 수. APFS가 아니면 None."""
    if LIBC.getattrlist(os.fsencode(path), ctypes.byref(SPEC), BUFFER, 64, 0x21) != 0:
        return None
    # 길이 4바이트, 돌려준 속성 20바이트, 값이 이어진다. 돌려준 속성의 마지막 칸이 확장 속성이다.
    if struct.unpack_from("<I", BUFFER.raw, 20)[0] & WANTED != WANTED:
        return None
    return struct.unpack_from("<qQI", BUFFER.raw, 24)


def files(path):
    if not os.path.isdir(path) or os.path.islink(path):
        yield path
        return
    for folder, folders, names in os.walk(path):
        for name in names:
            yield os.path.join(folder, name)


def measure(paths):
    clones, links, rows = {}, {}, []
    for path in paths:
        apparent = frees = 0
        for name in files(path):
            state = os.lstat(name)
            if not stat.S_ISREG(state.st_mode):
                continue
            allocated = state.st_blocks * 512
            apparent += allocated
            if state.st_nlink > 1:
                # 하드 링크는 마지막 이름을 지울 때 빈다.
                seen = links[(state.st_dev, state.st_ino)] = links.get((state.st_dev, state.st_ino), 0) + 1
                if seen < state.st_nlink:
                    continue
            found = shared(name)
            if found is None:
                frees += allocated
                continue
            private, clone, count = found
            if count <= 1:
                frees += allocated
                continue
            # 나눠 쓰는 내용은 마지막 사본을 지울 때 빈다. 그 전에는 사본마다 따로 가진 부분만 빈다.
            group = clones.setdefault((state.st_dev, clone), [0, 0])
            group[0] += 1
            if group[0] >= count:
                frees += max(allocated - group[1], 0)
            else:
                group[1] += private
                frees += private
        rows.append({"path": path, "apparent": apparent, "frees": frees})
    return rows


if __name__ == "__main__":
    json.dump(measure(json.load(sys.stdin)), sys.stdout, ensure_ascii=False)
