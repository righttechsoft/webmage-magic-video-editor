import { createContext, useContext, type CSSProperties } from 'react';

/** Everything a graphic needs to look like it belongs to a channel or series. */
export interface Theme {
  accent: string;
  accent2: string;
  gradient: string;
  ink: string;
  dark: string;
  muted: string;
  card: string;
  stroke: string;
  /** Body text. */
  font: string;
  /** Big numbers and titles. */
  display: string;
  /** Warning / "no" colour for crosses and strike-throughs. */
  danger: string;
  /** Sparkle and highlight colour. */
  gold: string;
  glow: string;
  /** Faint halo around cards. */
  glowSoft: string;
}

/** Studio: dark glass cards with a green-to-cyan accent, on system fonts (no font files needed). */
export const studioTheme: Theme = {
  accent: '#5BE38A',
  accent2: '#4CC9F0',
  gradient: 'linear-gradient(135deg, #5BE38A 0%, #4CC9F0 100%)',
  ink: '#FFFFFF',
  dark: '#0B1020',
  muted: 'rgba(255,255,255,0.74)',
  card: 'rgba(14, 12, 36, 0.74)',
  stroke: 'rgba(255,255,255,0.18)',
  font: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
  display: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
  danger: '#FF6B6B',
  gold: '#FFD166',
  glow: 'rgba(91,227,138,0.7)',
  glowSoft: 'rgba(0,0,0,0)',
};

/** Magic: deep-space navy, violet and magenta spell colours with rune-teal (looks best with Sora + Unbounded loaded by the kit). */
export const magicTheme: Theme = {
  accent: '#2dd4bf',
  accent2: '#a855f7',
  gradient: 'linear-gradient(100deg, #22d3ee, #a855f7 55%, #ec4899)',
  ink: '#FFFFFF',
  dark: '#060d1f',
  muted: 'rgba(255,255,255,0.8)',
  card: 'rgba(8, 14, 42, 0.84)',
  stroke: 'rgba(150, 130, 255, 0.42)',
  font: '"Sora", "Segoe UI", sans-serif',
  display: '"Unbounded", "Sora", sans-serif',
  danger: '#ff5c8a',
  gold: '#f2c94c',
  glow: 'rgba(168,85,247,0.65)',
  glowSoft: 'rgba(168,85,247,0.2)',
};

export const THEMES = { studio: studioTheme, magic: magicTheme } as const;
export type ThemeName = keyof typeof THEMES;

/** The studio theme, for code that has no theme context (the default). */
export const theme = studioTheme;

export const ThemeContext = createContext<Theme>(studioTheme);
export const useTheme = (): Theme => useContext(ThemeContext);

/** The series kit's per-render assets: mascot art by key and where this video sits in the series. */
export interface KitContextValue {
  seriesName: string;
  day: number;
  total: number;
  mascots: Record<string, string>;
}

export const KitContext = createContext<KitContextValue | undefined>(undefined);
export const useKit = (): KitContextValue | undefined => useContext(KitContext);

/**
 * True in a voice-only video (`plan.presenter: none`): there is no face to sit beside, so centre-side graphics sit in
 * the middle of the frame instead of low under the presenter, and two-card graphics close in towards the centre.
 */
export const VoiceOnlyContext = createContext(false);
export const useVoiceOnly = (): boolean => useContext(VoiceOnlyContext);

/**
 * Overlays sit beside the presenter, whose face and shoulders fill roughly the middle 35% of the
 * 1920px-wide frame. `center` is for graphics that sit over full-screen B-roll.
 */
export const zones = {
  left: { left: 70, width: 640 },
  right: { left: 1250, width: 600 },
  center: { left: 520, width: 880 },
} as const;

export type Side = keyof typeof zones;

export function zoneStyle(side: Side): CSSProperties {
  return { position: 'absolute', left: zones[side].left, width: zones[side].width };
}

/**
 * Style for a big title. A theme with a separate display face (wider than the body font) gets a smaller
 * size so the same words take the same room.
 */
export function headline(theme: Theme, size: number): CSSProperties {
  const wide = theme.display !== theme.font;
  return { fontFamily: theme.display, fontWeight: 800, fontSize: wide ? Math.round(size * 0.74) : size, letterSpacing: wide ? -0.5 : -1 };
}
