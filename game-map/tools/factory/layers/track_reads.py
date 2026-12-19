"""Writes the read tracking lines of the `layers` reader (sources/track.py): one line per source file of the registry groups that name `layers`,
with the rows ingest.py read, the rows inside the tile area, and what build_layers.py adopted from it.
Usage: track_reads.py [run id]      (env LQ_RAW as common.py; FACTORY_RUN names the run when no argument)"""
import json
import os
import sys

from common import RAW

SOURCES = os.environ.get("LQ_SOURCES", os.path.expanduser("~/Git/ProjectGameDev-Hub/LocationQuest/game-map/tools/factory/sources"))
sys.path.insert(0, SOURCES)
from track import Tracker  # noqa: E402


def main():
    run = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("FACTORY_RUN")
    stats = json.loads((RAW / "ingest-stats.json").read_text())["stats"]
    adopted = json.loads((RAW / "adopted.json").read_text())
    tracker = Tracker(reader="layers", run=run)
    lines = 0
    for ref, s in sorted(stats.items()):
        with tracker.read(ref, s["layer"]) as r:
            r.row(s["rows"])
            found = adopted.get(ref, {})
            # A name table has no places: its rows that name something in the tiles are the rows inside the area.
            r.in_zone(max(s["inZone"], found.get("_inZone", 0)))
            for field, n in sorted(found.items()):
                if field not in ("unmatched", "_inZone"):  # a record the tile does not hold and no layer takes is not adopted
                    r.adopt(field, n)
        lines += 1
    print("lines", lines, "run", tracker.run, "->", tracker.out)


main()
