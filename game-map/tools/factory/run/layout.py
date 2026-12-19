"""Where each module's files are, by who made them.
The modules' own folders under F (F/facts, F/shape, ...) hold what the real modules wrote. The test files of fixture/fixture.py go to F/run/fixture/<same name>,
so they never replace a real module's file. `F` here is a root that picks the folder from the first part of the path and from the origin of the module that owns it:
F / "facts" / "x.json.gz" is F/facts/x.json.gz when `facts` is a real module, F/run/fixture/facts/x.json.gz when it is a test file.
The origins come from LQ_ORIGINS (the run sets it for every module call) or from `set_origins`."""
import json
import os
from pathlib import Path

from paths import F as REAL

FIXTURE = REAL / "run" / "fixture"
OWNER = {"sources": "sources", "layers": "layers", "facts": "facts", "shape": "shape", "verify": "verify", "landmarks": "landmarks", "agents": "agents", "audit": "audit", "baseline": "baseline"}
RUN_OWNER = {"sheets": "sheets", "spots": "spots", "stills": "stills", "published": "publish", "use": "use", "viaducts": "viaducts"}
ORIGINS = json.loads(os.environ.get("LQ_ORIGINS", "{}"))


def set_origins(origins):
    ORIGINS.clear()
    ORIGINS.update(origins)


def base(module):
    return FIXTURE if ORIGINS.get(module) == "fixture" else REAL


class _Run:
    def __truediv__(self, name):
        first, _, rest = str(name).partition("/")
        owner = RUN_OWNER.get(first)
        path = (base(owner) if owner else REAL) / "run" / first
        return path / rest if rest else path


class Root:
    def __truediv__(self, name):
        first, _, rest = str(name).partition("/")
        if first == "run":
            return _Run() / rest if rest else _Run()
        path = base(OWNER[first]) / first if first in OWNER else REAL / first
        return path / rest if rest else path


def glob_all(pattern):
    return sorted({*REAL.glob(pattern), *FIXTURE.glob(pattern)})


F = Root()
