import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useTheme } from './theme';

/**
 * Animated stand-ins for app screens we can't record with real data, drawn inside a screen slot's browser frame
 * (1600 x 900). Numbers are invented and place-free. Frame 0 is the start of the slot.
 */
export type MockKind = 'analytics' | 'analytics-summary' | 'message';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const TABS = ['Overview', 'Keywords', 'Speed', 'Broken links', 'Analytics', 'Security'];

const KPIS = [
  { label: 'Visitors', value: 1284, fmt: (n: number) => Math.round(n).toLocaleString('en-US'), delta: '+18% on last month', at: 0.5 },
  { label: 'Quote requests', value: 37, fmt: (n: number) => String(Math.round(n)), delta: '+9 on last month', at: 0.8 },
  { label: 'Found on Google', value: 62, fmt: (n: number) => `${Math.round(n)}%`, delta: 'of all visits', at: 1.1 },
  { label: 'On a phone', value: 71, fmt: (n: number) => `${Math.round(n)}%`, delta: 'of all visits', at: 1.4 },
];

const PAGES = [
  { label: 'Home', value: 1 },
  { label: 'Emergency repairs', value: 0.72 },
  { label: 'Switchboard upgrades', value: 0.55 },
  { label: 'EV charger installs', value: 0.41 },
];

const SUMMARY = [
  'Visits are up 18% on last month.',
  'Most people find you on Google, searching for emergency electricians.',
  '7 in 10 visit on a phone, so the call button matters.',
  '37 quote requests. The switchboard page turns the most visitors into enquiries.',
];

/** Visitors per day for 30 days: a gentle climb with weekday wobble. */
const DAYS = Array.from({ length: 30 }, (_, i) => 28 + i * 0.9 + 7 * Math.sin(i * 0.9) + 4 * Math.sin(i * 2.3 + 1));

export const AnalyticsMock: React.FC<{ kind: MockKind }> = ({ kind }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const summary = kind === 'analytics-summary';
  // The summary shows the finished dashboard; the first slot builds it up.
  const t = summary ? 99 : frame / fps;
  const pop = (at: number) => (summary ? 1 : spring({ frame: frame - Math.round(at * fps), fps, config: { damping: 16, stiffness: 140 } }));
  const count = (at: number) => interpolate(t, [at, at + 1.6], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });

  const card: React.CSSProperties = { background: '#121a3a', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16 };
  const mono = '"JetBrains Mono", monospace';

  // Line chart geometry.
  const cw = 900;
  const ch = 380;
  const max = Math.max(...DAYS) * 1.1;
  const pts = DAYS.map((v, i) => [(i / (DAYS.length - 1)) * cw, ch - (v / max) * ch] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const draw = interpolate(t, [2.2, 5.6], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const area = `${line} L${cw},${ch} L0,${ch} Z`;

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#0b1026', color: theme.ink, fontFamily: theme.font, padding: '26px 60px' }}>
      {/* App tabs */}
      <div style={{ display: 'flex', gap: 34, borderBottom: '1px solid rgba(255,255,255,0.08)', fontSize: 19, color: 'rgba(255,255,255,0.55)' }}>
        {TABS.map((tab) => {
          const on = tab === 'Analytics';
          return (
            <div key={tab} style={{ padding: '10px 2px 14px', color: on ? '#fff' : undefined, fontWeight: on ? 600 : 400, borderBottom: on ? `3px solid ${theme.accent}` : '3px solid transparent' }}>
              {tab}
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', margin: '26px 0 22px', opacity: pop(0.1) }}>
        <div>
          <div style={{ fontSize: 34, fontWeight: 700 }}>Analytics</div>
          <div style={{ fontSize: 19, color: 'rgba(255,255,255,0.6)', marginTop: 4 }}>What your visitor numbers mean · Sample Electrical Co.</div>
        </div>
        <div style={{ ...card, padding: '10px 20px', fontSize: 18, color: 'rgba(255,255,255,0.8)' }}>Last 30 days ▾</div>
      </div>

      {/* KPI tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 22 }}>
        {KPIS.map((k) => {
          const p = pop(k.at);
          return (
            <div key={k.label} style={{ ...card, padding: '20px 24px', opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - Math.min(1, p)) * 24}px)` }}>
              <div style={{ fontSize: 18, color: 'rgba(255,255,255,0.6)' }}>{k.label}</div>
              <div style={{ fontFamily: theme.display, fontSize: 50, fontWeight: 700, margin: '6px 0 4px' }}>{k.fmt(k.value * count(k.at))}</div>
              <div style={{ fontSize: 16, color: theme.accent }}>{k.delta}</div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 520px', gap: 22, marginTop: 22 }}>
        {/* Visitors per day */}
        <div style={{ ...card, padding: '20px 26px', opacity: pop(1.9) }}>
          <div style={{ fontSize: 19, fontWeight: 600, marginBottom: 14 }}>Visitors per day</div>
          <svg width={cw} height={ch} viewBox={`0 0 ${cw} ${ch}`} style={{ display: 'block', overflow: 'visible' }}>
            <defs>
              <linearGradient id="mock-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={theme.accent} stopOpacity={0.35} />
                <stop offset="100%" stopColor={theme.accent} stopOpacity={0} />
              </linearGradient>
              <clipPath id="mock-reveal">
                <rect x={0} y={-20} width={cw * draw} height={ch + 40} />
              </clipPath>
            </defs>
            {[0.25, 0.5, 0.75].map((g) => (
              <line key={g} x1={0} x2={cw} y1={ch * g} y2={ch * g} stroke="rgba(255,255,255,0.07)" />
            ))}
            <g clipPath="url(#mock-reveal)">
              <path d={area} fill="url(#mock-area)" />
              <path d={line} fill="none" stroke={theme.accent} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          </svg>
        </div>

        {/* Top pages */}
        <div style={{ ...card, padding: '20px 26px', opacity: pop(4.4) }}>
          <div style={{ fontSize: 19, fontWeight: 600, marginBottom: 22 }}>Most visited pages</div>
          {PAGES.map((pg, i) => {
            const grow = interpolate(t, [4.6 + i * 0.35, 5.4 + i * 0.35], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
            return (
              <div key={pg.label} style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 17, color: 'rgba(255,255,255,0.85)', marginBottom: 7 }}>{pg.label}</div>
                <div style={{ height: 12, borderRadius: 6, background: 'rgba(255,255,255,0.07)' }}>
                  <div style={{ height: 12, borderRadius: 6, width: `${pg.value * grow * 100}%`, background: theme.gradient }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {summary ? <Summary /> : null}
    </div>
  );
};

/** An AI's plain-English read of the numbers, slid over the dashboard a line at a time. */
const Summary: React.FC = () => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - 6, fps, config: { damping: 18, stiffness: 120 } });
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(5,8,24,0.55)', opacity: Math.min(1, enter) }} />
      <div
        style={{
          position: 'absolute',
          top: 120,
          right: 60,
          width: 720,
          padding: '30px 34px',
          borderRadius: 20,
          background: 'linear-gradient(160deg, #1b1650, #10173a)',
          border: `1px solid ${theme.stroke}`,
          boxShadow: `0 30px 70px rgba(0,0,0,0.55), 0 0 60px ${theme.glowSoft}`,
          transform: `translateX(${(1 - Math.min(1, enter)) * 120}px)`,
          opacity: Math.min(1, enter * 1.4),
          fontFamily: theme.font,
        }}
      >
        <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 18, letterSpacing: 3, color: theme.gold, marginBottom: 20 }}>✦ THIS MONTH, IN PLAIN ENGLISH</div>
        {SUMMARY.map((s, i) => {
          const p = spring({ frame: frame - Math.round((0.7 + i * 1.15) * fps), fps, config: { damping: 16, stiffness: 140 } });
          return (
            <div key={s} style={{ display: 'flex', gap: 14, marginBottom: 18, opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - Math.min(1, p)) * 16}px)` }}>
              <div style={{ width: 10, height: 10, borderRadius: 5, marginTop: 11, flex: 'none', background: theme.accent }} />
              <div style={{ fontSize: 26, lineHeight: 1.35, color: '#fff' }}>{s}</div>
            </div>
          );
        })}
      </div>
    </>
  );
};

export interface MessageProps {
  to: string;
  subject: string;
  /** Each line starts typing at `at` (seconds of the output); `slotStart` converts that to this slot's frames. */
  lines: { text: string; at: number }[];
  slotStart: number;
}

/**
 * A plain message composer with the body typed out line by line, in step with the narration. Generic on purpose:
 * no real mail app, an invented business, nothing that could be anyone's inbox.
 */
export const MessageMock: React.FC<MessageProps> = ({ to, subject, lines, slotStart }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = slotStart + frame / fps;
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });
  // A line types at about the pace it is spoken, and always finishes before the next one starts.
  const typed = lines.map((l, i) => {
    const next = lines[i + 1]?.at ?? Infinity;
    const seconds = Math.min(Math.max(0.6, next - l.at - 0.25), l.text.length / 16);
    const k = interpolate(t, [l.at, l.at + seconds], [0, 1], clamp);
    return { text: l.text.slice(0, Math.round(l.text.length * k)), started: t >= l.at, done: k >= 1 };
  });
  const current = typed.findIndex((l) => l.started && !l.done);
  const caretOn = Math.floor(frame / 12) % 2 === 0;
  const row: React.CSSProperties = { display: 'flex', gap: 18, padding: '18px 0', borderBottom: '1px solid #e6e8ef', fontSize: 26, color: '#1d2333' };
  const label: React.CSSProperties = { width: 110, color: '#8a90a2' };
  return (
    <div style={{ width: '100%', height: '100%', background: '#eef0f6', fontFamily: theme.font, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: 'min(1240px, 92%)', height: 'min(780px, 90%)', borderRadius: 18, background: '#fff', boxShadow: '0 18px 50px rgba(20,30,70,0.18)', padding: '26px 54px', display: 'flex', flexDirection: 'column', opacity: Math.min(1, enter * 1.4), transform: `translateY(${(1 - Math.min(1, enter)) * 30}px)` }}>
        <div style={{ fontSize: 22, fontWeight: 700, color: '#5b6275', letterSpacing: 1, paddingBottom: 8 }}>New message</div>
        <div style={row}><span style={label}>To</span><span style={{ fontWeight: 600 }}>{to}</span></div>
        <div style={row}><span style={label}>Subject</span><span>{subject}</span></div>
        <div style={{ flex: 1, paddingTop: 26, fontSize: 31, lineHeight: 1.5, color: '#1d2333' }}>
          {typed.map((l, i) =>
            l.started ? (
              <p key={i} style={{ margin: '0 0 18px' }}>
                {l.text}
                {i === current || (current === -1 && i === typed.length - 1 && l.done) ? (
                  <span style={{ display: 'inline-block', width: 3, height: 34, marginLeft: 2, verticalAlign: -6, background: caretOn ? theme.accent : 'transparent' }} />
                ) : null}
              </p>
            ) : null,
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ padding: '14px 40px', borderRadius: 12, background: theme.gradient, color: '#fff', fontSize: 24, fontWeight: 700 }}>Send</div>
        </div>
      </div>
    </div>
  );
};
