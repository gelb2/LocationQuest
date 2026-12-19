"""Read tracking: a program that reads a source file reports it here, and one line goes to F/<reader>/reads.jsonl.

    from track import Tracker
    t = Tracker(reader="facts")                       # run id from FACTORY_RUN or the clock
    with t.read("seoul/seoul-open/OA-22424/서울시 건축물대장 표제부.csv", layer="건물") as r:
        for row in rows:
            r.row()                                   # one row read from the file
            if inside:
                r.in_zone()                           # one row inside the zone being built
                r.adopt("높이")                        # one value of that field taken into the result
    # or let the iterator count: for row in t.rows(path, "건물", rows, in_zone=lambda row: ..., adopt=lambda row: ["높이"]): ...

The file is named as an absolute path, `root:relative` or a path relative to the cache. A file that is in no registry group raises KeyError
(a stage cannot open a source the registry does not know). The line is written when the `with` block ends normally.
Line format (EDITOR-PLAN.md 1.2), the same as track.mjs writes:
    {"run":..,"source":<group id>,"file":<path relative to the root>,"reader":..,"layer":..,"rows":N,"inZone":N,"adopted":{field:N}}
"""
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import registry as R


def run_id(name="run"):
    return os.environ.get("FACTORY_RUN") or time.strftime("%Y%m%d-%H%M") + "-" + name


class Read:
    def __init__(self, tracker, group, root, rel, layer):
        self.tracker, self.group, self.root, self.file, self.layer = tracker, group, root, rel, layer
        self.rows = 0
        self.inZone = 0
        self.adopted = {}
        self.path = tracker.rts[root] / rel

    def row(self, n=1):
        self.rows += n

    def in_zone(self, n=1):
        self.inZone += n

    def adopt(self, field, n=1):
        self.adopted[field] = self.adopted.get(field, 0) + n

    def line(self):
        d = {"run": self.tracker.run, "source": self.group["id"], "file": self.file, "reader": self.tracker.reader, "layer": self.layer,
             "rows": self.rows, "inZone": self.inZone, "adopted": {k: self.adopted[k] for k in sorted(self.adopted)}}
        if not any(u.get("reader") == self.tracker.reader and u.get("layer") == self.layer for u in self.group.get("uses", [])):
            d["unlisted"] = True
        return json.dumps(d, ensure_ascii=False, separators=(",", ":"))

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        if exc_type is None:
            self.tracker.write(self)
        return False


class Tracker:
    def __init__(self, reader, run=None, registry=None, repo=None, out=None):
        if reader not in R.READERS:
            raise ValueError(f"unknown reader {reader!r}; one of {', '.join(R.READERS)}")
        self.reader = reader
        self.run = run or run_id()
        self.reg = R.load(registry) if not isinstance(registry, dict) else registry
        self.rts = R.root_paths(self.reg, repo)
        self.match = R.Matcher(self.reg)
        self.out = Path(out) if out else R.factory_dir(self.reg, repo) / reader / "reads.jsonl"

    def read(self, ref, layer):
        if layer not in R.LAYERS:
            raise ValueError(f"unknown layer {layer!r}; one of {', '.join(R.LAYERS)}")
        root, rel = R.split_ref(self.reg, self.rts, ref)
        return Read(self, self.match.group_of(root, rel), root, rel, layer)

    def rows(self, ref, layer, iterable, in_zone=None, adopt=None):
        """Yield the items of `iterable`, counting each as a row read; `in_zone(item)` and `adopt(item) -> [field, ..]` count the rest."""
        with self.read(ref, layer) as r:
            for item in iterable:
                r.row()
                if in_zone is None or in_zone(item):
                    r.in_zone()
                    if adopt is not None:
                        for f in adopt(item) or ():
                            r.adopt(f)
                yield item

    def write(self, r):
        self.out.parent.mkdir(parents=True, exist_ok=True)
        data = (r.line() + "\n").encode("utf-8")
        fd = os.open(self.out, os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o644)
        try:
            os.write(fd, data)
        finally:
            os.close(fd)
