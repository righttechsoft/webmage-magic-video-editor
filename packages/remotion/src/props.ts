import type { Plan } from '@magic-video/core';

export interface BrollSource {
  /** Path relative to the render's public folder. */
  src: string;
  /** A generated clip, or the still used for previews before the clip exists. */
  kind: 'video' | 'image';
}

/** Per-frame corners (TL, TR, BR, BL, in clip pixels) of a screen tracked in a B-roll clip. */
export interface ScreenTrack {
  width: number;
  height: number;
  fps: number;
  frames: [number, number][][];
}

/** A series brand kit as staged for one render: theme name, fonts and mascot art by public path. */
export interface KitProps {
  theme: 'studio' | 'magic';
  seriesName: string;
  total: number;
  fonts: { family: string; weight: number; src: string }[];
  mascots: Record<string, string>;
}

// A `type` alias (not an interface): Remotion requires props assignable to Record<string, unknown>.
export type TalkingHeadProps = {
  plan: Plan;
  /** The presenter's original video, relative to the public folder. Zoom and camera moves are applied at render time. */
  baseSrc: string;
  musicSrc?: string;
  /** Staged closing music cue (`plan.music.outro`), if any. */
  outroSrc?: string;
  /** Speech intervals in seconds, used to duck the music under the presenter. */
  speech: [number, number][];
  /** B-roll media by plan id; entries are absent until a still or clip exists. */
  broll: Record<string, BrollSource>;
  /** Tracked screen corners for B-roll that shows the presenter on a screen, by plan id. */
  screens: Record<string, ScreenTrack>;
  /** Staged sound-effect files by sound name. */
  sfxSrc: Record<string, string>;
  /** Staged screen recordings by screen id; absent until the footage exists (a placeholder shows instead). */
  screenSrc: Record<string, string>;
  kit?: KitProps;
  fps: number;
  durationInFrames: number;
};

/** A vertical short: the talking-head props plus the joined clips' words (for captions) and where each clip sits. */
export type ShortProps = TalkingHeadProps & {
  words: { word: string; start: number; end: number }[];
  spans: { id: string; start: number; end: number; day?: number }[];
  /** Where the last clip ends and the end card begins (seconds). */
  clipsEnd: number;
};
