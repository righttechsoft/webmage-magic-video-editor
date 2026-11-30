import React from 'react';
import { AbsoluteFill, Easing, interpolate, OffthreadVideo, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Overlay, Screen } from '@magic-video/core';
import { AnalyticsMock, MessageMock } from './mocks';
import { AiSiteMock, ChatMock } from './shortMocks';
import { Card, Pop } from './anim';
import { Icon, Mascot, RuneRing, Sparkles } from './magic';
import { headline, useKit, useTheme } from './theme';

type Of<K extends Overlay['kind']> = Extract<Overlay, { kind: K }>;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const Eyebrow: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 26 }) => {
  const theme = useTheme();
  return (
    <div style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 600, fontSize: size, letterSpacing: 5, textTransform: 'uppercase', color: theme.gold }}>
      ✦ {children}
    </div>
  );
};

/** A full-frame moment: the presenter dims, a rune ring turns behind a mascot, and text sits on the left. */
const FullStage: React.FC<{ mascot: string; children: React.ReactNode }> = ({ mascot, children }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const fade = interpolate(frame, [0, 8, durationInFrames - 8, durationInFrames], [0, 1, 1, 0], clamp);
  const enter = spring({ frame: frame - 4, fps, config: { damping: 14, stiffness: 120, mass: 0.9 } });
  const text = spring({ frame: frame - 2, fps, config: { damping: 16, stiffness: 130 } });
  // With no art for this mascot in the kit, the text takes the middle of the frame instead of leaving an empty ring.
  const hasArt = Boolean(useKit()?.mascots[mascot]);
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${hasArt ? 72 : 50}% 52%, rgba(88,28,170,0.62), rgba(6,13,31,0.9) 68%)` }} />
      <Sparkles seed={21} count={26} size={[8, 22]} />
      {hasArt ? (
        <div style={{ position: 'absolute', right: 110, top: 150, width: 780, height: 800, transform: `translateX(${(1 - enter) * 220}px)`, opacity: Math.min(1, enter * 1.5) }}>
          <RuneRing size={780} style={{ left: 0, top: 10 }} />
          <div style={{ position: 'absolute', inset: 0, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <Mascot name={mascot} height={620} float={10} />
          </div>
        </div>
      ) : null}
      <div style={{ position: 'absolute', ...(hasArt ? { left: 130, width: 960 } : { left: 130, right: 130, alignItems: 'center', textAlign: 'center' }), top: 0, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 26, color: theme.ink, fontFamily: theme.font, transform: `translateX(${(1 - text) * (hasArt ? -120 : 0)}px)`, opacity: Math.min(1, text * 1.5) }}>
        {children}
      </div>
    </AbsoluteFill>
  );
};

const Underline: React.FC<{ at: number; width: number }> = ({ at, width }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(frame, [at * fps, (at + 0.5) * fps], [0, 1], clamp);
  return <div style={{ height: 10, borderRadius: 5, width: width * p, background: theme.gradient, boxShadow: `0 0 22px ${theme.glow}` }} />;
};

export const Section: React.FC<{ o: Of<'section'> }> = ({ o }) => {
  const theme = useTheme();
  if (o.style === 'full') {
    return (
      <FullStage mascot={o.mascot ?? 'hero'}>
        {o.eyebrow ? <Eyebrow size={30}>{o.eyebrow}</Eyebrow> : null}
        <div style={{ ...headline(theme, 128), lineHeight: 1.08, color: theme.ink, textShadow: `0 0 40px ${theme.glow}` }}>{o.title}</div>
        <Underline at={0.45} width={520} />
      </FullStage>
    );
  }
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 150, display: 'flex', justifyContent: 'center' }}>
      <Pop from="up">
        <Card style={{ padding: '22px 52px 26px', display: 'flex', alignItems: 'center', gap: 30 }}>
          <Sparkles seed={13} count={6} />
          {o.mascot ? <Mascot name={o.mascot} height={150} float={4} style={{ marginTop: -50, marginBottom: -26 }} /> : null}
          <div>
            {o.eyebrow ? <Eyebrow>{o.eyebrow}</Eyebrow> : null}
            <div style={{ ...headline(theme, 66), lineHeight: 1.1, marginTop: o.eyebrow ? 10 : 0 }}>{o.title}</div>
            <div style={{ marginTop: 12 }}>
              <Underline at={0.35} width={300} />
            </div>
          </div>
        </Card>
      </Pop>
    </div>
  );
};

export const SeriesCard: React.FC<{ o: Of<'seriesCard'> }> = ({ o }) => {
  const theme = useTheme();
  const kit = useKit();
  const day = kit?.day ?? 1;
  const total = kit?.total ?? 3;
  const opener = o.variant === 'opener';
  const pip = (n: number) => {
    const current = n === day;
    return (
      <div
        key={n}
        style={{
          width: current ? 150 : 86,
          height: 22,
          borderRadius: 11,
          background: n <= day ? theme.gradient : 'rgba(255,255,255,0.14)',
          border: `2px solid ${n <= day ? 'transparent' : theme.stroke}`,
          boxShadow: current ? `0 0 28px ${theme.glow}` : undefined,
        }}
      />
    );
  };
  return (
    <FullStage mascot={opener ? 'hero' : 'magic'}>
      <Eyebrow size={30}>{kit?.seriesName ?? ''}</Eyebrow>
      {opener ? (
        <div style={{ ...headline(theme, 250), lineHeight: 1, backgroundImage: theme.gradient, WebkitBackgroundClip: 'text', color: 'transparent', filter: `drop-shadow(0 0 30px ${theme.glow})` }}>
          Day {day}
        </div>
      ) : (
        <div style={{ ...headline(theme, 112), lineHeight: 1.08, textShadow: `0 0 40px ${theme.glow}` }}>{o.headline ?? `See you on Day ${day + 1}`}</div>
      )}
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>{Array.from({ length: total }, (_, i) => pip(i + 1))}</div>
      {o.sub ? <div style={{ fontFamily: theme.font, fontWeight: 700, fontSize: 46, color: theme.ink, lineHeight: 1.2 }}>{o.sub}</div> : null}
    </FullStage>
  );
};

/** Small "Day N / total" tag that sits in the corner for the rest of the video. */
export const DayTag: React.FC<{ from: number }> = ({ from }) => {
  const theme = useTheme();
  const kit = useKit();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!kit) return null;
  const p = interpolate(frame, [from * fps, from * fps + 12], [0, 1], clamp);
  return (
    <div style={{ position: 'absolute', top: 34, right: 52, opacity: p, transform: `translateY(${(1 - p) * -14}px)` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 22px 8px 14px', borderRadius: 999, background: theme.card, border: `1.5px solid ${theme.stroke}`, boxShadow: `0 8px 24px rgba(0,0,0,0.4), 0 0 24px ${theme.glowSoft}` }}>
        {kit.mascots.icon ? <Mascot name="icon" height={44} float={0} style={{ filter: 'none' }} /> : null}
        <div style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 600, fontSize: 26, letterSpacing: 3, color: theme.gold }}>
          DAY {kit.day}
          <span style={{ color: theme.muted }}> / {kit.total}</span>
        </div>
      </div>
    </div>
  );
};

/** Who is speaking in an acted conversation ("CUSTOMER" / "YOU"), top-left; snaps in quickly at each change of speaker. */
export const SpeakerTag: React.FC<{ text: string; tone: 'muted' | 'accent' }> = ({ text, tone }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const p = interpolate(frame, [0, 5], [0, 1], clamp);
  const colour = tone === 'accent' ? theme.gold : '#d4d4d8';
  return (
    <div style={{ position: 'absolute', top: 34, left: 52, opacity: p, transform: `translateX(${(1 - p) * -18}px)` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 26px 10px 20px', borderRadius: 999, background: tone === 'accent' ? theme.card : 'rgba(24,24,27,0.85)', border: `1.5px solid ${tone === 'accent' ? theme.stroke : 'rgba(255,255,255,0.25)'}`, boxShadow: `0 8px 24px rgba(0,0,0,0.4)${tone === 'accent' ? `, 0 0 24px ${theme.glowSoft}` : ''}` }}>
        <div style={{ width: 14, height: 14, borderRadius: 999, background: colour, boxShadow: `0 0 12px ${colour}` }} />
        <div style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 700, fontSize: 30, letterSpacing: 4, color: colour }}>{text}</div>
      </div>
    </div>
  );
};

/** Where the presenter's face sits in the source frame (0-1), used to crop the corner bubble. */
const FACE = { x: 0.46, y: 0.35 };
const BUBBLE = 340;
const BUBBLE_ZOOM = 0.45;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The presenter's face in a round, glowing bubble in a bottom corner, in sync with the base video. */
export const PresenterBubble: React.FC<{ baseSrc: string; startFrom: number; corner: 'bottom-right' | 'bottom-left'; scale: number }> = ({ baseSrc, startFrom, corner, scale }) => {
  const theme = useTheme();
  const { width, height } = useVideoConfig();
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 52,
        [corner === 'bottom-right' ? 'right' : 'left']: 64,
        width: BUBBLE,
        height: BUBBLE,
        borderRadius: BUBBLE / 2,
        overflow: 'hidden',
        transform: `scale(${scale})`,
        transformOrigin: corner === 'bottom-right' ? 'bottom right' : 'bottom left',
        border: '5px solid transparent',
        backgroundImage: `linear-gradient(#000, #000), ${theme.gradient}`,
        backgroundOrigin: 'border-box',
        backgroundClip: 'padding-box, border-box',
        boxShadow: `0 22px 50px rgba(0,0,0,0.55), 0 0 44px ${theme.glow}`,
      }}
    >
      <OffthreadVideo
        src={staticFile(baseSrc)}
        muted
        startFrom={startFrom}
        style={{ position: 'absolute', width: width * BUBBLE_ZOOM, height: height * BUBBLE_ZOOM, left: BUBBLE / 2 - FACE.x * width * BUBBLE_ZOOM, top: BUBBLE / 2 - FACE.y * height * BUBBLE_ZOOM, maxWidth: 'none' }}
      />
    </div>
  );
};

/** A stage span's backdrop: the branded night sky the presenter steps off from, under the B-roll, screens and cards. */
export const StageBackdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const fade = interpolate(frame, [0, 7, durationInFrames - 7, durationInFrames], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 40%, #1a1450 0%, #070d22 75%)' }} />
      <Sparkles seed={47} count={18} size={[6, 16]} />
    </AbsoluteFill>
  );
};

/**
 * The presenter's bubble for a whole stage span: pops in at the start and shrinks away at the end. `hide` lists frame
 * spans (relative to the stage) where it steps out of the way of a full-width card, e.g. a flow strip along the bottom.
 */
export const StageBubble: React.FC<{ baseSrc: string; startFrom: number; corner: 'bottom-right' | 'bottom-left'; hide?: [number, number][] }> = ({ baseSrc, startFrom, corner, hide = [] }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const enter = spring({ frame: frame - 4, fps, config: { damping: 12, stiffness: 150 } });
  const exit = interpolate(frame, [durationInFrames - 6, durationInFrames], [1, 0], clamp);
  const away = hide.reduce((v, [a, b]) => Math.min(v, interpolate(frame, [a - 6, a, b, b + 8], [1, 0, 0, 1], clamp)), 1);
  const scale = Math.min(enter, exit, away);
  return scale > 0.001 ? <PresenterBubble baseSrc={baseSrc} startFrom={startFrom} corner={corner} scale={scale} /> : null;
};

/** A screen recording in a browser frame with the presenter in a bubble; a labelled placeholder until `src` exists. */
export const ScreenSlot: React.FC<{ screen: Screen; src?: string; baseSrc: string; startFrom: number; hideBubble?: boolean }> = ({ screen, src, baseSrc, startFrom, hideBubble = false }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const fade = interpolate(frame, [0, 7, durationInFrames - 7, durationInFrames], [0, 1, 1, 0], clamp);
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 130 } });
  const bubble = spring({ frame: frame - 10, fps, config: { damping: 12, stiffness: 150 } });

  const phone = screen.frame === 'phone';
  const chrome = screen.frame === 'browser';
  // A 16:9 content area inside the chrome (or a portrait one for a phone).
  const content = phone ? { w: 470, h: 940 } : { w: 1600, h: 900 };
  const barH = chrome ? 54 : 0;
  const boxW = content.w;
  const boxH = content.h + barH;

  // Optional push-in on a detail: eased, holding the chosen point still.
  const z = screen.zoom;
  const push = z ? interpolate(frame, [z.at * fps, (z.at + z.seconds) * fps], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) }) : 0;
  const pushIn: React.CSSProperties = z ? { transform: `scale(${1 + (z.scale - 1) * push})`, transformOrigin: `${z.x * 100}% ${z.y * 100}%` } : {};

  const video = screen.mock ? (
    screen.mock === 'message' ? (screen.message ? <MessageMock {...screen.message} slotStart={screen.start} /> : null)
    : screen.mock === 'chat' ? (screen.chat ? <ChatMock {...screen.chat} slotStart={screen.start} /> : null)
    : screen.mock === 'ai-site' ? (screen.aiSite ? <AiSiteMock {...screen.aiSite} slotStart={screen.start} /> : null)
    : <AnalyticsMock kind={screen.mock} />
  ) : src ? (
    <OffthreadVideo src={staticFile(src)} muted playbackRate={screen.speed} startFrom={Math.round(screen.trimStart * fps)} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#fff' }} />
  ) : (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22, background: 'linear-gradient(160deg, #101a44, #0a1130)', color: theme.ink, fontFamily: theme.font, textAlign: 'center', padding: 60 }}>
      <Icon name="wand" size={110} />
      <div style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 600, fontSize: 26, letterSpacing: 5, color: theme.gold }}>SCREEN RECORDING GOES HERE</div>
      <div style={{ ...headline(theme, 56), lineHeight: 1.15, maxWidth: phone ? 400 : 1200 }}>{screen.label}</div>
      <div style={{ fontSize: 28, color: theme.muted }}>{fmt(screen.start)} to {fmt(screen.end)}</div>
    </div>
  );

  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 40%, #1a1450 0%, #070d22 75%)' }} />
      <Sparkles seed={31} count={14} size={[6, 16]} />
      <div style={{ position: 'absolute', left: (width - boxW) / 2, top: (height - boxH) / 2, width: boxW, height: boxH, transform: `scale(${0.94 + 0.06 * Math.min(1, enter)})`, borderRadius: 22, overflow: 'hidden', boxShadow: `0 40px 90px rgba(0,0,0,0.6), 0 0 0 2px ${theme.stroke}, 0 0 80px ${theme.glowSoft}`, background: '#0b1230' }}>
        {chrome ? (
          <div style={{ height: barH, display: 'flex', alignItems: 'center', gap: 12, padding: '0 20px', background: '#151c3d' }}>
            {['#ff5c8a', '#f2c94c', '#2dd4bf'].map((c) => (
              <div key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c, opacity: 0.9 }} />
            ))}
            <div style={{ marginLeft: 16, flex: 1, padding: '6px 18px', borderRadius: 999, background: 'rgba(255,255,255,0.09)', fontFamily: theme.font, fontSize: 22, color: theme.muted }}>{screen.url ?? ''}</div>
          </div>
        ) : null}
        <div style={{ width: boxW, height: content.h, overflow: 'hidden' }}>
          <div style={{ width: '100%', height: '100%', ...pushIn }}>{video}</div>
        </div>
      </div>
      {screen.bubble !== 'none' && !hideBubble ? <PresenterBubble baseSrc={baseSrc} startFrom={startFrom} corner={screen.bubble} scale={bubble} /> : null}
    </AbsoluteFill>
  );
};
