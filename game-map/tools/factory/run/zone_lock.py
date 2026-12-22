"""두 제작 경로가 공유하는 구역 잠금. 잠금을 얻은 프로세스만 기록을 바꾸고 해제한다."""
import fcntl
import os


class ZoneLock:
    def __init__(self, path):
        self.path = path
        self.handle = None

    def acquire(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if self.handle:
            raise RuntimeError("잠금 중복 " + str(self.path))
        handle = self.path.open("a+")
        try:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise SystemExit("다른 구역 실행이 사용 중 " + str(self.path)) from None
            if not self.path.exists() or not os.path.samestat(os.fstat(handle.fileno()), self.path.stat()):
                raise SystemExit("잠금 파일이 바뀌었다 " + str(self.path))
            handle.seek(0)
            owner = handle.read().strip()
            # Also respect an earlier release still using just the PID file.
            if owner:
                if not owner.isdecimal() or int(owner) < 1:
                    raise SystemExit("잠금 기록이 손상됐다 " + str(self.path))
                try:
                    os.kill(int(owner), 0)
                except ProcessLookupError:
                    pass
                else:
                    raise SystemExit(f"다른 구역 실행이 사용 중 {self.path} (프로세스 {owner})")
            handle.seek(0)
            handle.truncate(0)
            handle.write(str(os.getpid()))
            handle.flush()
            self.handle = handle
        except BaseException:
            handle.close()
            raise
        return self

    def release(self):
        handle, self.handle = self.handle, None
        if handle is not None:
            try:
                if self.path.is_file() and os.path.samestat(os.fstat(handle.fileno()), self.path.stat()):
                    handle.seek(0)
                    if handle.read() == str(os.getpid()):
                        self.path.unlink()
            finally:
                handle.close()
