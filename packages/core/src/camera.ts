import type { Shot } from './plan.js';

export interface CameraState {
  /** Total zoom of the source frame (1 = whole frame). */
  scale: number;
  /** -1 = left edge of the source, 0 = centred, 1 = right edge. */
  panX: number;
}

/** How long an "ease" entrance or exit takes. */
export const EASE_SECONDS = 0.4;

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

const mix = (a: CameraState, b: CameraState, k: number): CameraState => ({
  scale: a.scale + (b.scale - a.scale) * k,
  panX: a.panX + (b.panX - a.panX) * k,
});

/** The framing a shot has reached at time `t`, drifting linearly if it has an end value. */
function within(shot: Shot, t: number): CameraState {
  const k = Math.min(1, Math.max(0, (t - shot.start) / (shot.end - shot.start)));
  return {
    scale: shot.scale + ((shot.scaleEnd ?? shot.scale) - shot.scale) * k,
    panX: shot.panX + ((shot.panXEnd ?? shot.panX) - shot.panX) * k,
  };
}

/** Camera framing at time `t` (seconds) for a list of non-overlapping shots over a base framing. */
export function cameraAt(t: number, shots: Shot[], base: CameraState): CameraState {
  const sorted = [...shots].sort((a, b) => a.start - b.start);
  const active = sorted.find((s) => t >= s.start && t < s.end);
  if (active) {
    const here = within(active, t);
    if (active.enter === 'ease') {
      const k = (t - active.start) / EASE_SECONDS;
      if (k < 1) return mix(cameraAt(active.start - 1e-6, shots, base), here, smooth(k));
    }
    return here;
  }
  const prev = [...sorted].reverse().find((s) => s.end <= t);
  if (prev && prev.exit === 'ease') {
    const k = (t - prev.end) / EASE_SECONDS;
    if (k < 1) return mix(within(prev, prev.end), base, smooth(k));
  }
  return base;
}

/**
 * Where the source is cropped for a framing: top-left corner of the visible window, in source pixels.
 * `top` keeps the top edge pinned (so only the bottom is cropped away); `center` crops evenly.
 */
export function cropOrigin(
  state: CameraState,
  anchor: 'top' | 'center',
  width = 1920,
  height = 1080,
): { x: number; y: number } {
  const slackX = width - width / state.scale;
  const slackY = height - height / state.scale;
  return { x: (slackX / 2) * (1 + state.panX), y: anchor === 'top' ? 0 : slackY / 2 };
}
