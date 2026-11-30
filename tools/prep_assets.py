"""Trim and shrink brand art for use in renders.

usage: python tools/prep_assets.py <src_dir> <out_dir>

Every image in <src_dir> (png, webp, jpg) is processed:
- Transparent images (mascots, characters, logos) are cropped to their visible pixels, so a height in a graphic
  means the character's height, not the canvas's, and scaled down to at most 1100 px tall. Saved as PNG.
- Opaque images (scene art, backgrounds) are scaled to at most 1920 px wide and saved as JPEG.

Output names are the source names lower-cased with spaces as dashes. Source files are never modified.
"""

import sys
from pathlib import Path

import cv2
import numpy as np

EXTS = {".png", ".webp", ".jpg", ".jpeg"}


def read(path: Path) -> np.ndarray:
    # imdecode handles paths with spaces and non-PNG formats like webp.
    img = cv2.imdecode(np.fromfile(str(path), dtype=np.uint8), cv2.IMREAD_UNCHANGED)
    if img is None:
        raise SystemExit(f"cannot read {path}")
    return img


def write(path: Path, img: np.ndarray, ext: str, params: list[int]) -> None:
    ok, buf = cv2.imencode(ext, img, params)
    if not ok:
        raise SystemExit(f"cannot encode {path}")
    buf.tofile(str(path))


def has_transparency(img: np.ndarray) -> bool:
    return img.ndim == 3 and img.shape[2] == 4 and bool((img[:, :, 3] < 250).any())


def main() -> int:
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for path in sorted(p for p in src.iterdir() if p.suffix.lower() in EXTS):
        img = read(path)
        stem = path.stem.lower().replace(" ", "-")
        if has_transparency(img):
            ys, xs = np.where(img[:, :, 3] > 8)
            pad = 6
            y0, y1 = max(0, ys.min() - pad), min(img.shape[0], ys.max() + pad)
            x0, x1 = max(0, xs.min() - pad), min(img.shape[1], xs.max() + pad)
            crop = img[y0:y1, x0:x1]
            scale = min(1.0, 1100 / crop.shape[0])
            if scale < 1:
                crop = cv2.resize(crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
            write(out / f"{stem}.png", crop, ".png", [cv2.IMWRITE_PNG_COMPRESSION, 6])
            print(f"{path.name} -> {stem}.png {crop.shape[1]}x{crop.shape[0]} (trimmed)")
        else:
            if img.ndim == 3 and img.shape[2] == 4:
                img = img[:, :, :3]
            scale = min(1.0, 1920 / img.shape[1])
            if scale < 1:
                img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
            write(out / f"{stem}.jpg", img, ".jpg", [cv2.IMWRITE_JPEG_QUALITY, 92])
            print(f"{path.name} -> {stem}.jpg {img.shape[1]}x{img.shape[0]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
