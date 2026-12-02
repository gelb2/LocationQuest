"""Read a reviewed regional source archive or download the exact pinned edition."""
from hashlib import file_digest
from pathlib import Path
from tempfile import NamedTemporaryFile
import urllib.request


def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def get_input(source, catalog_dir, cache, fetch=False):
    path = catalog_dir / source["archive"] if "archive" in source else cache / source["file"]
    if not path.is_file() and fetch and "archive" not in source:
        cache.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(source["download"], headers={"User-Agent": "LocationQuest map build"})
        with NamedTemporaryFile(dir=cache, delete=False) as output:
            temporary = Path(output.name)
            try:
                with urllib.request.urlopen(request, timeout=30) as response:
                    remaining = 90 * 1024 * 1024
                    while chunk := response.read(256 * 1024):
                        remaining -= len(chunk)
                        if remaining < 0:
                            raise ValueError("Download exceeded the regional source limit")
                        output.write(chunk)
                output.flush()
                if digest(temporary) != source["sha256"]:
                    raise ValueError("Downloaded source did not match the reviewed edition")
                temporary.replace(path)
            finally:
                temporary.unlink(missing_ok=True)
    if not path.is_file():
        raise FileNotFoundError(f"{path}: place the official file in the source cache or use --fetch")
    if digest(path) != source["sha256"]:
        raise ValueError(f"{path}: source SHA-256 differs from the approved registry")
    return path


def encoded(document):
    import json
    return (json.dumps(document, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")


def publish(parent, bundles):
    """A new output is staged and renamed only after all modules emit successfully."""
    from tempfile import TemporaryDirectory

    parent.parent.mkdir(parents=True, exist_ok=True)
    if parent.exists():
        raise FileExistsError(f"Choose a new output directory: {parent}")
    with TemporaryDirectory(dir=parent.parent, prefix=".scene-") as tmp:
        staged = Path(tmp) / "scene"
        staged.mkdir()
        for file, data in bundles.items():
            (staged / file).write_bytes(data)
        staged.rename(parent)
