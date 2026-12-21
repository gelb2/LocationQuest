"""검사기가 확인한 PID의 macOS 물리 메모리만 바이트 단위로 돌려준다."""

import ctypes as c
import json
import sys


# macOS SDK sys/resource.h, rusage_info_v0. Keep the two timestamps at the
# end: proc_pid_rusage writes the entire structure, even for a single field.
class Usage(c.Structure):
    _fields_ = [("uuid", c.c_ubyte * 16)] + [
        (key, c.c_uint64) for key in (
            "user_time", "system_time", "pkg_idle_wkups", "interrupt_wkups",
            "pageins", "wired_size", "resident_size", "phys_footprint",
            "proc_start_abstime", "proc_exit_abstime",
        )
    ]


def measure(pids):
    if sys.platform != "darwin":
        return {}
    usage = c.CDLL("/usr/lib/libproc.dylib").proc_pid_rusage
    usage.argtypes = [c.c_int, c.c_int, c.c_void_p]
    usage.restype = c.c_int
    result = {}
    for pid in pids:
        row = Usage()
        if 0 < pid < 2**31 and usage(pid, 0, c.byref(row)) == 0 and not row.proc_exit_abstime:
            result[pid] = row.phys_footprint
    return result


if __name__ == "__main__":
    print(json.dumps(measure(map(int, sys.argv[1:]))))
