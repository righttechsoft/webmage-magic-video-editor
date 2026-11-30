import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Overlay } from '@magic-video/core';
import { Card, GrowRow, Middle, Pill, Pop, useReveal } from './anim';
import { Bars, Callout, Chips, Compare, Crosses, Flow, MascotCue, Question, Search, Stat, Strike, Wireframe } from './cards';
import { Icon, Mascot } from './magic';
import { Section, SeriesCard } from './scenes';
import { headline, useKit, useTheme, useVoiceOnly, zoneStyle } from './theme';

type Of<K extends Overlay['kind']> = Extract<Overlay, { kind: K }>;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/* ---------- icons ---------- */

const TargetIcon: React.FC<{ size?: number; pulse: number }> = ({ size = 92, pulse }) => {
  const theme = useTheme();
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ transform: `scale(${1 + 0.06 * pulse})` }}>
      <circle cx="50" cy="50" r="44" fill="none" stroke={theme.accent} strokeWidth="6" opacity="0.35" />
      <circle cx="50" cy="50" r="30" fill="none" stroke={theme.accent} strokeWidth="6" opacity="0.65" />
      <circle cx="50" cy="50" r="14" fill={theme.accent} />
    </svg>
  );
};

const NetworkIcon: React.FC<{ size?: number; pulse: number }> = ({ size = 92, pulse }) => {
  const theme = useTheme();
  const nodes: [number, number][] = [[50, 22], [20, 60], [80, 60], [50, 82], [50, 52]];
  const links: [number, number][] = [[0, 4], [1, 4], [2, 4], [3, 4], [1, 3], [2, 3]];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      {links.map(([a, b], i) => (
        <line key={i} x1={nodes[a]![0]} y1={nodes[a]![1]} x2={nodes[b]![0]} y2={nodes[b]![1]}
          stroke={theme.accent2} strokeWidth="3" opacity={0.5 + 0.4 * pulse} />
      ))}
      {nodes.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 4 ? 10 : 8} fill={i === 4 ? theme.accent : theme.accent2} />
      ))}
    </svg>
  );
};

const ShieldIcon: React.FC<{ size?: number }> = ({ size = 96 }) => {
  const theme = useTheme();
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <defs>
        <linearGradient id="shield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={theme.accent} />
          <stop offset="1" stopColor={theme.accent2} />
        </linearGradient>
      </defs>
      <path d="M50 6 L88 20 V50 C88 74 70 90 50 96 C30 90 12 74 12 50 V20 Z" fill="url(#shield)" />
      <path d="M32 52 L45 65 L70 36" fill="none" stroke={theme.dark} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/* ---------- overlays ---------- */

/** A browser window whose page assembles itself block by block, with an "AI" chip popping on. */
const BrowserBuild: React.FC<{ o: Of<'browserBuild'> }> = ({ o }) => {
  const theme = useTheme();
  const block = (i: number) => useReveal(o.start, o.start + 0.35 + i * 0.22, { damping: 18 });
  const bars = [block(0), block(1), block(2), block(3), block(4), block(5)];
  const chip = useReveal(o.start, o.chipAt, { damping: 9, stiffness: 180 });
  const frame = useCurrentFrame();
  const glow = 0.5 + 0.5 * Math.sin(frame / 5);
  const reveal = (p: number): React.CSSProperties => ({ opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * 18}px) scaleY(${0.7 + 0.3 * p})` });
  return (
    <Pop from="left" style={{ ...zoneStyle('left'), top: 190 }}>
      <Card style={{ padding: 0, overflow: 'visible' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 22px', borderBottom: `1px solid ${theme.stroke}` }}>
          {['#FF6B6B', '#FFD166', '#5BE38A'].map((c) => (
            <div key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c, opacity: 0.85 }} />
          ))}
          <div style={{ marginLeft: 14, flex: 1, padding: '5px 16px', borderRadius: 999, background: 'rgba(255,255,255,0.1)', fontSize: 20, color: theme.muted, fontFamily: theme.font }}>
            {o.url}
          </div>
        </div>
        <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ ...reveal(bars[0]!), display: 'flex', gap: 12, alignItems: 'center' }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: theme.gradient }} />
            {[70, 56, 64].map((w, i) => (
              <div key={i} style={{ width: w, height: 12, borderRadius: 6, background: 'rgba(255,255,255,0.3)' }} />
            ))}
          </div>
          <div style={{ ...reveal(bars[1]!), height: 128, borderRadius: 18, background: 'linear-gradient(135deg, rgba(91,227,138,0.85), rgba(76,201,240,0.85))', padding: 22, display: 'flex', flexDirection: 'column', gap: 12, justifyContent: 'center' }}>
            <div style={{ width: '70%', height: 18, borderRadius: 9, background: 'rgba(11,16,32,0.75)' }} />
            <div style={{ width: '45%', height: 12, borderRadius: 6, background: 'rgba(11,16,32,0.45)' }} />
          </div>
          <div style={{ display: 'flex', gap: 14 }}>
            {[2, 3, 4].map((n) => (
              <div key={n} style={{ ...reveal(bars[n]!), flex: 1, height: 96, borderRadius: 14, background: 'rgba(255,255,255,0.12)', border: `1px solid ${theme.stroke}`, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ width: 28, height: 28, borderRadius: 8, background: theme.accent2, opacity: 0.8 }} />
                <div style={{ width: '70%', height: 9, borderRadius: 5, background: 'rgba(255,255,255,0.35)' }} />
              </div>
            ))}
          </div>
        </div>
        <div style={{ position: 'absolute', top: -34, right: -26, transform: `scale(${chip}) rotate(${(1 - chip) * -20}deg)` }}>
          <Pill style={{ background: theme.gradient, color: theme.dark, fontSize: 46, padding: '10px 30px', boxShadow: `0 0 ${24 + 26 * glow}px rgba(91,227,138,0.75)` }}>
            ✦ {o.chip}
          </Pill>
        </div>
      </Card>
    </Pop>
  );
};

/** A big keyword with an icon and a highlighter swipe underneath. */
const Keyword: React.FC<{ o: Of<'keyword'> }> = ({ o }) => {
  const theme = useTheme();
  const swipe = useReveal(o.start, o.start + 0.25, { damping: 20 });
  const frame = useCurrentFrame();
  const pulse = 0.5 + 0.5 * Math.sin(frame / 4);
  const top = o.side === 'center' ? 770 : 380;
  const middle = useVoiceOnly() && o.side === 'center';
  const card = (
      <Card style={{ padding: '26px 34px', display: 'flex', alignItems: 'center', gap: 28 }}>
        {o.icon === 'target' ? <TargetIcon pulse={pulse} /> : o.icon === 'network' ? <NetworkIcon pulse={pulse} /> : <Icon name={o.icon} size={80} style={{ transform: `scale(${1 + 0.06 * pulse})` }} />}
        <div>
          <div style={{ ...headline(theme, 60), lineHeight: 1.05 }}>{o.text}</div>
          <div style={{ height: 10, borderRadius: 5, marginTop: 8, background: theme.gradient, width: `${Math.min(1, swipe) * 100}%` }} />
          {o.sub ? <div style={{ fontSize: 28, color: theme.muted, marginTop: 12 }}>{o.sub}</div> : null}
        </div>
      </Card>
  );
  return middle ? (
    <Middle>
      <Pop from="up" style={{ position: 'relative' }}>{card}</Pop>
    </Middle>
  ) : (
    <Pop from={o.side === 'left' ? 'left' : o.side === 'right' ? 'right' : 'up'} style={{ ...zoneStyle(o.side), top }}>{card}</Pop>
  );
};

const Badge: React.FC<{ o: Of<'badge'> }> = ({ o }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const glow = 0.5 + 0.5 * Math.sin(frame / 5);
  return (
    <Pop from="right" style={{ ...zoneStyle('right'), top: 200 }}>
      <Card style={{ padding: 36 }}>
        <Pill style={{ background: theme.gradient, color: theme.dark, fontSize: 38, letterSpacing: 6, fontWeight: 900, boxShadow: `0 0 ${16 + 22 * glow}px ${theme.glow}` }}>
          {o.tag}
        </Pill>
        <div style={{ ...headline(theme, 60), lineHeight: 1.1, margin: '22px 0 26px' }}>{o.title}</div>
        <div style={{ display: 'flex', gap: 14 }}>
          {o.chips.map((c) => (
            <BadgeChip key={c.text} start={o.start} at={c.at} text={c.text} />
          ))}
        </div>
      </Card>
    </Pop>
  );
};

const BadgeChip: React.FC<{ start: number; at: number; text: string }> = ({ start, at, text }) => {
  const theme = useTheme();
  const p = useReveal(start, at, { damping: 10, stiffness: 190 });
  return (
    <Pill style={{ border: `2px solid ${theme.accent}`, color: theme.accent, fontSize: 30, opacity: Math.min(1, p * 2), transform: `scale(${0.6 + 0.4 * p})` }}>
      {text}
    </Pill>
  );
};

const LowerThird: React.FC<{ o: Of<'lowerThird'> }> = ({ o }) => {
  const theme = useTheme();
  const bar = useReveal(o.start, o.start + 0.05, { damping: 20 });
  return (
    <Pop from="left" style={{ position: 'absolute', left: 70, bottom: 150 }}>
      <Card style={{ padding: '22px 40px 22px 34px', display: 'flex', gap: 26, alignItems: 'center' }}>
        <div style={{ width: 8, height: 100 * Math.min(1, bar), borderRadius: 4, background: theme.gradient }} />
        <div>
          <div style={{ ...headline(theme, 62), lineHeight: 1 }}>{o.name}</div>
          <div style={{ fontSize: 34, color: theme.accent, fontWeight: 600, marginTop: 8 }}>{o.title}</div>
        </div>
      </Card>
    </Pop>
  );
};

const Steps: React.FC<{ o: Of<'steps'> }> = ({ o }) => {
  const theme = useTheme();
  return (
    <Pop from="left" style={{ ...zoneStyle('left'), top: 190 }}>
      <Card style={{ padding: 34 }}>
        {o.items.map((it, i) => (
          <GrowRow key={it.text} start={o.start} at={it.at} first={i === 0}>
            <div style={{ width: 62, height: 62, flex: 'none', borderRadius: 31, background: theme.gradient, color: theme.dark, fontSize: 36, fontWeight: 900, display: 'grid', placeItems: 'center' }}>
              {i + 1}
            </div>
            <div style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.15 }}>{it.text}</div>
          </GrowRow>
        ))}
      </Card>
    </Pop>
  );
};

const ProgramBadge: React.FC<{ o: Of<'programBadge'> }> = ({ o }) => {
  const theme = useTheme();
  const kit = useKit();
  const frame = useCurrentFrame();
  const spark = (phase: number) => 0.4 + 0.6 * Math.max(0, Math.sin(frame / 4 + phase));
  return (
    <Pop from="right" style={{ ...zoneStyle('right'), top: 260 }}>
      <Card style={{ padding: '30px 34px', display: 'flex', alignItems: 'center', gap: 24 }}>
        {kit?.mascots.icon ? <Mascot name="icon" height={96} float={3} /> : <ShieldIcon size={84} />}
        <div>
          <div style={{ ...headline(theme, 58), lineHeight: 1 }}>{o.title}</div>
          <div style={{ fontSize: 29, color: theme.accent, fontWeight: 700, marginTop: 8 }}>{o.subtitle}</div>
        </div>
        <div style={{ position: 'absolute', top: 10, right: 20, fontSize: 28, color: theme.accent, opacity: spark(0) }}>✦</div>
      </Card>
    </Pop>
  );
};

const CheckMark: React.FC<{ start: number; at: number }> = ({ start, at }) => {
  const theme = useTheme();
  const p = useReveal(start, at, { damping: 14 });
  const draw = interpolate(p, [0.2, 0.9], [1, 0], clamp);
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" style={{ flex: 'none' }}>
      <circle cx="32" cy="32" r="30" fill={theme.accent} />
      <path d="M18 33 L28 43 L47 22" fill="none" stroke={theme.dark} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="50" strokeDashoffset={50 * draw} />
    </svg>
  );
};

const Checks: React.FC<{ o: Of<'checks'> }> = ({ o }) => {
  const theme = useTheme();
  const side = o.side === 'center' ? 'left' : o.side;
  const middle = useVoiceOnly() && o.side === 'center';
  const card = (
      <Card style={{ padding: middle ? '38px 48px' : 34, ...(middle ? { minWidth: 760 } : {}) }}>
        {o.title ? <div style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 600, fontSize: 24, letterSpacing: 4, textTransform: 'uppercase', color: theme.gold, marginBottom: 14 }}>✦ {o.title}</div> : null}
        {o.items.map((it, i) => (
          <GrowRow key={it.text} start={o.start} at={it.at} first={i === 0}>
            <CheckMark start={o.start} at={it.at} />
            <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: -0.5 }}>{it.text}</div>
          </GrowRow>
        ))}
      </Card>
  );
  return middle ? (
    <Middle>
      <Pop from="up" style={{ position: 'relative' }}>{card}</Pop>
    </Middle>
  ) : (
    <Pop from={side} style={{ ...zoneStyle(side), top: 260 }}>{card}</Pop>
  );
};

/** A spinning starburst with the offer in it. */
const Burst: React.FC<{ o: Of<'burst'> }> = ({ o }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = useReveal(o.start, o.start, { damping: 8, stiffness: 170 });
  const points = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 === 0 ? 232 : 196;
    return `${250 + r * Math.cos(a)},${250 + r * Math.sin(a)}`;
  }).join(' ');
  return (
    <div style={{ ...zoneStyle('right'), top: 190, display: 'flex', justifyContent: 'center' }}>
      <Pop from="scale">
        <div style={{ position: 'relative', width: 500, height: 500, transform: `scale(${pop}) rotate(${-8 + Math.sin(frame / (fps / 2)) * 2}deg)` }}>
          <svg width="500" height="500" viewBox="0 0 500 500" style={{ position: 'absolute', transform: `rotate(${frame * 1.2}deg)`, filter: 'drop-shadow(0 20px 40px rgba(0,0,0,0.5))' }}>
            <defs>
              <linearGradient id="burst" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor={theme.accent} />
                <stop offset="1" stopColor={theme.accent2} />
              </linearGradient>
            </defs>
            <polygon points={points} fill="url(#burst)" />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', color: theme.dark, fontFamily: theme.font, fontWeight: 900, fontSize: 92, lineHeight: 0.95, letterSpacing: -2 }}>
            {o.text.split(' ').map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
        </div>
      </Pop>
    </div>
  );
};

const ArrowCue: React.FC<{ o: Of<'arrowCue'> }> = ({ o }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const bounce = Math.abs(Math.sin(frame / 7)) * 18;
  return (
    <Pop from="up" style={{ position: 'absolute', right: 80, bottom: 70 }}>
      <Card style={{ padding: '20px 34px', display: 'flex', alignItems: 'center', gap: 22 }}>
        <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: -0.5 }}>{o.text}</div>
        <svg width="52" height="60" viewBox="0 0 52 60" style={{ transform: `translateY(${bounce}px)` }}>
          <path d="M26 6 V46 M8 30 L26 50 L44 30" fill="none" stroke={theme.accent} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Card>
    </Pop>
  );
};

export const OverlayView: React.FC<{ overlay: Overlay }> = ({ overlay: o }) => {
  switch (o.kind) {
    case 'browserBuild': return <BrowserBuild o={o} />;
    case 'keyword': return <Keyword o={o} />;
    case 'badge': return <Badge o={o} />;
    case 'lowerThird': return <LowerThird o={o} />;
    case 'steps': return <Steps o={o} />;
    case 'programBadge': return <ProgramBadge o={o} />;
    case 'checks': return <Checks o={o} />;
    case 'burst': return <Burst o={o} />;
    case 'arrowCue': return <ArrowCue o={o} />;
    case 'stat': return <Stat o={o} />;
    case 'crosses': return <Crosses o={o} />;
    case 'strike': return <Strike o={o} />;
    case 'section': return <Section o={o} />;
    case 'seriesCard': return <SeriesCard o={o} />;
    case 'chips': return <Chips o={o} />;
    case 'compare': return <Compare o={o} />;
    case 'flow': return <Flow o={o} />;
    case 'question': return <Question o={o} />;
    case 'bars': return <Bars o={o} />;
    case 'search': return <Search o={o} />;
    case 'wireframe': return <Wireframe o={o} />;
    case 'callout': return <Callout o={o} />;
    case 'mascot': return <MascotCue o={o} />;
  }
};
