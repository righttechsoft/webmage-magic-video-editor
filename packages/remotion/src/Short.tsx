import React, { useMemo } from 'react';
import { AbsoluteFill, Audio, Easing, Img, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Overlay, Screen } from '@magic-video/core';
import { musicGain, outroGain, presenterGain } from '@magic-video/core/speech';
import { captionPages, captionText } from '@magic-video/core/short';
import { Card } from './anim';
import { Icon, Mascot, RuneRing, Sparkles } from './magic';
import { AnalyticsMock, MessageMock } from './mocks';
import { OverlayView } from './overlays';
import type { BrollSource, ShortProps } from './props';
import { AiSiteMock, ChatMock } from './shortMocks';
import { useKitFonts } from './TalkingHead';
import { headline, KitContext, THEMES, ThemeContext, useTheme, zones, type KitContextValue } from './theme';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const frames = (seconds: number, fps: number) => Math.round(seconds * fps);

/**
 * The portrait frame (1080 x 1920). Platforms put their own buttons and text over the bottom fifth and the right
 * edge, so everything that matters sits in the stage and the caption band just under it. Instagram and Facebook also
 * zoom in slightly once a video is published, so text, cards and the bubble keep `safeX` clear of both sides; only
 * things that can lose an edge unnoticed (screen recordings, B-roll, backgrounds) run to the edge.
 */
export const LAYOUT = {
  width: 1080,
  height: 1920,
  /** Margin each side that nothing important crosses (about 8% of the width). */
  safeX: 90,
  stageH: 1380,
  /** Screens hang from here (just under the tag) and are at most this tall. */
  screenTop: 196,
  screenMaxH: 1120,
  captionTop: 1400,
  tagTop: 132,
  bubble: { size: 236, left: 90, top: 1150 },
  /** Where the presenter's face sits in the base video (0-1), for the bubble crop. */
  face: { x: 0.46, y: 0.35 },
  /** How much of the base video's width the bubble shows around the face. */
  bubbleSpan: 0.4,
} as const;

/** The brand backdrop behind everything: a deep violet glow and drifting sparkles. */
const Backdrop: React.FC = () => (
  <AbsoluteFill>
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 30%, #2a1670 0%, #0c1233 55%, #060d1f 100%)' }} />
    <Sparkles seed={41} count={22} size={[6, 18]} />
  </AbsoluteFill>
);

/* ---------- visuals in the stage ---------- */

/** A cutaway image or clip filling the stage, over a blurred copy of itself that fills the rest of the frame. */
const PortraitBroll: React.FC<{ source: BrollSource; focus: number; first: boolean }> = ({ source, focus, first }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  // Like a screen, B-roll that opens the short is up from frame 0, behind the hook.
  const fade = interpolate(frame, [0, first ? 0.01 : 7, durationInFrames - 7, durationInFrames], [first ? 1 : 0, 1, 1, 0], clamp);
  const push = interpolate(frame, [0, durationInFrames], [1.02, source.kind === 'image' ? 1.12 : 1.06]);
  const pos = `${focus * 100}% 50%`;
  const media = (style: React.CSSProperties) =>
    source.kind === 'video' ? <OffthreadVideo src={staticFile(source.src)} muted style={style} /> : <Img src={staticFile(source.src)} style={style} />;
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      {source.kind === 'image' ? (
        <AbsoluteFill style={{ overflow: 'hidden' }}>
          {media({ width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, filter: 'blur(38px) brightness(0.42) saturate(1.2)', transform: 'scale(1.25)' })}
        </AbsoluteFill>
      ) : null}
      <div style={{ position: 'absolute', left: 0, top: 0, width: LAYOUT.width, height: LAYOUT.stageH, overflow: 'hidden', WebkitMaskImage: 'linear-gradient(to bottom, #000 82%, transparent 100%)' }}>
        {media({ width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, transform: `scale(${push})`, transformOrigin: pos })}
      </div>
    </AbsoluteFill>
  );
};

/** A screen recording (or animated stand-in) in a browser or phone frame, centred in the stage. */
const PortraitScreen: React.FC<{ screen: Screen; src?: string }> = ({ screen, src }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  // A screen that opens the short is there from frame 0, behind the hook (that frame is often the thumbnail).
  const first = screen.start < 0.05;
  const fade = interpolate(frame, [0, first ? 0.01 : 7, durationInFrames - 7, durationInFrames], [first ? 1 : 0, 1, 1, 0], clamp);
  const enter = first ? 1 : spring({ frame, fps, config: { damping: 18, stiffness: 130 } });

  const phone = screen.frame === 'phone';
  const chrome = screen.frame === 'browser';
  const barH = chrome ? 56 : 0;
  // A browser recording runs edge to edge (a platform's zoom only trims page); a phone stays well inside the margins.
  // A phone chat is drawn big enough to read; a phone recording keeps its own narrow shape.
  const chatPhone = phone && screen.mock === 'chat';
  const boxW = chatPhone ? 780 : phone ? 560 : LAYOUT.width;
  // A recording is shown at the size that makes `crop.width` of it fill the frame; mocks get a fixed page.
  const crop = screen.crop ?? { width: 0.5, x: 0.5, y: 0 };
  const videoW = boxW / crop.width;
  const videoH = (videoW * 9) / 16;
  const contentH = chatPhone ? LAYOUT.screenMaxH - 28 : phone ? 1092 : screen.mock ? 1040 : Math.min(videoH, LAYOUT.screenMaxH - barH);
  const boxH = contentH + barH;
  const top = LAYOUT.screenTop + Math.max(0, (LAYOUT.screenMaxH - boxH) / 2);

  const fx = crop.xEnd !== undefined ? interpolate(frame, [0, durationInFrames], [crop.x, crop.xEnd], { ...clamp, easing: Easing.inOut(Easing.sin) }) : crop.x;
  const tx = Math.min(0, Math.max(boxW - videoW, boxW / 2 - fx * videoW));
  const z = screen.zoom;
  const ty = videoH > contentH ? -(crop.y ?? 0) * (videoH - contentH) : (contentH - videoH) / 2;
  const push = z ? interpolate(frame, [z.at * fps, (z.at + z.seconds) * fps], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) }) : 0;
  const pushIn: React.CSSProperties = z ? { transform: `scale(${1 + (z.scale - 1) * push})`, transformOrigin: `${z.x * 100}% ${z.y * 100}%` } : {};
  const slotStart = screen.start;

  let content: React.ReactNode;
  if (screen.mock === 'chat' && screen.chat) content = <ChatMock {...screen.chat} slotStart={slotStart} />;
  else if (screen.mock === 'ai-site' && screen.aiSite) content = <AiSiteMock {...screen.aiSite} slotStart={slotStart} />;
  else if (screen.mock === 'message' && screen.message) content = <MessageMock {...screen.message} slotStart={slotStart} />;
  else if (screen.mock === 'analytics' || screen.mock === 'analytics-summary') content = <AnalyticsMock kind={screen.mock} />;
  else if (src && phone)
    content = <OffthreadVideo src={staticFile(src)} muted playbackRate={screen.speed} startFrom={Math.round(screen.trimStart * fps)} style={{ width: '100%', height: '100%', objectFit: 'cover', background: '#fff', ...pushIn }} />;
  else if (src)
    content = (
      <div style={{ position: 'absolute', left: tx, top: ty, width: videoW, height: videoH, ...pushIn }}>
        <OffthreadVideo src={staticFile(src)} muted playbackRate={screen.speed} startFrom={Math.round(screen.trimStart * fps)} style={{ width: '100%', height: '100%', background: '#fff' }} />
      </div>
    );
  else
    content = (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22, background: 'linear-gradient(160deg, #101a44, #0a1130)', color: theme.ink, fontFamily: theme.font, textAlign: 'center', padding: 50 }}>
        <Icon name="wand" size={100} />
        <div style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 600, fontSize: 24, letterSpacing: 4, color: theme.gold }}>SCREEN RECORDING GOES HERE</div>
        <div style={{ ...headline(theme, 54), lineHeight: 1.15 }}>{screen.label}</div>
      </div>
    );

  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <div
        style={{
          position: 'absolute',
          left: (LAYOUT.width - boxW) / 2,
          top,
          width: boxW,
          height: boxH,
          transform: `scale(${0.94 + 0.06 * Math.min(1, enter)})`,
          borderRadius: phone ? 64 : 0,
          overflow: 'hidden',
          border: phone ? '14px solid #0b0f1f' : undefined,
          boxShadow: `0 40px 90px rgba(0,0,0,0.6), 0 0 0 2px ${theme.stroke}, 0 0 80px ${theme.glowSoft}`,
          background: '#0b1230',
        }}
      >
        {chrome ? (
          <div style={{ height: barH, display: 'flex', alignItems: 'center', gap: 12, padding: `0 ${LAYOUT.safeX}px`, background: '#151c3d' }}>
            {['#ff5c8a', '#f2c94c', '#2dd4bf'].map((c) => (
              <div key={c} style={{ width: 15, height: 15, borderRadius: 8, background: c, opacity: 0.9 }} />
            ))}
            <div style={{ marginLeft: 14, flex: 1, padding: '7px 18px', borderRadius: 999, background: 'rgba(255,255,255,0.09)', fontFamily: theme.font, fontSize: 23, color: theme.muted, whiteSpace: 'nowrap', overflow: 'hidden' }}>{screen.url ?? ''}</div>
          </div>
        ) : null}
        <div style={{ position: 'relative', width: '100%', height: contentH, overflow: 'hidden', background: '#fff' }}>{content}</div>
        {phone ? <div style={{ position: 'absolute', top: 14, left: '50%', width: 150, height: 34, marginLeft: -75, borderRadius: 17, background: '#0b0f1f' }} /> : null}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- graphics ---------- */

/** Where each side's cards sit in the 16:9 layout they were designed for, and the top they are placed at there. */
function sourceRect(o: Overlay): { x: number; w: number; y: number; scale?: number } | undefined {
  const side = 'side' in o ? o.side : 'left';
  const zone = zones[side];
  const y = side === 'center' ? (o.kind === 'keyword' ? 770 : 700) : o.kind === 'keyword' ? 380 : o.kind === 'wireframe' ? 170 : 230;
  switch (o.kind) {
    case 'compare':
    case 'flow':
    case 'callout':
    case 'section':
    case 'seriesCard':
    case 'lowerThird':
    case 'arrowCue':
    case 'mascot':
      return undefined; // drawn natively below, or not used in shorts
    case 'wireframe':
      return { x: zone.left, w: zone.width, y, scale: 1.3 };
    default:
      return { x: zone.left, w: zone.width, y };
  }
}

/**
 * The 16:9 graphics, reused: each card is drawn in its original 1920 x 1080 layout and that layout is moved and scaled
 * so the card's column fills the portrait width, near the top of the stage. Type comes out about 1.5x bigger.
 */
const PortraitOverlay: React.FC<{ overlay: Overlay }> = ({ overlay }) => {
  if (overlay.kind === 'compare') return <StackedCompare o={overlay} />;
  if (overlay.kind === 'flow') return <StackedFlow o={overlay} />;
  const r = sourceRect(overlay);
  if (!r) return null;
  const inner = LAYOUT.width - 2 * LAYOUT.safeX;
  const k = r.scale ?? inner / r.w;
  // `side: 'center'` puts a card in the lower part of the stage (clear of a recording's top); left/right go up top.
  const targetTop = 'side' in overlay && overlay.side === 'center' ? 880 : 270;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, transformOrigin: '0 0', transform: `translate(${LAYOUT.safeX - r.x * k}px, ${targetTop - r.y * k}px) scale(${k})` }}>
      <OverlayView overlay={overlay} />
    </div>
  );
};

const Eyebrow: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color }) => {
  const theme = useTheme();
  return <div style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 600, fontSize: 30, letterSpacing: 5, textTransform: 'uppercase', color: color ?? theme.gold, marginBottom: 16 }}>✦ {children}</div>;
};

const usePop = (delaySeconds: number) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const p = spring({ frame: frame - Math.round(delaySeconds * fps), fps, config: { damping: 15, stiffness: 140, mass: 0.8 } });
  const exit = interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], clamp);
  return { p, style: { opacity: Math.min(1, p * 2.5) * exit, transform: `translateY(${(1 - p) * 60}px) scale(${0.92 + 0.08 * p})` } as React.CSSProperties };
};

/** Compare, stacked: the first card on top, the second dropping in under it. */
const StackedCompare: React.FC<{ o: Extract<Overlay, { kind: 'compare' }> }> = ({ o }) => {
  const theme = useTheme();
  const a = usePop(0);
  const b = usePop(o.rightAt - o.start);
  const pane = (p: typeof o.left, style: React.CSSProperties) => {
    const tone = p.tone === 'bad' ? theme.danger : p.tone === 'good' ? theme.accent : theme.accent2;
    return (
      <div style={style}>
        <Card style={{ padding: '34px 42px', borderColor: tone, boxShadow: `0 24px 60px rgba(0,0,0,0.45), 0 0 44px ${tone}55` }}>
          <Eyebrow color={tone}>{p.label}</Eyebrow>
          {p.big ? <div style={{ ...headline(theme, 140), lineHeight: 1.05, color: tone }}>{p.big}</div> : null}
          {p.text ? <div style={{ fontSize: 50, fontWeight: 700, lineHeight: 1.22, marginTop: p.big ? 12 : 0 }}>{p.text}</div> : null}
        </Card>
      </div>
    );
  };
  return (
    <div style={{ position: 'absolute', left: LAYOUT.safeX, right: LAYOUT.safeX, top: 260, display: 'flex', flexDirection: 'column', gap: 36 }}>
      {pane(o.left, a.style)}
      {pane(o.right, b.style)}
    </div>
  );
};

/** Flow, as a vertical list of steps joined by a line. */
const StackedFlow: React.FC<{ o: Extract<Overlay, { kind: 'flow' }> }> = ({ o }) => {
  const theme = useTheme();
  const box = usePop(0);
  return (
    <div style={{ position: 'absolute', left: LAYOUT.safeX, right: LAYOUT.safeX, top: 260, ...box.style }}>
      <Card style={{ padding: '36px 44px' }}>
        {o.title ? <Eyebrow>{o.title}</Eyebrow> : null}
        {o.nodes.map((n, i) => (
          <FlowRow key={n.text} start={o.start} at={n.at} text={n.text} icon={n.icon} last={i === o.nodes.length - 1} first={i === 0} gradient={theme.gradient} />
        ))}
      </Card>
    </div>
  );
};

const FlowRow: React.FC<{ start: number; at: number; text: string; icon: Parameters<typeof Icon>[0]['name']; last: boolean; first: boolean; gradient: string }> = ({ start, at, text, icon, last, first, gradient }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - Math.round((at - start) * fps), fps, config: { damping: 13, stiffness: 160 } });
  const grow = Math.min(1, p);
  return (
    <div style={{ maxHeight: 200 * grow, overflow: 'hidden', paddingTop: first ? 0 : 22 * grow }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 28, opacity: Math.min(1, p * 2) }}>
        <div style={{ width: 104, height: 104, flex: 'none', borderRadius: 52, display: 'grid', placeItems: 'center', background: last ? gradient : 'rgba(168,85,247,0.2)', border: `2px solid ${theme.accent2}`, boxShadow: last ? `0 0 34px ${theme.glow}` : undefined }}>
          <Icon name={icon} size={56} color={last ? theme.dark : theme.accent} width={2} />
        </div>
        <div style={{ fontSize: 48, fontWeight: 700, lineHeight: 1.15 }}>{text}</div>
      </div>
    </div>
  );
};

/* ---------- presenter, captions, tag, hook, end card ---------- */

/** The presenter, small and round in the lower left; it pops away for each `hide` span. */
const PresenterBubble: React.FC<{ baseSrc: string; from: number }> = ({ baseSrc, from }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const pin = spring({ frame, fps, config: { damping: 12, stiffness: 150 } });
  const pout = interpolate(frame, [durationInFrames - 6, durationInFrames], [1, 0], clamp);
  const s = LAYOUT.bubble.size;
  // The base is 16:9; scale it so the chosen span of its width fills the bubble, centred on the face.
  const w = s / LAYOUT.bubbleSpan;
  const h = (w * 9) / 16;
  return (
    <div
      style={{
        position: 'absolute',
        left: LAYOUT.bubble.left,
        top: LAYOUT.bubble.top,
        width: s,
        height: s,
        borderRadius: s / 2,
        overflow: 'hidden',
        transform: `scale(${Math.min(pin, 1.05) * pout})`,
        transformOrigin: 'bottom left',
        border: '5px solid transparent',
        backgroundImage: `linear-gradient(#000, #000), ${theme.gradient}`,
        backgroundOrigin: 'border-box',
        backgroundClip: 'padding-box, border-box',
        boxShadow: `0 20px 46px rgba(0,0,0,0.55), 0 0 36px ${theme.glow}`,
      }}
    >
      <OffthreadVideo src={staticFile(baseSrc)} muted startFrom={from} style={{ position: 'absolute', width: w, height: h, left: s / 2 - LAYOUT.face.x * w, top: s / 2 - LAYOUT.face.y * h, maxWidth: 'none' }} />
    </div>
  );
};

/**
 * Where the bubble would sit on top of something: a card low in the stage, or a phone (which is drawn wide). The
 * bubble steps away for those.
 */
function bubbleClashes(plan: ShortProps['plan']): { start: number; end: number }[] {
  return [
    ...plan.overlays.filter((o) => 'side' in o && o.side === 'center').map((o) => ({ start: o.start - 0.2, end: o.end + 0.2 })),
    ...plan.screens.filter((s) => s.frame === 'phone').map((s) => ({ start: s.start - 0.2, end: s.end + 0.2 })),
  ];
}

/** Spans of [0, end) not covered by any of `hide` (overlapping hides merge). */
function visibleSpans(end: number, hide: { start: number; end: number }[]): [number, number][] {
  const out: [number, number][] = [];
  let t = 0;
  for (const h of [...hide].sort((a, b) => a.start - b.start)) {
    if (h.start > t) out.push([t, Math.min(h.start, end)]);
    t = Math.max(t, h.end);
  }
  if (t < end) out.push([t, end]);
  return out.filter(([a, b]) => b - a > 0.3);
}

/** Big word-by-word captions under the stage, the word being spoken in gold. */
const Captions: React.FC<{ words: ShortProps['words']; maxWords: number; until: number }> = ({ words, maxWords, until }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const pages = useMemo(() => captionPages(words, maxWords), [words, maxWords]);
  if (t >= until) return null;
  const page = pages.find((p) => t >= p.start && t < p.end);
  if (!page) return null;
  const pop = spring({ frame: frame - Math.round(page.start * fps), fps, config: { damping: 14, stiffness: 220, mass: 0.6 } });
  return (
    <div style={{ position: 'absolute', left: LAYOUT.safeX + 10, right: LAYOUT.safeX + 10, top: LAYOUT.captionTop, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18, rowGap: 4, transform: `scale(${0.88 + 0.12 * Math.min(1, pop)})`, opacity: Math.min(1, pop * 2) }}>
      {page.words.map((w, i) => {
        const now = t >= w.start && t < (page.words[i + 1]?.start ?? page.end);
        const said = t >= w.start;
        return (
          <span
            key={i}
            style={{
              fontFamily: theme.font,
              fontWeight: 800,
              fontSize: 70,
              lineHeight: 1.12,
              letterSpacing: -0.5,
              color: now ? theme.gold : said ? '#ffffff' : 'rgba(255,255,255,0.88)',
              transform: now ? 'scale(1.06)' : undefined,
              display: 'inline-block',
              textShadow: '0 4px 0 rgba(6,13,31,0.9), 0 0 22px rgba(6,13,31,0.95), 3px 3px 0 rgba(6,13,31,0.9), -3px -3px 0 rgba(6,13,31,0.9), 3px -3px 0 rgba(6,13,31,0.9), -3px 3px 0 rgba(6,13,31,0.9)',
            }}
          >
            {captionText(w.word)}
          </span>
        );
      })}
    </div>
  );
};

/** The corner tag (e.g. "From part N of the series"), top centre, following whichever part the current clip comes from. */
const ShortTag: React.FC<{ template: string; spans: ShortProps['spans']; until: number }> = ({ template, spans, until }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  if (!template || t >= until) return null;
  const day = (spans.find((s) => t >= s.start && t < s.end) ?? spans[0])?.day;
  if (template.includes('{day}') && !day) return null;
  const p = interpolate(frame, [6, 18], [0, 1], clamp);
  return (
    <div style={{ position: 'absolute', top: LAYOUT.tagTop, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: p }}>
      <div style={{ padding: '10px 26px', borderRadius: 999, background: 'rgba(8,14,42,0.82)', border: `1.5px solid ${theme.stroke}`, fontFamily: '"JetBrains Mono", monospace', fontWeight: 600, fontSize: 23, letterSpacing: 2, color: theme.gold, textTransform: 'uppercase', boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
        ✦ {template.replace('{day}', String(day ?? ''))}
      </div>
    </div>
  );
};

/** The opening line, on screen from the very first frame (it is often the thumbnail). */
const Hook: React.FC<{ text: string }> = ({ text }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const settle = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const exit = interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: exit }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 760, background: 'linear-gradient(to bottom, rgba(6,13,31,0.92) 0%, rgba(6,13,31,0.75) 55%, rgba(6,13,31,0) 100%)' }} />
      <div style={{ position: 'absolute', left: LAYOUT.safeX + 40, right: LAYOUT.safeX + 40, top: 250, textAlign: 'center', transform: `scale(${1.04 - 0.04 * Math.min(1, settle)})` }}>
        <div style={{ ...headline(theme, 96), lineHeight: 1.1, color: theme.ink, textShadow: `0 0 36px ${theme.glow}, 0 6px 0 rgba(0,0,0,0.5)` }}>{text}</div>
        <div style={{ margin: '28px auto 0', height: 12, width: 360 * Math.min(1, settle), borderRadius: 6, background: theme.gradient, boxShadow: `0 0 22px ${theme.glow}` }} />
      </div>
    </AbsoluteFill>
  );
};

/** The closing card: the kit's `hero` mascot (if any), a headline, and "Comment <KEYWORD> <cta>". */
const EndCard: React.FC<{ headline: string; keyword: string; cta: string; url?: string }> = ({ headline: title, keyword, cta, url }) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fade = interpolate(frame, [0, 8], [0, 1], clamp);
  const up = spring({ frame: frame - 3, fps, config: { damping: 14, stiffness: 120 } });
  const word = spring({ frame: frame - 10, fps, config: { damping: 9, stiffness: 170 } });
  const glow = 0.5 + 0.5 * Math.sin(frame / 5);
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 32%, rgba(88,28,170,0.85), #060d1f 70%)' }} />
      <Sparkles seed={57} count={30} size={[8, 22]} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 210, height: 620, display: 'flex', justifyContent: 'center', transform: `translateY(${(1 - up) * 80}px)`, opacity: Math.min(1, up * 1.5) }}>
        <div style={{ position: 'relative', width: 620, height: 620 }}>
          <RuneRing size={620} style={{ left: 0, top: 0 }} />
          <div style={{ position: 'absolute', inset: 0, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <Mascot name="hero" height={520} float={10} />
          </div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: LAYOUT.safeX, right: LAYOUT.safeX, top: 870, textAlign: 'center', color: theme.ink, fontFamily: theme.font, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 30, opacity: Math.min(1, up * 1.4) }}>
        <div style={{ ...headline(theme, 112), lineHeight: 1.08, textShadow: `0 0 40px ${theme.glow}` }}>{title}</div>
        {url ? <div style={{ padding: '18px 34px', borderRadius: 999, background: 'rgba(8,14,42,0.85)', border: `2px solid ${theme.accent}`, fontSize: 32, fontWeight: 700, color: theme.ink, maxWidth: '100%', whiteSpace: 'nowrap' }}>{url}</div> : null}
        <div style={{ display: 'flex', alignItems: 'center', gap: 22, fontSize: 54, fontWeight: 800, color: theme.ink }}>
          Comment
          <span style={{ display: 'inline-block', padding: '10px 30px', borderRadius: 18, background: theme.gold, color: theme.dark, fontFamily: theme.display, fontWeight: 800, fontSize: 56, letterSpacing: 2, transform: `scale(${Math.min(1.08, 0.6 + 0.4 * word)}) rotate(${(1 - Math.min(1, word)) * -8}deg)`, boxShadow: `0 0 ${20 + 22 * glow}px rgba(242,201,76,0.7)` }}>{keyword}</span>
        </div>
        <div style={{ fontSize: 46, fontWeight: 700, color: theme.gold, marginTop: -8 }}>{cta}</div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- the composition ---------- */

export const Short: React.FC<ShortProps> = ({ plan, baseSrc, musicSrc, outroSrc, speech, broll, sfxSrc, screenSrc, kit, fps, durationInFrames, words, spans, clipsEnd }) => {
  const short = plan.short!;
  const total = durationInFrames / fps;
  useKitFonts(kit?.fonts ?? []);
  const kitContext: KitContextValue | undefined = kit ? { seriesName: kit.seriesName, day: spans[0]?.day ?? 1, total: kit.total, mascots: kit.mascots } : undefined;
  const endFrom = frames(clipsEnd, fps);
  return (
    <ThemeContext.Provider value={THEMES[kit?.theme ?? 'magic']}>
      <KitContext.Provider value={kitContext}>
        <AbsoluteFill style={{ background: '#060d1f' }}>
          <Backdrop />

          {plan.broll.map((b) => {
            const source = broll[b.id];
            if (!source) return null;
            return (
              <Sequence key={b.id} from={frames(b.start, fps)} durationInFrames={Math.max(1, frames(b.end - b.start, fps))} layout="none">
                <PortraitBroll source={source} focus={b.focus} first={b.start < 0.05} />
              </Sequence>
            );
          })}

          {plan.screens.map((s) => (
            <Sequence key={s.id} from={frames(s.start, fps)} durationInFrames={Math.max(1, frames(s.end - s.start, fps))} layout="none">
              <PortraitScreen screen={s} {...(screenSrc[s.id] ? { src: screenSrc[s.id] } : {})} />
            </Sequence>
          ))}

          {plan.overlays.map((o) => (
            <Sequence key={o.id} from={frames(o.start, fps)} durationInFrames={Math.max(1, frames(o.end - o.start, fps))} layout="none">
              <PortraitOverlay overlay={o} />
            </Sequence>
          ))}

          {short.bubble.show
            ? visibleSpans(clipsEnd, [...short.bubble.hide, ...bubbleClashes(plan)]).map(([a, b]) => (
                <Sequence key={`bubble-${a}`} from={frames(a, fps)} durationInFrames={frames(b - a, fps)} layout="none">
                  <PresenterBubble baseSrc={baseSrc} from={frames(a, fps)} />
                </Sequence>
              ))
            : null}

          {short.captions.show ? <Captions words={words} maxWords={short.captions.maxWords} until={clipsEnd} /> : null}
          <ShortTag template={short.tag} spans={spans} until={clipsEnd} />

          {short.hook ? (
            <Sequence durationInFrames={frames(short.hook.until, fps)} layout="none">
              <Hook text={short.hook.text} />
            </Sequence>
          ) : null}

          <Sequence from={endFrom} layout="none">
            <EndCard headline={short.endCard.headline} keyword={short.endCard.keyword} cta={short.endCard.cta} {...(short.endCard.url ? { url: short.endCard.url } : {})} />
          </Sequence>

          {/* The voice: the base's own audio, always playing, whether or not the bubble is on screen. */}
          <Sequence durationInFrames={endFrom} layout="none">
            <Audio src={staticFile(baseSrc)} {...(plan.mute.length ? { volume: (f: number) => presenterGain(f / fps, plan.mute) } : {})} />
          </Sequence>

          {plan.music && musicSrc ? <Audio src={staticFile(musicSrc)} volume={(f) => musicGain(f / fps, speech, plan.music!, total)} /> : null}

          {/* The closing cue: ducked under the last lines, opening up over the end card, ending with the video. */}
          {plan.music?.outro && outroSrc ? (
            <Sequence from={frames(plan.music.outro.from, fps)} layout="none">
              <Audio src={staticFile(outroSrc)} volume={(f) => outroGain(plan.music!.outro!.from + f / fps, speech, plan.music!, plan.music!.outro!.from, plan.music!.outro!.fadeInSeconds)} />
            </Sequence>
          ) : null}

          {plan.sfx.map((s, i) => {
            const src = sfxSrc[s.sound];
            if (!src) return null;
            return (
              <Sequence key={`${s.sound}-${i}`} from={frames(s.at, fps)} layout="none">
                <Audio src={staticFile(src)} volume={s.volume} />
              </Sequence>
            );
          })}
        </AbsoluteFill>
      </KitContext.Provider>
    </ThemeContext.Provider>
  );
};
