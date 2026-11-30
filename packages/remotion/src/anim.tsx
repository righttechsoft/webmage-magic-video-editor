import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useTheme } from './theme';

const SPRING = { damping: 15, stiffness: 140, mass: 0.8 };

/** 0 -> 1 spring (may overshoot) that starts at absolute time `at`; `start` is the overlay's start. */
export function useReveal(start: number, at: number, config: Partial<typeof SPRING> = {}): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - Math.round((at - start) * fps), fps, config: { ...SPRING, ...config } });
}

type From = 'left' | 'right' | 'up' | 'down' | 'scale';

const OFFSET: Record<From, [number, number]> = {
  left: [-90, 0],
  right: [90, 0],
  up: [0, -60],
  down: [0, 60],
  scale: [0, 0],
};

/** Springs its children in when the overlay's Sequence begins and fades them out at its end. */
export const Pop: React.FC<{
  children: React.ReactNode;
  from?: From;
  style?: React.CSSProperties;
  /** Seconds after the Sequence starts before this enters (for a second card in the same overlay). */
  delay?: number;
}> = ({ children, from = 'scale', style, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const enter = spring({ frame: frame - Math.round(delay * fps), fps, config: SPRING });
  const exit = interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
  });
  const [dx, dy] = OFFSET[from];
  const opacity = interpolate(enter, [0, 0.35], [0, 1], { extrapolateRight: 'clamp' }) * exit;
  const scale = (0.9 + 0.1 * enter) * (0.97 + 0.03 * exit);
  return (
    <div
      style={{
        ...style,
        opacity,
        transform: `translate(${dx * (1 - enter)}px, ${dy * (1 - enter)}px) scale(${scale})`,
      }}
    >
      {children}
    </div>
  );
};

/**
 * Centres its children in the frame (voice-only layouts); put a `position: relative` Pop inside. Cards sized to sit
 * beside a presenter are scaled up, since they have the whole frame to themselves.
 */
export const Middle: React.FC<{ children: React.ReactNode; gap?: number; scale?: number }> = ({ children, gap = 0, scale = 1.4 }) => (
  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap, transform: `scale(${scale})` }}>{children}</div>
  </div>
);

/** Dark glass card used by most overlays. */
export const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({
  children,
  style,
}) => {
  const theme = useTheme();
  return (
    <div
      style={{
        position: 'relative',
        background: theme.card,
        border: `1.5px solid ${theme.stroke}`,
        borderRadius: 28,
        boxShadow: `0 24px 60px rgba(0,0,0,0.45), 0 0 46px ${theme.glowSoft}`,
        backdropFilter: 'blur(14px)',
        color: theme.ink,
        fontFamily: theme.font,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export const Pill: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({
  children,
  style,
}) => {
  const theme = useTheme();
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 22px',
        borderRadius: 999,
        fontFamily: theme.font,
        fontWeight: 700,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/**
 * A list row that slides in at `at`. Its height grows with the reveal, so the card around a list
 * expands row by row instead of showing an empty box first.
 */
export const GrowRow: React.FC<{ start: number; at: number; first: boolean; children: React.ReactNode }> = ({ start, at, first, children }) => {
  const p = useReveal(start, at, { damping: 14 });
  const grow = Math.min(1, p);
  return (
    <div style={{ overflow: 'hidden', maxHeight: 240 * grow, paddingTop: first ? 0 : 30 * grow }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 22, opacity: Math.min(1, p * 2), transform: `translateX(${(1 - p) * -60}px)` }}>
        {children}
      </div>
    </div>
  );
};
