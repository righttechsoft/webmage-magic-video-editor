"""Extend a music track to a target length on the beat (like Premiere's Remix).

Finds the beat and bar grid, then looks for pairs of bar lines where the music sounds alike (harmony and timbre
on both sides of the line). Playing up to the later bar line and jumping back to the earlier one repeats a section
without an audible seam. One or two such loops are repeated until the track is the target length; the original
intro and ending are kept, so the track still finishes on its real ending. Seams get a short equal-power crossfade.

  python tools/extend_music.py in.mp3 out.wav --seconds 946 [--report seams.json]

Needs librosa and soundfile in the tools venv.
"""

import argparse
import itertools
import json
import sys

import librosa
import numpy as np
import soundfile as sf

MIN_LOOP_BARS = 8     # shorter loops repeat too obviously
EDGE_BARS = 2         # keep jump points this far from the very start and end
XFADE = 0.06          # seconds of crossfade at each seam


def bar_grid(mono, sr):
    """Beat samples, the bar lines (every 4th beat, phase chosen by onset strength) and the tempo."""
    onset = librosa.onset.onset_strength(y=mono, sr=sr)
    tempo, beats = librosa.beat.beat_track(onset_envelope=onset, sr=sr, units="frames")
    beats = np.asarray(beats)
    # The downbeat phase is the one whose beats carry the most energy (kick and harmony changes land there).
    phase = max(range(4), key=lambda p: onset[beats[p::4]].mean() if len(beats[p::4]) else 0)
    bars = librosa.frames_to_samples(beats[phase::4])
    return librosa.frames_to_samples(beats), bars, float(np.atleast_1d(tempo)[0])


def bar_features(mono, sr, bars):
    """One vector per bar (chroma for harmony, MFCC for timbre), each half normalised."""
    hop = 512
    chroma = librosa.feature.chroma_cqt(y=mono, sr=sr, hop_length=hop)
    mfcc = librosa.feature.mfcc(y=mono, sr=sr, n_mfcc=20, hop_length=hop)[1:]
    frames = librosa.samples_to_frames(bars, hop_length=hop)
    feats = []
    for a, b in zip(frames[:-1], frames[1:]):
        c = chroma[:, a:b].mean(axis=1)
        m = mfcc[:, a:b].mean(axis=1)
        c /= np.linalg.norm(c) + 1e-9
        m /= np.linalg.norm(m) + 1e-9
        feats.append(np.concatenate([c, m]))
    return np.array(feats)


def jump_candidates(feats):
    """(score, i, j): playing up to bar line j then continuing from bar line i sounds seamless when bar j-1
    matches bar i-1 (what came before) and bar j matches bar i (what comes after)."""
    n = len(feats)
    sim = feats @ feats.T / 2  # cosine, as both halves are unit vectors
    out = []
    for i in range(EDGE_BARS, n - EDGE_BARS):
        for j in range(i + MIN_LOOP_BARS, n - EDGE_BARS + 1):
            if j >= n:
                continue
            score = (sim[j - 1, i - 1] + sim[j, i]) / 2
            out.append((float(score), i, j))
    out.sort(reverse=True)
    return out


def plan_loops(cands, bars, total, target, bar_len):
    """Pick one or two loops and repeat counts so the length lands just past the target (main() trims the rest
    off the start). Loops are usually whole 4-bar phrases, so aim for within a phrase."""
    good = [c for c in cands[:400] if c[0] >= cands[0][0] - 0.08] or cands[:50]
    need = target - total
    best = None
    for c1, c2 in itertools.combinations_with_replacement(good[:60], 2):
        l1 = bars[c1[2]] - bars[c1[1]]
        l2 = bars[c2[2]] - bars[c2[1]]
        for k1 in range(0, int(need // l1) + 2):
            rest = need - k1 * l1
            k2 = max(0, int(np.ceil(rest / l2))) if c2 is not c1 else 0
            extra = k1 * l1 + k2 * l2 - need
            if extra < 0 or (k1 == 0 and k2 == 0):
                continue
            # Prefer the least overshoot (in whole phrases), then fewer seams, better-sounding seams, longer loops.
            key = (extra // (4 * bar_len), k1 + k2, -(c1[0] + c2[0]), -max(l1, l2))
            if best is None or key < best[0]:
                best = (key, [(c, k) for c, k in ((c1, k1), (c2, k2)) if k > 0])
    return best[1]


def render(y, sr, bars, loops):
    """Splice the track: play to each loop's end bar, jump back to its start bar, k times; then carry on."""
    # Order the loops by where they sit in the track; each repeat is a list of (from, to) sample ranges.
    pieces, pos = [], 0
    for (score, i, j), k in sorted((l for l in loops if l[1] > 0), key=lambda l: l[0][2]):
        a, b = bars[i], bars[j]
        if b <= pos:
            continue
        pieces.append((pos, b))
        pieces.extend([(a, b)] * (k - 1))
        pos = a
    pieces.append((pos, y.shape[1]))
    xf = int(XFADE * sr)
    ramp = np.sqrt(np.linspace(0, 1, xf))
    out = y[:, pieces[0][0]:pieces[0][1]]
    for s, e in pieces[1:]:
        # The last xf samples before the bar line we leave crossfade with the xf samples before the bar line we
        # land on, so both downbeats stay exactly on the grid.
        n = min(xf, s)
        head = y[:, s - n:e]
        out = np.concatenate([out[:, :-n], out[:, -n:] * ramp[::-1][-n:] + head[:, :n] * ramp[-n:], head[:, n:]], axis=1) if n else np.concatenate([out, head], axis=1)
    return out, pieces


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--seconds", type=float, required=True, help="target length")
    ap.add_argument("--report", help="write the seams and scores here as JSON")
    a = ap.parse_args()

    y, sr = librosa.load(a.src, sr=48000, mono=False)
    y = np.atleast_2d(y)
    mono = librosa.to_mono(y)
    total, target = y.shape[1], int(a.seconds * sr)
    beats, bars, tempo = bar_grid(mono, sr)
    bar_len = int(np.median(np.diff(bars)))
    print(f"{total / sr:.1f} s, {tempo:.1f} bpm, {len(bars)} bars of {bar_len / sr:.2f} s")
    if total >= target:
        sf.write(a.dst, y.T, sr)
        print("already long enough; copied")
        return
    feats = bar_features(mono, sr, bars)
    cands = jump_candidates(feats)
    if not cands:
        sys.exit("no loop points found (track too short or no steady beat)")
    loops = plan_loops(cands, bars, total, target, bar_len)
    out, pieces = render(y, sr, bars, loops)
    # Trim any overshoot off the start (the fade-in covers it) so the real ending lands on the target.
    trim = max(0, out.shape[1] - target)
    out = out[:, trim:]
    print(f"trimmed {trim / sr:.2f} s off the start")
    sf.write(a.dst, out.T, sr, subtype="PCM_16")
    seams = [{"from": round(s / sr, 2), "to": round(e / sr, 2)} for s, e in pieces]
    loops_info = [{"score": round(s, 3), "fromBar": i, "toBar": j, "loopSeconds": round(float(bars[j] - bars[i]) / sr, 2), "repeats": k} for (s, i, j), k in loops]
    print(f"-> {out.shape[1] / sr:.1f} s (target {a.seconds:.1f}); loops {loops_info}")
    if a.report:
        with open(a.report, "w") as f:
            json.dump({"tempo": tempo, "barSeconds": round(bar_len / sr, 3), "loops": loops_info, "pieces": seams}, f, indent=1)


if __name__ == "__main__":
    main()
