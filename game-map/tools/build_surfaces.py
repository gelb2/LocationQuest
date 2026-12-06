"""Rebuild the locally shipped surface maps from their Poly Haven 1K inputs.

Each 1K JPG is resized and encoded to WebP as before. The WebP is decoded back with dwebp, encoded to Basis Universal ETC1S
(quality 255, box-filtered mipmaps, rows bottom first as the map uploads them) and transcoded here, not in the browser, to the
two GPU formats the map reads at the same size: ETC2 (phones, Apple GPUs) and BC1 (other desktops), each a KTX1 file with
every mipmap. A browser with neither keeps the WebP. 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
"""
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
# Colour is sRGB; normals, roughness and occlusion are linear data. Normal maps use the encoder's normal-map tuning.
COMMON = ["-etc1s", "-q", "255", "-mipmap", "-mip_filter", "box", "-y_flip", "-ktx2"]
ROLE_OPTIONS = {"diff": ["-srgb"], "nor_gl": ["-linear", "-mip_linear", "-normal_map"], "rough": ["-linear", "-mip_linear"], "ao": ["-linear", "-mip_linear"]}
# basisu's transcoded KTX1 name, the shipped suffix and the linear GL format written in its header (three.js picks the sRGB one
# from the texture's colour space). ETC1 blocks are valid ETC2 RGB8, which WEBGL_compressed_texture_etc reads.
EXPORTS = (("ETC1", "etc", 0x9274), ("BC1", "bc1", 0x83F0))
# The encoder these files were made with, built from its released source.
BASISU_SOURCE = {"url": "https://github.com/BinomialLLC/basis_universal/archive/refs/tags/v2_50.tar.gz",
                 "sha256": "216e49e1f4213d4bfa4afaa07527e16bac28533dddd444197d3aa19230ac130c", "license": "Apache-2.0"}


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def generate(output, basisu):
    if output.exists():
        raise FileExistsError(output)
    output.mkdir(parents=True)
    encoder = subprocess.check_output(["cwebp", "-version"], text=True).splitlines()[0]
    compressor = subprocess.run([basisu, "-version"], capture_output=True, text=True).stdout.splitlines()[0]
    existing = json.loads(RECEIPT.read_text()) if RECEIPT.exists() else {"files": []}
    expected = {row["source"]: row["inputSha256"] for row in existing["files"]}
    files = []
    with TemporaryDirectory(prefix="locationquest-surface-inputs-") as folder:
        for material, asset, roles, width, quality in SOURCES:
            for role in roles:
                url = f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{asset}/{asset}_{role}_1k.jpg"
                image, webp, decoded = (Path(folder) / f"{material}-{role}.{suffix}" for suffix in ("jpg", "webp", "png"))
                subprocess.run(["curl", "-fsSL", "--max-time", "30", "-o", str(image), url], check=True)
                input_hash = digest(image)
                if url in expected and expected[url] != input_hash:
                    raise ValueError(f"Source changed for {material}-{role}. Review the new input before adopting it.")
                # The slowest method finds a smaller file for the same quality.
                subprocess.run(["cwebp", "-quiet", "-q", str(quality), "-m", "6", "-resize", str(width), "0",
                                str(image), "-o", str(webp)], check=True)
                subprocess.run(["dwebp", "-quiet", str(webp), "-o", str(decoded)], check=True)
                name = f"{material}-{role}"
                basis = Path(folder) / f"{name}.ktx2"
                subprocess.run([basisu, *COMMON, *ROLE_OPTIONS[role], "-file", str(decoded), "-output_file", str(basis)],
                               check=True, capture_output=True)
                (output / f"{name}.webp").write_bytes(webp.read_bytes())
                compressed = []
                for format_name, suffix, gl_format in EXPORTS:
                    subprocess.run([basisu, "-export_ktx", format_name, str(basis)], check=True, capture_output=True, cwd=folder)
                    data = bytearray((Path(folder) / f"{name}_{format_name}.ktx").read_bytes())
                    data[28:32] = gl_format.to_bytes(4, "little")
                    shipped = output / f"{name}.{suffix}.ktx"
                    shipped.write_bytes(data)
                    compressed.append({"file": shipped.name, "format": suffix, "sha256": digest(shipped)})
                files.append({
                    "file": f"{name}.webp", "source": url, "credit": f"https://polyhaven.com/a/{asset}",
                    "license": "CC0", "role": role, "width": width, "quality": quality, "method": 6,
                    "colorSpace": "sRGB" if role == "diff" else "linear data",
                    "inputSha256": input_hash, "outputSha256": digest(output / f"{name}.webp"),
                    "basis": " ".join([*COMMON, *ROLE_OPTIONS[role]]), "basisSha256": digest(basis), "compressed": compressed,
                })
    return {"encoder": f"cwebp {encoder}", "compressor": compressor, "compressorSource": BASISU_SOURCE, "files": files}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--basisu", required=True, help="basisu built from https://github.com/BinomialLLC/basis_universal (Apache-2.0)")
    args = parser.parse_args()
    receipt = generate(args.output_dir, args.basisu)
    (args.output_dir / "surface-sources.json").write_text(json.dumps(receipt, indent=2) + "\n")
