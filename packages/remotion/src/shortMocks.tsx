import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useTheme } from './theme';

/**
 * Stand-ins drawn inside a portrait screen slot. Generic on purpose: invented names, no real app or business.
 * Times are output seconds; `slotStart` converts them to this slot's frames.
 */

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export interface ChatProps {
  title: string;
  lines: { who: 'customer' | 'you'; text: string; at: number }[];
  slotStart: number;
}

/** One message, growing in so the ones above slide up smoothly. */
const Bubble: React.FC<{ who: 'customer' | 'you'; text: string; age: number; label: boolean }> = ({ who, text, age, label }) => {
  const theme = useTheme();
  const { fps } = useVideoConfig();
  const p = spring({ frame: age, fps, config: { damping: 15, stiffness: 160 } });
  const grow = Math.min(1, p);
  const you = who === 'you';
  return (
    <div style={{ flexShrink: 0, maxHeight: 520 * grow, overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: you ? 'flex-end' : 'flex-start', paddingTop: 16 * grow }}>
      {label ? (
        <div style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 700, fontSize: 21, letterSpacing: 3, color: you ? theme.gold : '#9aa0b4', margin: '6px 12px 8px' }}>{you ? 'YOU' : 'CUSTOMER'}</div>
      ) : null}
      <div
        style={{
          maxWidth: '82%',
          padding: '18px 26px',
          borderRadius: 30,
          borderBottomRightRadius: you ? 8 : 26,
          borderBottomLeftRadius: you ? 26 : 8,
          background: you ? 'linear-gradient(135deg, #7c3aed, #a855f7)' : '#ffffff',
          color: you ? '#fff' : '#1d2333',
          fontSize: 35,
          lineHeight: 1.28,
          fontWeight: 500,
          boxShadow: '0 6px 18px rgba(10,15,40,0.12)',
          opacity: Math.min(1, p * 1.6),
          transform: `scale(${0.85 + 0.15 * grow})`,
          transformOrigin: you ? 'bottom right' : 'bottom left',
        }}
      >
        {text}
      </div>
    </div>
  );
};

/** A phone conversation: messages pop in as each line is spoken, newest at the bottom, older ones scrolling away. */
export const ChatMock: React.FC<ChatProps> = ({ title, lines, slotStart }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = slotStart + frame / fps;
  const shown = lines.filter((l) => t >= l.at);
  return (
    <div style={{ width: '100%', height: '100%', background: '#eef0f6', fontFamily: theme.font, display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '64px 28px 18px', background: '#fff', display: 'flex', alignItems: 'center', gap: 18, borderBottom: '1px solid #e2e5ee' }}>
        <div style={{ width: 62, height: 62, borderRadius: 31, background: 'linear-gradient(135deg, #94a3b8, #64748b)', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: 700, fontSize: 24 }}>?</div>
        <div>
          <div style={{ fontSize: 32, fontWeight: 700, color: '#1d2333' }}>{title}</div>
          <div style={{ fontSize: 22, color: '#22a06b' }}>online</div>
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: '0 22px 28px' }}>
        {shown.map((l, i) => (
          <Bubble key={i} who={l.who} text={l.text} age={frame - Math.round((l.at - slotStart) * fps)} label={i === 0 || shown[i - 1]!.who !== l.who} />
        ))}
      </div>
      <div style={{ padding: '16px 20px 34px', background: '#fff', borderTop: '1px solid #e2e5ee' }}>
        <div style={{ height: 52, borderRadius: 26, background: '#f1f3f8', border: '1px solid #e2e5ee', display: 'flex', alignItems: 'center', padding: '0 22px', color: '#9aa0b4', fontSize: 22 }}>Message</div>
      </div>
    </div>
  );
};

export interface AiSiteProps {
  /** The (invented) business name in the page's header. */
  brand?: string;
  headline: string;
  sub?: string;
  swapTo?: string;
  swapAt?: number;
  strikeAt?: number;
  slotStart: number;
}

/**
 * The generic "an AI made this" landing page: purple gradients, rounded everything, a headline that says nothing.
 * The business is invented.
 */
export const AiSiteMock: React.FC<AiSiteProps> = ({ brand = 'Sample Electrical Co.', headline, sub, swapTo, swapAt, strikeAt, slotStart }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useTheme();
  const t = slotStart + frame / fps;
  const swapped = swapTo && swapAt !== undefined && t >= swapAt;
  const swapPop = swapAt !== undefined ? spring({ frame: frame - Math.round((swapAt - slotStart) * fps), fps, config: { damping: 12, stiffness: 170 } }) : 1;
  const strike = strikeAt !== undefined ? interpolate(t, [strikeAt, strikeAt + 0.35], [0, 1], clamp) : 0;
  const purple = 'linear-gradient(120deg, #6d28d9, #a855f7 50%, #ec4899)';
  const card = (icon: string, title: string, i: number) => (
    <div key={title} style={{ flex: 1, borderRadius: 30, padding: '26px 20px', background: '#fff', boxShadow: '0 14px 36px rgba(109,40,217,0.14)', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ width: 62, height: 62, borderRadius: 20, background: purple, display: 'grid', placeItems: 'center', fontSize: 30, color: '#fff' }}>{icon}</div>
      <div style={{ fontSize: 23, fontWeight: 800, color: '#2e1065' }}>{title}</div>
      {[0.9, 0.7].map((w) => (
        <div key={w + i} style={{ height: 10, width: `${w * 100}%`, borderRadius: 5, background: '#e9e3fb' }} />
      ))}
    </div>
  );
  return (
    <div style={{ width: '100%', height: '100%', background: 'linear-gradient(180deg, #f5f0ff 0%, #fdf4ff 100%)', fontFamily: '"Sora", "Segoe UI", sans-serif', display: 'flex', flexDirection: 'column', padding: '26px 40px', gap: 34, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 14, background: purple }} />
          <div style={{ fontSize: 28, fontWeight: 800, color: '#2e1065' }}>{brand}</div>
        </div>
        <div style={{ display: 'flex', gap: 22 }}>
          {[64, 72, 58].map((w) => (
            <div key={w} style={{ width: w, height: 11, borderRadius: 6, background: '#d8ccf5' }} />
          ))}
        </div>
      </div>
      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22, marginTop: 20 }}>
        <div style={{ padding: '8px 22px', borderRadius: 999, background: '#ede4ff', color: '#6d28d9', fontWeight: 700, fontSize: 20 }}>✨ Next-generation solutions</div>
        <div style={{ position: 'relative', display: 'inline-block', transform: swapped ? `scale(${0.9 + 0.1 * Math.min(1, swapPop)})` : undefined }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.08, letterSpacing: -1.5, backgroundImage: purple, WebkitBackgroundClip: 'text', color: 'transparent', maxWidth: 860 }}>
            {swapped ? swapTo : headline}
          </div>
          {strike > 0 ? (
            <div style={{ position: 'absolute', left: -10, top: '50%', height: 10, width: `calc(${strike * 100}% + 20px)`, borderRadius: 5, background: theme.danger, transform: 'rotate(-4deg)', boxShadow: `0 0 18px ${theme.danger}` }} />
          ) : null}
        </div>
        <div style={{ fontSize: 26, color: '#6b5b95', maxWidth: 760, lineHeight: 1.4 }}>{sub ?? 'Innovative, seamless, future-ready solutions that elevate your experience to the next level.'}</div>
        <div style={{ display: 'flex', gap: 18, marginTop: 6 }}>
          <div style={{ padding: '18px 38px', borderRadius: 999, background: purple, color: '#fff', fontWeight: 700, fontSize: 24, boxShadow: '0 12px 30px rgba(168,85,247,0.45)' }}>Get Started</div>
          <div style={{ padding: '18px 38px', borderRadius: 999, border: '2px solid #c4b5fd', color: '#6d28d9', fontWeight: 700, fontSize: 24 }}>Learn More</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 20, marginTop: 10 }}>
        {card('✦', 'Innovative Solutions', 0)}
        {card('◎', 'Seamless Integration', 1)}
        {card('➶', 'Future-Ready', 2)}
      </div>
    </div>
  );
};
