"""Rebuild the locally shipped surface maps from their Poly Haven 1K inputs."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

SOURCES = (
    ("concrete", "concrete_wall_007", ("diff", "nor_gl", "rough", "ao"), 768, 58),
    ("land", "rocky_terrain_02", ("diff", "nor_gl"), 768, 50),
    ("grass", "grass_ground", ("diff", "nor_gl", "rough"), 512, 56),
    ("metal", "rusty_metal_sheet", ("diff", "nor_gl", "rough"), 512, 80),
)
ROOT = Path(__file__).resolve().parents[1]
RECEIPT = ROOT / "atlas" / "surface-sources.json"


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def generate(output):
    if output.exists():
        raise FileExistsError(output)
    output.mkdir(parents=True)
    encoder = subprocess.check_output(["cwebp", "-version"], text=True).splitlines()[0]
    existing = json.loads(RECEIPT.read_text()) if RECEIPT.exists() else {"files": []}
    expected = {row["file"]: row["inputSha256"] for row in existing["files"]}
    files = []
    with TemporaryDirectory(prefix="locationquest-surface-inputs-") as folder:
        for material, asset, roles, width, quality in SOURCES:
            for role in roles:
                name = f"{material}-{role}.webp"
                url = f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{asset}/{asset}_{role}_1k.jpg"
                image = Path(folder) / f"{material}-{role}.jpg"
                subprocess.run(["curl", "-fsSL", "--max-time", "30", "-o", str(image), url], check=True)
                input_hash = digest(image)
                if name in expected and expected[name] != input_hash:
                    raise ValueError(f"Source changed for {name}. Review the new input before adopting it.")
                converted = output / name
                # The slowest method finds a smaller file for the same quality.
                subprocess.run(["cwebp", "-quiet", "-q", str(quality), "-m", "6", "-resize", str(width), "0",
                                str(image), "-o", str(converted)], check=True)
                files.append({
                    "file": name, "source": url, "credit": f"https://polyhaven.com/a/{asset}",
                    "license": "CC0", "role": role, "width": width, "quality": quality, "method": 6,
                    "colorSpace": "sRGB" if role == "diff" else "linear data",
                    "inputSha256": input_hash, "outputSha256": digest(converted),
                })
    return {"encoder": f"cwebp {encoder}", "files": files}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    receipt = generate(args.output_dir)
    (args.output_dir / "surface-sources.json").write_text(json.dumps(receipt, indent=2) + "\n")
