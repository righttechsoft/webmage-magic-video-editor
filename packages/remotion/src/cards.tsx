import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Overlay } from '@magic-video/core';
import { Card, GrowRow, Middle, Pill, Pop, useReveal } from './anim';
import { Icon, Mascot, Sparkles, type IconName } from './magic';
import { headline, useTheme, useVoiceOnly, zoneStyle, type Side } from './theme';

type Of<K extends Overlay['kind']> = Extract<Overlay, { kind: K }>;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/** Where a card of this side sits: beside the presenter, or low in the frame over B-roll. */
const place = (side: Side, top = 210) => ({
  style: { ...zoneStyle(side), top: side === 'center' ? 700 : top },
  from: (side === 'left' ? 'left' : side === 'right' ? 'right' : 'up') as 'left' | 'right' | 'up',
});

/** Small caps label in the mono face, used as a section marker above titles. */
const Eyebrow: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color }) => {
  const theme = useTheme();
  return (
    <div style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 600, fontSize: 24, letterSpacing: 4, textTransform: 'uppercase', color: color ?? theme.gold, marginBottom: 14 }}>
      ✦ {children}
    </div>
  );
};

/** Text typed out over `seconds` from `at`, with a blinking caret while it is still going. */
export function useTyped(text: string, start: number, at: number, seconds: number): { shown: string; done: boolean } {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(frame, [Math.round((at - start) * fps), Math.round((at - start + seconds) * fps)], [0, 1], clamp);
  return { shown: text.slice(0, Math.round(text.length * p)), done: p >= 1 };
}

const CrossMark: React.FC<{ start: number; at: number; size?: number }> = ({ start, at, size = 64 }) => {
  const theme = useTheme();
  const p = useReveal(start, at, { damping: 12 });
  const draw = interpolate(p, [0.2, 0.9], [1, 0], clamp);
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ flex: 'none', transform: `scale(${0.7 + 0.3 * Math.min(1, p)})` }}>
      <circle cx="32" cy="32" r="30" fill={theme.danger} />
      <path d="M21 21 L43 43 M43 21 L21 43" fill="none" stroke={theme.dark} strokeWidth="7" strokeLinecap="round" strokeDasharray="32" strokeDashoffset={32 * draw} />
    </svg>
  );
};

export const Stat: React.FC<{ o: Of<'stat'> }> = ({ o }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { style, from } = place(o.side, 230);
  const m = /^(\D*)([\d,.]+)(.*)$/.exec(o.value);
  const target = m ? Number((m[2] ?? '0').replace(/,/g, '')) : 0;
  const t = easeOut((frame - 0.15 * fps) / (1.0 * fps));
  const shown = m ? `${m[1]}${Math.round(target * t).toLocaleString('en-US')}${m[3]}` : o.value;
  return (
    <Pop from={from} style={style}>
      <Card style={{ padding: '30px 40px 34px', textAlign: 'center' }}>
        <Sparkles seed={3} count={8} />
        <div style={{ ...headline(theme, 168), lineHeight: 1.05, backgroundImage: theme.gradient, WebkitBackgroundClip: 'text', color: 'transparent', filter: `drop-shadow(0 0 24px ${theme.glow})` }}>{shown}</div>
        <div style={{ fontSize: 40, fontWeight: 700, marginTop: 8 }}>{o.label}</div>
        {o.sub ? <div style={{ fontSize: 26, color: theme.muted, marginTop: 8 }}>{o.sub}</div> : null}
      </Card>
    </Pop>
  );
};

export const Crosses: React.FC<{ o: Of<'crosses'> }> = ({ o }) => {
  const theme = useTheme();
  const { style, from } = place(o.side, 230);
  return (
    <Pop from={from} style={style}>
      <Card style={{ padding: 34 }}>
        {o.title ? <Eyebrow color={theme.danger}>{o.title}</Eyebrow> : null}
        {o.items.map((it, i) => (
          <GrowRow key={it.text} start={o.start} at={it.at} first={i === 0}>
            <CrossMark start={o.start} at={it.at} />
            <div style={{ fontSize: 38, fontWeight: 700, lineHeight: 1.15 }}>{it.text}</div>
          </GrowRow>
        ))}
      </Card>
    </Pop>
  );
};

export const Strike: React.FC<{ o: Of<'strike'> }> = ({ o }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { style, from } = place(o.side, 260);
  const typed = useTyped(o.text, o.start, o.start + 0.25, Math.min(1.6, o.text.length * 0.045));
  const text = o.typed ? typed.shown : o.text;
  const slash = easeOut((frame - Math.round((o.strikeAt - o.start) * fps)) / 8);
  const struck = slash > 0;
  const stamp = useReveal(o.start, o.strikeAt + 0.12, { damping: 9, stiffness: 190 });
  return (
    <Pop from={from} style={style}>
      <Card style={{ padding: '30px 36px', borderColor: struck ? theme.danger : undefined }}>
        <div style={{ position: 'relative', display: 'inline-block', maxWidth: '100%' }}>
          <div style={{ ...headline(theme, 54), lineHeight: 1.18, opacity: struck ? 0.65 : 1, minHeight: o.typed ? '1.18em' : undefined }}>
            {/* The line is a background on the text itself, so it is drawn across every wrapped line at once. */}
            <span style={{ background: `linear-gradient(${theme.danger}, ${theme.danger}) no-repeat 0 58% / ${slash * 100}% 9px`, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone', filter: struck ? `drop-shadow(0 0 8px ${theme.danger})` : undefined }}>{text}</span>
            {o.typed && !typed.done ? <span style={{ color: theme.accent }}>|</span> : null}
          </div>
        </div>
        {o.sub ? <div style={{ fontSize: 28, color: theme.muted, marginTop: 14 }}>{o.sub}</div> : null}
        {struck ? (
          <div style={{ position: 'absolute', top: -22, right: -18, transform: `scale(${stamp}) rotate(${(1 - stamp) * 25}deg)` }}>
            <CrossMark start={o.start} at={o.strikeAt} size={72} />
          </div>
        ) : null}
      </Card>
    </Pop>
  );
};

export const Chips: React.FC<{ o: Of<'chips'> }> = ({ o }) => {
  const theme = useTheme();
  const { style, from } = place(o.side, 250);
  const middle = useVoiceOnly() && o.side === 'center';
  const card = (
      <Card style={{ padding: '28px 30px 32px', ...(middle ? { maxWidth: 1100 } : {}) }}>
        <Sparkles seed={5} count={5} />
        {o.title ? <Eyebrow>{o.title}</Eyebrow> : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          {o.items.map((it) => (
            <ChipPill key={it.text} start={o.start} at={it.at} text={it.text} fontSize={o.side === 'center' ? 36 : 32} />
          ))}
        </div>
        <div style={{ height: 0, borderTop: `3px solid transparent`, borderImage: `${theme.gradient} 1`, marginTop: 22, opacity: 0.8 }} />
      </Card>
  );
  return middle ? (
    <Middle>
      <Pop from="up" style={{ position: 'relative' }}>{card}</Pop>
    </Middle>
  ) : (
    <Pop from={from} style={style}>{card}</Pop>
  );
};

const ChipPill: React.FC<{ start: number; at: number; text: string; fontSize: number }> = ({ start, at, text, fontSize }) => {
  const theme = useTheme();
  const p = useReveal(start, at, { damping: 10, stiffness: 190 });
  return (
    <Pill style={{ border: `2px solid ${theme.accent}`, background: 'rgba(45,212,191,0.12)', color: theme.ink, fontSize, padding: '8px 22px', opacity: Math.min(1, p * 2), transform: `scale(${0.6 + 0.4 * p})` }}>
      {text}
    </Pill>
  );
};

const PaneCard: React.FC<{ pane: Of<'compare'>['left']; delay: number; side: 'left' | 'right'; middle?: boolean }> = ({ pane, delay, side, middle = false }) => {
  const theme = useTheme();
  const tone = pane.tone === 'bad' ? theme.danger : pane.tone === 'good' ? theme.accent : theme.accent2;
  return (
    <Pop from={side} delay={delay} style={middle ? { position: 'relative', width: 560 } : { ...zoneStyle(side), top: 300 }}>
      <Card style={{ padding: '30px 34px', borderColor: tone, boxShadow: `0 24px 60px rgba(0,0,0,0.45), 0 0 40px ${tone}55` }}>
        <Eyebrow color={tone}>{pane.label}</Eyebrow>
        {pane.big ? <div style={{ ...headline(theme, 110), lineHeight: 1.05, color: tone }}>{pane.big}</div> : null}
        {pane.text ? <div style={{ fontSize: 38, fontWeight: 700, lineHeight: 1.2, marginTop: pane.big ? 10 : 0 }}>{pane.text}</div> : null}
      </Card>
    </Pop>
  );
};

export const Compare: React.FC<{ o: Of<'compare'> }> = ({ o }) =>
  useVoiceOnly() ? (
    <Middle gap={60}>
      <PaneCard pane={o.left} delay={0} side="left" middle />
      <PaneCard pane={o.right} delay={o.rightAt - o.start} side="right" middle />
    </Middle>
  ) : (
    <>
      <PaneCard pane={o.left} delay={0} side="left" />
      <PaneCard pane={o.right} delay={o.rightAt - o.start} side="right" />
    </>
  );

export const Flow: React.FC<{ o: Of<'flow'> }> = ({ o }) => {
  const theme = useTheme();
  const middle = useVoiceOnly();
  const card = (
      <Card style={{ padding: middle ? '34px 56px 40px' : '26px 40px 30px' }}>
        {o.title ? <Eyebrow>{o.title}</Eyebrow> : null}
        <div style={{ display: 'flex', alignItems: 'flex-start' }}>
          {o.nodes.map((n, i) => (
            <React.Fragment key={n.text}>
              {i > 0 ? <FlowArrow start={o.start} at={n.at} /> : null}
              <FlowNode start={o.start} at={n.at} text={n.text} icon={n.icon} last={i === o.nodes.length - 1} theme={theme.gradient} />
            </React.Fragment>
          ))}
        </div>
      </Card>
  );
  return middle ? (
    <Middle>
      <Pop from="up" style={{ position: 'relative' }}>{card}</Pop>
    </Middle>
  ) : (
    <Pop from="up" style={{ position: 'absolute', left: 80, width: 1760, top: 760 }}>{card}</Pop>
  );
};

const FlowNode: React.FC<{ start: number; at: number; text: string; icon: IconName; last: boolean; theme: string }> = ({ start, at, text, icon, last, theme }) => {
  const t = useTheme();
  const p = useReveal(start, at, { damping: 11, stiffness: 170 });
  return (
    <div style={{ width: 300, flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, opacity: Math.min(1, p * 2), transform: `scale(${0.7 + 0.3 * p})` }}>
      <div style={{ width: 96, height: 96, borderRadius: 48, display: 'grid', placeItems: 'center', background: last ? theme : 'rgba(168,85,247,0.2)', border: `2px solid ${t.accent2}`, boxShadow: last ? `0 0 34px ${t.glow}` : undefined }}>
        <Icon name={icon} size={52} color={last ? t.dark : t.accent} width={2} />
      </div>
      <div style={{ fontSize: 31, fontWeight: 700, textAlign: 'center', lineHeight: 1.2 }}>{text}</div>
    </div>
  );
};

const FlowArrow: React.FC<{ start: number; at: number }> = ({ start, at }) => {
  const theme = useTheme();
  const p = Math.min(1, useReveal(start, at - 0.15, { damping: 18 }));
  return (
    <div style={{ flex: 1, height: 96, display: 'flex', alignItems: 'center' }}>
      <div style={{ height: 4, borderRadius: 2, width: `${p * 100}%`, background: theme.gradient }} />
      <svg width="22" height="30" viewBox="0 0 22 30" style={{ marginLeft: -4, opacity: p }}>
        <path d="M4 4 L18 15 L4 26" fill="none" stroke={theme.accent2} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

export const Question: React.FC<{ o: Of<'question'> }> = ({ o }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { style, from } = place(o.side, 250);
  const pulse = 0.5 + 0.5 * Math.sin(frame / 5);
  const size = o.side === 'center' ? 50 : 44;
  return (
    <Pop from={from} style={style}>
      <Card style={{ padding: '28px 34px', display: 'flex', alignItems: 'center', gap: 26 }}>
        <Sparkles seed={9} count={5} />
        <div style={{ width: 96, height: 96, flex: 'none', borderRadius: 48, display: 'grid', placeItems: 'center', background: theme.gradient, color: theme.dark, fontFamily: theme.display, fontWeight: 800, fontSize: 64, boxShadow: `0 0 ${18 + 20 * pulse}px ${theme.glow}` }}>?</div>
        <div>
          <div style={{ ...headline(theme, size + 8), lineHeight: 1.18 }}>{o.text}</div>
          {o.sub ? <div style={{ fontSize: 28, color: theme.muted, marginTop: 10 }}>{o.sub}</div> : null}
        </div>
      </Card>
    </Pop>
  );
};

export const Bars: React.FC<{ o: Of<'bars'> }> = ({ o }) => {
  const theme = useTheme();
  const { style, from } = place(o.side, 230);
  const H = 250;
  return (
    <Pop from={from} style={style}>
      <Card style={{ padding: '28px 34px 24px' }}>
        {o.title ? <Eyebrow>{o.title}</Eyebrow> : null}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, height: H, borderBottom: `3px solid ${theme.stroke}` }}>
          {o.items.map((it) => (
            <Bar key={it.label} start={o.start} item={it} height={H} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 14, marginTop: 10 }}>
          {o.items.map((it) => (
            <div key={it.label} style={{ flex: 1, textAlign: 'center', fontSize: 22, fontWeight: 700, color: theme.muted, lineHeight: 1.15 }}>{it.label}</div>
          ))}
        </div>
      </Card>
    </Pop>
  );
};

const Bar: React.FC<{ start: number; item: Of<'bars'>['items'][number]; height: number }> = ({ start, item, height }) => {
  const theme = useTheme();
  const p = Math.min(1, useReveal(start, item.at, { damping: 16, stiffness: 120 }));
  const fill = item.tone === 'repeat' ? `linear-gradient(180deg, ${theme.accent}, #0f766e)` : `linear-gradient(180deg, ${theme.accent2}, #6366f1)`;
  return <div style={{ flex: 1, height: item.value * height * p, borderRadius: '12px 12px 0 0', background: fill, boxShadow: `0 0 22px ${item.tone === 'repeat' ? 'rgba(45,212,191,0.45)' : theme.glow}` }} />;
};

export const Search: React.FC<{ o: Of<'search'> }> = ({ o }) => {
  const theme = useTheme();
  const { style, from } = place(o.side, 260);
  const typed = useTyped(o.text, o.start, o.start + 0.35, Math.min(2.2, o.text.length * 0.07));
  const found = useReveal(o.start, o.start + 0.35 + Math.min(2.2, o.text.length * 0.07) + 0.2, { damping: 14 });
  return (
    <Pop from={from} style={style}>
      <Card style={{ padding: '26px 30px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 22px', borderRadius: 999, background: 'rgba(255,255,255,0.1)', border: `2px solid ${theme.accent2}` }}>
          <Icon name="search" size={40} color={theme.accent} />
          <div style={{ fontSize: 32, fontWeight: 600, minHeight: 40 }}>
            {typed.shown}
            {!typed.done ? <span style={{ color: theme.accent }}>|</span> : null}
          </div>
        </div>
        {o.result ? <div style={{ marginTop: 18, fontSize: 32, fontWeight: 700, color: theme.danger, opacity: Math.min(1, found * 1.5), transform: `translateY(${(1 - Math.min(1, found)) * 12}px)` }}>{o.result}</div> : null}
      </Card>
    </Pop>
  );
};

/** A tiny page layout with the parts a visitor needs, so problems can be circled on it. */
export const Wireframe: React.FC<{ o: Of<'wireframe'> }> = ({ o }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { style, from } = place(o.side, 170);
  const lit = (part: string) => o.notes.some((n) => n.part === part && frame >= Math.round((n.at - o.start) * fps));
  const ring = (part: string): React.CSSProperties =>
    lit(part) ? { outline: `4px solid ${theme.danger}`, outlineOffset: 4, boxShadow: `0 0 24px ${theme.danger}` } : {};
  const line = (w: string, h = 9): React.CSSProperties => ({ width: w, height: h, borderRadius: 5, background: 'rgba(255,255,255,0.32)' });
  return (
    <Pop from={from} style={style}>
      <Card style={{ padding: 26 }}>
        <div style={{ borderRadius: 16, overflow: 'hidden', border: `1.5px solid ${theme.stroke}`, background: 'rgba(255,255,255,0.06)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px' }}>
            <div style={{ width: 70, height: 18, borderRadius: 6, background: theme.gradient }} />
            <div style={{ width: 120, height: 26, borderRadius: 8, border: `2px dashed rgba(255,255,255,0.35)`, ...ring('phone') }} />
          </div>
          <div style={{ height: 96, background: 'linear-gradient(135deg, rgba(168,85,247,0.7), rgba(34,211,238,0.6))', padding: 16, display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'center' }}>
            <div style={{ ...line('62%', 14), background: 'rgba(255,255,255,0.85)' }} />
            <div style={line('40%')} />
          </div>
          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, borderRadius: 8, margin: 8, ...ring('history') }}>
            {[96, 92, 98, 90, 94].map((w, i) => (
              <div key={i} style={line(`${w}%`, 8)} />
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '8px 16px 16px' }}>
            <div style={{ padding: '6px 16px', borderRadius: 8, background: 'rgba(255,255,255,0.28)', fontSize: 16, fontWeight: 700, ...ring('contact') }}>Contact</div>
          </div>
        </div>
        <div style={{ marginTop: 22 }}>
          {o.notes.map((n, i) => (
            <GrowRow key={n.text} start={o.start} at={n.at} first={i === 0}>
              <CrossMark start={o.start} at={n.at} size={50} />
              <div style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.15 }}>{n.text}</div>
            </GrowRow>
          ))}
        </div>
      </Card>
    </Pop>
  );
};

/** A pill with a line to a spot on a screen recording; the spot pulses. */
export const Callout: React.FC<{ o: Of<'callout'> }> = ({ o }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const p = Math.min(1, useReveal(o.start, o.start + 0.1, { damping: 14 }));
  const pulse = 0.5 + 0.5 * Math.sin(frame / 4);
  const px = o.x * 1920;
  const py = o.y * 1080;
  const horizontal = o.dir === 'left' || o.dir === 'right';
  const len = 70 * p;
  // The pill sits on the side named by `dir`; the line runs from it to the point.
  const lineStyle: React.CSSProperties = horizontal
    ? { top: -2, height: 4, width: len, [o.dir === 'left' ? 'right' : 'left']: 14 }
    : { left: -2, width: 4, height: len, [o.dir === 'up' ? 'bottom' : 'top']: 14 };
  const pillStyle: React.CSSProperties =
    o.dir === 'left' ? { right: 14 + len, top: 0, transform: 'translateY(-50%)' }
    : o.dir === 'right' ? { left: 14 + len, top: 0, transform: 'translateY(-50%)' }
    : o.dir === 'up' ? { bottom: 14 + len, left: 0, transform: 'translateX(-50%)' }
    : { top: 14 + len, left: 0, transform: 'translateX(-50%)' };
  return (
    <div style={{ position: 'absolute', left: px, top: py, opacity: p }}>
      <div style={{ position: 'absolute', left: -14, top: -14, width: 28, height: 28, borderRadius: 14, border: `4px solid ${theme.gold}`, boxShadow: `0 0 ${14 + 14 * pulse}px ${theme.gold}`, boxSizing: 'border-box' }} />
      <div style={{ position: 'absolute', background: theme.gold, borderRadius: 2, ...lineStyle }} />
      <div style={{ position: 'absolute', whiteSpace: 'nowrap', padding: '10px 24px', borderRadius: 999, background: theme.card, border: `2px solid ${theme.gold}`, color: theme.ink, fontFamily: theme.font, fontWeight: 700, fontSize: 32, boxShadow: '0 12px 30px rgba(0,0,0,0.45)', ...pillStyle }}>
        {o.text}
      </div>
    </div>
  );
};

export const MascotCue: React.FC<{ o: Of<'mascot'> }> = ({ o }) => {
  const theme = useTheme();
  const left = o.side === 'left';
  return (
    <div style={{ position: 'absolute', bottom: 40, [left ? 'left' : 'right']: 50, width: 520, height: 560, display: 'flex', justifyContent: 'center', alignItems: 'flex-end' }}>
      <Pop from={left ? 'left' : 'right'}>
        <div style={{ position: 'relative' }}>
          <Mascot name={o.mascot} height={560} flip={!left} />
          <Sparkles seed={11} count={9} />
        </div>
      </Pop>
      {o.say ? (
        <div style={{ position: 'absolute', top: 0, [left ? 'right' : 'left']: -20 }}>
          <Pop from="scale" delay={0.3}>
            <Card style={{ padding: '14px 26px', fontSize: 32, fontWeight: 700, borderColor: theme.accent }}>{o.say}</Card>
          </Pop>
        </div>
      ) : null}
    </div>
  );
};
