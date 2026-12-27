"""PID마다 macOS가 그 일의 주인으로 적어 둔 PID를 돌려준다."""

import ctypes
import json
import sys

find = ctypes.CDLL("/usr/lib/system/libquarantine.dylib").responsibility_get_pid_responsible_for_pid
find.argtypes = [ctypes.c_int]
find.restype = ctypes.c_int
print(json.dumps({pid: find(int(pid)) for pid in sys.argv[1:]}))
