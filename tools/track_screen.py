"""Tracks the four corners of a bright, flat screen (e.g. a white laptop display) through a video clip.

Writes JSON: {width, height, fps, frames: [[[x, y] * 4], ...]} with corners ordered TL, TR, BR, BL in pixels.
Classical computer vision only: threshold the bright screen, fit a straight line to each side of its outline,
intersect the lines for sub-pixel corners, then smooth over time.

Usage: python track_screen.py clip.mp4 out.json [--thresh 160] [--grow 2.5] [--debug sheet.png]
"""
import argparse
import json

import cv2
import numpy as np


def order(pts):
    """TL, TR, BR, BL for four points."""
    pts = np.array(pts, dtype=np.float64)
    s = pts.sum(axis=1)
    d = pts[:, 0] - pts[:, 1]
    return np.array([pts[np.argmin(s)], pts[np.argmax(d)], pts[np.argmax(s)], pts[np.argmin(d)]])


def intersect(l1, l2):
    """Intersection of two lines given as (vx, vy, x0, y0)."""
    a = np.array([[l1[0], -l2[0]], [l1[1], -l2[1]]])
    b = np.array([l2[2] - l1[2], l2[3] - l1[3]])
    t = np.linalg.solve(a, b)
    return np.array([l1[2] + t[0] * l1[0], l1[3] + t[0] * l1[1]])


def screen_corners(gray, thresh):
    mask = (gray >= thresh).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    if n < 2:
        raise RuntimeError('no bright region found')
    biggest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))  # the lamp shade is bright too, but far smaller
    contour = max(cv2.findContours((labels == biggest).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)
    hull = cv2.convexHull(contour)
    rough = None
    peri = cv2.arcLength(hull, True)
    for eps in np.linspace(0.01, 0.1, 30):
        approx = cv2.approxPolyDP(hull, eps * peri, True)
        if len(approx) == 4:
            rough = order(approx.reshape(-1, 2))
            break
    if rough is None:
        rough = order(cv2.boxPoints(cv2.minAreaRect(hull)))
    # Fit a line to each side from the outline points near it, ignoring points close to the corners.
    pts = contour.reshape(-1, 2).astype(np.float64)
    lines = []
    for i in range(4):
        a, b = rough[i], rough[(i + 1) % 4]
        ab = b - a
        length = np.linalg.norm(ab)
        t = ((pts - a) @ ab) / (length * length)
        dist = np.abs(ab[0] * (pts[:, 1] - a[1]) - ab[1] * (pts[:, 0] - a[0])) / length
        side = pts[(t > 0.1) & (t < 0.9) & (dist < 0.02 * max(gray.shape))]
        if len(side) < 10:
            raise RuntimeError('side too short to fit')
        v = cv2.fitLine(side.astype(np.float32), cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()
        lines.append(v)
    return np.array([intersect(lines[(i - 1) % 4], lines[i]) for i in range(4)])


def grow(corners, px):
    """Pushes each corner outward from the centre so the quad covers the screen's bright edge pixels."""
    c = corners.mean(axis=0)
    d = corners - c
    half = np.linalg.norm(d, axis=1).mean() / np.sqrt(2)
    return c + d * (1 + px / half)


def smooth(track, window=7):
    """Gaussian smoothing over time, keeping the ends honest by padding with the edge values."""
    k = np.exp(-0.5 * (np.arange(-window, window + 1) / (window / 2.5)) ** 2)
    k /= k.sum()
    out = np.empty_like(track)
    for i in range(4):
        for j in range(2):
            padded = np.pad(track[:, i, j], window, mode='edge')
            out[:, i, j] = np.convolve(padded, k, mode='valid')
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('video')
    ap.add_argument('out')
    ap.add_argument('--thresh', type=int, default=160)
    ap.add_argument('--grow', type=float, default=2.5, help='pixels to expand the quad outward')
    ap.add_argument('--debug')
    args = ap.parse_args()

    cap = cv2.VideoCapture(args.video)
    fps = cap.get(cv2.CAP_PROP_FPS)
    width, height = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    frames, track = [], []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        frames.append(frame)
        track.append(grow(screen_corners(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), args.thresh), args.grow))
    raw = np.array(track)
    final = smooth(raw)
    jitter = np.abs(raw - final).max()
    print(f'{len(frames)} frames, {width}x{height} @ {fps:.2f} fps; max raw-vs-smoothed deviation {jitter:.2f}px')
    with open(args.out, 'w') as f:
        json.dump({'width': width, 'height': height, 'fps': fps, 'frames': np.round(final, 2).tolist()}, f)

    if args.debug:
        picks = np.linspace(0, len(frames) - 1, 6).astype(int)
        tiles = []
        for i in picks:
            img = frames[i].copy()
            cv2.polylines(img, [final[i].astype(np.int32)], True, (0, 255, 0), 3)
            for p in final[i]:
                cv2.circle(img, tuple(p.astype(int)), 8, (0, 0, 255), -1)
            tiles.append(cv2.resize(img, (640, int(640 * height / width))))
        rows = [np.hstack(tiles[r * 3 : r * 3 + 3]) for r in range(2)]
        cv2.imwrite(args.debug, np.vstack(rows))


if __name__ == '__main__':
    main()
