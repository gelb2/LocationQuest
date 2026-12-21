"""Where the factory's files lie. Every module of the run reads these names, nothing else."""
import json
import os
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
GAME_MAP = REPO / "game-map"
CITY = "seoul"


def common_checkout():
    """The checkout that owns the .git folder, so a work copy shares the base checkout's cache and state."""
    try:
        out = subprocess.run(["git", "rev-parse", "--git-common-dir"], cwd=REPO, capture_output=True, text=True, check=True).stdout.strip()
        return (REPO / out).resolve().parent
    except (subprocess.CalledProcessError, FileNotFoundError):
        return REPO


def cache_dir():
    """game-map/.terrain-cache of the base checkout (LQ_FACTORY_CACHE overrides it, which the tests use)."""
    if os.environ.get("LQ_FACTORY_CACHE"):
        return Path(os.environ["LQ_FACTORY_CACHE"]).resolve()
    own = GAME_MAP / ".terrain-cache"
    return own if own.is_dir() else common_checkout() / "game-map" / ".terrain-cache"


CACHE = cache_dir()
F = CACHE / CITY / "factory"
RUN = F / "run"
STATE = RUN / "state.sqlite"
CONFIG = json.loads((HERE / "config.json").read_text())
CHECKS = json.loads((HERE / "checks.json").read_text())
MODULES = json.loads((HERE / "modules.json").read_text())
PUBLIC_TILES = GAME_MAP / "public" / "cities" / CITY / "tiles"


def python():
    """The interpreter of the geography tools: LQ_FACTORY_PY, the cache's venv, then the one running this."""
    for candidate in (os.environ.get("LQ_FACTORY_PY"), str(CACHE / "venv/bin/python"),
                      str(F / "venvs/venv-layers/bin/python"),
                      str(common_checkout() / "game-map/.terrain-cache/venv/bin/python")):
        if candidate and Path(candidate).is_file():
            return candidate
    import sys
    return sys.executable
