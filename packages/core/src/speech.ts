export interface TimedWord {
  start: number;
  end: number;
}

/** Merges word timings into speech intervals; gaps up to `maxGap` seconds count as continuous speech. */
export function speechIntervals(words: TimedWord[], maxGap = 0.5): [number, number][] {
  const out: [number, number][] = [];
  for (const w of [...words].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && w.start - last[1] <= maxGap) last[1] = Math.max(last[1], w.end);
    else out.push([w.start, w.end]);
  }
  return out;
}

export interface MusicEnvelopeSettings {
  duckedVolume: number;
  openVolume: number;
  fadeInSeconds: number;
  fadeOutSeconds: number;
  /** Where the music finishes fading out (an intro bed); it runs to the end of the video when unset. */
  endAt?: number | undefined;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp01(x) ** 2 * (3 - 2 * clamp01(x));

/**
 * Linear music gain at time `t` (seconds): ducked while the presenter speaks, rising to the open
 * level in longer gaps, with fades at the start and at the end (the end of the video, or `endAt`).
 */
/** Music level at `t`: fully ducked within 0.15 s of speech, fully open 0.65 s away. */
function duckedLevel(t: number, speech: [number, number][], m: Pick<MusicEnvelopeSettings, 'duckedVolume' | 'openVolume'>): number {
  let distance = Infinity;
  for (const [s, e] of speech) {
    distance = Math.min(distance, t < s ? s - t : t > e ? t - e : 0);
  }
  const open = smooth((distance - 0.15) / 0.5);
  return m.duckedVolume + (m.openVolume - m.duckedVolume) * open;
}

/** Gain for the closing music cue: silent before `from`, then faded in and ducked under speech; the file brings its own ending. */
export function outroGain(t: number, speech: [number, number][], m: Pick<MusicEnvelopeSettings, 'duckedVolume' | 'openVolume'>, from: number, fadeInSeconds: number): number {
  if (t < from) return 0;
  const fadeIn = fadeInSeconds > 0 ? clamp01((t - from) / fadeInSeconds) : 1;
  return duckedLevel(t, speech, m) * fadeIn;
}

export function musicGain(
  t: number,
  speech: [number, number][],
  m: MusicEnvelopeSettings,
  totalSeconds: number,
): number {
  const level = duckedLevel(t, speech, m);
  const fadeIn = m.fadeInSeconds > 0 ? clamp01(t / m.fadeInSeconds) : 1;
  const end = Math.min(m.endAt ?? totalSeconds, totalSeconds);
  if (t >= end) return 0;
  const fadeOut = m.fadeOutSeconds > 0 ? clamp01((end - t) / m.fadeOutSeconds) : 1;
  return level * fadeIn * fadeOut;
}

/**
 * Gain for the presenter's own audio: 0 inside each muted span (a stray laugh or sigh), 1 elsewhere, with a short linear
 * fade at each edge so the cut doesn't click. Spans are in output seconds.
 */
export function presenterGain(t: number, mute: { start: number; end: number }[], fade = 0.04): number {
  let gain = 1;
  for (const m of mute) {
    if (t <= m.start - fade || t >= m.end + fade) continue;
    const g = t < m.start ? (m.start - t) / fade : t > m.end ? (t - m.end) / fade : 0;
    gain = Math.min(gain, g);
  }
  return gain;
}
