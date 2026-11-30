import React from 'react';
import { Img, staticFile, useCurrentFrame } from 'remotion';
import type { ICONS } from '@magic-video/core';
import { useKit, useTheme } from './theme';

export type IconName = (typeof ICONS)[number];

/** Stroke paths on a 24x24 grid, so every icon shares one line weight. */
const PATHS: Record<IconName, string[]> = {
  target: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 0 0 0-9z', 'M12 11.2a.8.8 0 1 0 0 1.6a.8.8 0 0 0 0-1.6z'],
  network: ['M12 5v5', 'M12 10l-6 6', 'M12 10l6 6', 'M6 16h12', 'M12 3.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 0 0 0-3.6z', 'M6 14.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 0 0 0-3.6z', 'M18 14.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 0 0 0-3.6z'],
  wand: ['M4 20L15 9', 'M17 3v4', 'M15 5h4', 'M20.5 10.5v3', 'M19 12h3', 'M9 4v2.5', 'M7.75 5.25h2.5'],
  coin: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M14.6 9.2c-.5-1-1.5-1.6-2.6-1.6c-1.4 0-2.6.8-2.6 2c0 3 5.2 1.6 5.2 4.6c0 1.2-1.2 2-2.6 2c-1.1 0-2.1-.6-2.6-1.6', 'M12 6v1.6', 'M12 16.4V18'],
  scroll: ['M7 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8', 'M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z', 'M12 9h5', 'M12 13h5'],
  clock: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M12 7v5l3.2 2'],
  phone: ['M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2z', 'M10.8 18.2h2.4'],
  search: ['M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z', 'M20 20l-4.2-4.2'],
  shield: ['M12 3l8 3v6c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V6z', 'M8.5 12l2.5 2.6l4.6-5.2'],
  star: ['M12 2l2.3 7.2L21.5 12l-7.2 2.8L12 22l-2.3-7.2L2.5 12l7.2-2.8z'],
  bolt: ['M13 2L4.5 13.5H11L10 22l9-12H12.5z'],
  crown: ['M3 8l4.2 4L12 5l4.8 7L21 8l-2 11H5z'],
  book: ['M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z', 'M4 20a2 2 0 0 1 2-2h13', 'M9 7.5h6'],
  sparkle: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', 'M19 16.5l.7 1.8l1.8.7l-1.8.7l-.7 1.8l-.7-1.8l-1.8-.7l1.8-.7z'],
  key: ['M8 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z', 'M12 12h9', 'M18 12v3.5', 'M15 12v2.5'],
  chat: ['M4 5h16v11H9.5L4 20.5z', 'M8.5 9.5h7', 'M8.5 12.5h4'],
};

export const Icon: React.FC<{ name: IconName; size?: number; color?: string; width?: number; style?: React.CSSProperties }> = ({ name, size = 64, color, width = 1.8, style }) => {
  const theme = useTheme();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? theme.accent} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none', ...style }}>
      {PATHS[name].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
};

/** Deterministic 0-1 value from an integer seed, so sparkles sit in the same place on every render. */
const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Four-point stars that twinkle at fixed spots inside a box. They sit in a pointer-events-free layer. */
export const Sparkles: React.FC<{ seed?: number; count?: number; color?: string; size?: [number, number]; style?: React.CSSProperties }> = ({ seed = 1, count = 6, color, size = [10, 24], style }) => {
  const frame = useCurrentFrame();
  const theme = useTheme();
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible', ...style }}>
      {Array.from({ length: count }, (_, i) => {
        const r = (k: number) => rand(seed * 101 + i * 7 + k);
        const s = size[0] + r(3) * (size[1] - size[0]);
        const tw = 0.5 + 0.5 * Math.sin(frame / (5 + r(4) * 5) + r(5) * 6.28);
        return (
          <svg key={i} width={s} height={s} viewBox="0 0 24 24" style={{ position: 'absolute', left: `${r(1) * 100}%`, top: `${r(2) * 100}%`, opacity: 0.25 + 0.75 * tw, transform: `translate(-50%,-50%) scale(${0.6 + 0.5 * tw}) rotate(${r(6) * 40}deg)` }}>
            <path d="M12 0l2.4 9.6L24 12l-9.6 2.4L12 24l-2.4-9.6L0 12l9.6-2.4z" fill={color ?? theme.gold} />
          </svg>
        );
      })}
    </div>
  );
};

/** A slowly turning ring of ticks and diamonds, like the circle a mage stands in. */
export const RuneRing: React.FC<{ size: number; color?: string; speed?: number; style?: React.CSSProperties }> = ({ size, color, speed = 0.25, style }) => {
  const frame = useCurrentFrame();
  const theme = useTheme();
  const c = color ?? theme.accent2;
  return (
    <svg width={size} height={size} viewBox="0 0 400 400" style={{ position: 'absolute', ...style }}>
      <g transform={`rotate(${frame * speed} 200 200)`} fill="none" stroke={c} strokeWidth="2.2" opacity="0.8">
        <circle cx="200" cy="200" r="190" strokeDasharray="2 10" />
        <circle cx="200" cy="200" r="168" opacity="0.7" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M200 4 l6 10 l-6 10 l-6 -10z" fill={c} transform={`rotate(${i * 30} 200 200)`} />
        ))}
      </g>
      <g transform={`rotate(${-frame * speed * 1.6} 200 200)`} fill="none" stroke={c} strokeWidth="1.6" opacity="0.5">
        <circle cx="200" cy="200" r="140" strokeDasharray="22 14" />
      </g>
    </svg>
  );
};

/** One of the kit's mascot images, bobbing gently. Renders nothing if the kit has no art for it. */
export const Mascot: React.FC<{ name: string; height: number; float?: number; flip?: boolean; style?: React.CSSProperties }> = ({ name, height, float = 8, flip, style }) => {
  const kit = useKit();
  const frame = useCurrentFrame();
  const theme = useTheme();
  const src = kit?.mascots[name];
  if (!src) return null;
  return (
    <Img
      src={staticFile(src)}
      style={{
        height,
        width: 'auto',
        transform: `translateY(${Math.sin(frame / 12) * float}px) scaleX(${flip ? -1 : 1})`,
        filter: `drop-shadow(0 18px 28px rgba(0,0,0,0.5)) drop-shadow(0 0 26px ${theme.glow})`,
        ...style,
      }}
    />
  );
};
