"""Transcribe a media file with word-level timestamps using faster-whisper (local, no API key).

usage: python tools/transcribe.py <media> <out.json> [--model large-v3-turbo] [--language en]
"""

import argparse
import json
import os
import sys
from pathlib import Path


def add_cuda_dll_dirs() -> None:
    """The pip `nvidia-*` wheels ship the CUDA DLLs inside site-packages; make Windows find them."""
    if os.name != "nt":
        return
    for base in map(Path, sys.path):
        nvidia = base / "nvidia"
        if nvidia.is_dir():
            for bin_dir in nvidia.glob("*/bin"):
                os.add_dll_directory(str(bin_dir))
                os.environ["PATH"] = str(bin_dir) + os.pathsep + os.environ["PATH"]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("media")
    ap.add_argument("out")
    ap.add_argument("--model", default="large-v3-turbo")
    ap.add_argument("--language", default="en")
    args = ap.parse_args()

    add_cuda_dll_dirs()
    from faster_whisper import WhisperModel

    try:
        model = WhisperModel(args.model, device="cuda", compute_type="int8_float16")
        device = "cuda"
    except Exception as e:  # no usable GPU/CUDA libs: fall back rather than fail
        print(f"GPU unavailable ({e}); using CPU", file=sys.stderr)
        model = WhisperModel(args.model, device="cpu", compute_type="int8")
        device = "cpu"

    segments, info = model.transcribe(
        args.media, language=args.language, word_timestamps=True, vad_filter=True
    )
    out = {
        "language": info.language,
        "duration": info.duration,
        "model": args.model,
        "device": device,
        "segments": [
            {
                "start": s.start,
                "end": s.end,
                "text": s.text.strip(),
                "words": [
                    {"word": w.word.strip(), "start": w.start, "end": w.end, "probability": w.probability}
                    for w in (s.words or [])
                ],
            }
            for s in segments
        ],
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"device={device} segments={len(out['segments'])} duration={info.duration:.1f}s -> {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
