import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, cancelRender, continueRender, delayRender, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
// Subpath imports: the core index also loads Node-only modules that can't go in the browser bundle.
import { cameraAt, cropOrigin } from '@magic-video/core/camera';
import { musicGain, outroGain, presenterGain } from '@magic-video/core/speech';
import { Broll } from './Broll';
import { OverlayView } from './overlays';
import type { KitProps, TalkingHeadProps } from './props';
import { DayTag, ScreenSlot, SpeakerTag, StageBackdrop, StageBubble } from './scenes';
import { KitContext, THEMES, ThemeContext, VoiceOnlyContext, type KitContextValue } from './theme';

export type { TalkingHeadProps };

const frames = (seconds: number, fps: number) => Math.round(seconds * fps);

/** Loads the kit's font files and holds the render until they are ready, so no frame is drawn in a fallback face. */
export function useKitFonts(fonts: KitProps['fonts']): void {
  const [handle] = useState(() => delayRender('kit fonts'));
  useEffect(() => {
    Promise.all(
      fonts.map((f) =>
        new FontFace(f.family, `url(${staticFile(f.src)})`, { weight: String(f.weight) }).load().then((face) => {
          document.fonts.add(face);
        }),
      ),
    )
      .then(() => continueRender(handle))
      .catch((e) => cancelRender(e));
  }, [fonts, handle]);
}

/** The presenter's video, cropped and scaled to the framing the plan asks for at this moment. */
const Presenter: React.FC<Pick<TalkingHeadProps, 'plan' | 'baseSrc'>> = ({ plan, baseSrc }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const zoom = plan.zoom ?? { scale: 1, anchor: 'center' as const };
  const state = cameraAt(frame / fps, plan.camera, { scale: zoom.scale, panX: 0 });
  const { x, y } = cropOrigin(state, zoom.anchor, width, height);
  // Playing a second character: the whole frame is mirrored and/or drained of colour for the span.
  const t = frame / fps;
  const look = plan.looks.find((l) => t >= l.start && t < l.end);
  const lookStyle: React.CSSProperties = look
    ? { ...(look.mirror ? { transform: 'scaleX(-1)' } : {}), ...(look.grayscale ? { filter: 'grayscale(1) contrast(1.06) brightness(0.96)' } : {}) }
    : {};
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#000', ...lookStyle }}>
      <OffthreadVideo
        src={staticFile(baseSrc)}
        {...(plan.mute.length ? { volume: (f: number) => presenterGain(f / fps, plan.mute) } : {})}
        style={{ width, height, transformOrigin: '0 0', transform: `scale(${state.scale}) translate(${-x}px, ${-y}px)` }}
      />
    </AbsoluteFill>
  );
};

export const TalkingHead: React.FC<TalkingHeadProps> = ({ plan, baseSrc, musicSrc, outroSrc, speech, broll, screens, sfxSrc, screenSrc, kit, fps, durationInFrames }) => {
  const total = durationInFrames / fps;
  // A cutaway followed straight away by another (overlapping or back to back) stays fully opaque until the next has
  // faded in over it, so a run of images cross-dissolves instead of dipping back to the presenter between each one.
  const FADE_FRAMES = 7;
  const nextOf = (b: { id: string; start: number; end: number }) => plan.broll.find((o) => o.id !== b.id && o.start > b.start && o.start <= b.end + 0.05);
  const brollFrames = (b: { id: string; start: number; end: number }) => {
    const next = nextOf(b);
    const own = frames(b.end - b.start, fps);
    return next ? Math.max(own, frames(next.start - b.start, fps) + FADE_FRAMES) : own;
  };
  // Voice-only: the base is the narration audio, so there is no face for a bubble or a stage to show.
  const voiceOnly = plan.presenter === 'none';
  const stages = voiceOnly ? [] : (plan.stage ?? []);
  // A screen inside a stage span leaves the bubble to the stage, so it stays put across the cut between slots.
  const onStage = (s: { start: number; end: number }) => stages.some((st) => s.start >= st.start - 0.05 && s.end <= st.end + 0.05);
  // Cards that span the frame width (a flow strip along the bottom, the series card, a full section card) would sit
  // over the bubble, so it steps out while they are up.
  const wide = plan.overlays.filter((o) => o.kind === 'flow' || o.kind === 'seriesCard' || (o.kind === 'section' && o.style === 'full'));
  const bubbleHides = (st: { start: number; end: number }): [number, number][] =>
    wide.filter((o) => o.end > st.start && o.start < st.end).map((o) => [frames(o.start - st.start, fps), frames(o.end - st.start, fps)]);
  useKitFonts(kit?.fonts ?? []);
  const kitContext: KitContextValue | undefined = kit ? { seriesName: kit.seriesName, day: plan.series?.day ?? 1, total: kit.total, mascots: kit.mascots } : undefined;
  return (
    <ThemeContext.Provider value={THEMES[kit?.theme ?? 'studio']}>
    <KitContext.Provider value={kitContext}>
    <VoiceOnlyContext.Provider value={voiceOnly}>
    <AbsoluteFill style={{ background: '#000' }}>
      {/* The presenter's own video; its audio keeps playing underneath every cutaway. Voice-only: the backdrop and the narration. */}
      {voiceOnly ? (
        <>
          <StageBackdrop />
          <Audio src={staticFile(baseSrc)} {...(plan.mute.length ? { volume: (f: number) => presenterGain(f / fps, plan.mute) } : {})} />
        </>
      ) : (
        <Presenter plan={plan} baseSrc={baseSrc} />
      )}

      {/* Stage spans: the presenter steps off into a corner bubble and a branded backdrop takes the frame. */}
      {stages.map((st, i) => (
        <Sequence key={`stage-bg-${i}`} from={frames(st.start, fps)} durationInFrames={frames(st.end - st.start, fps)} layout="none">
          <StageBackdrop />
        </Sequence>
      ))}

      {plan.broll.map((b) => {
        const source = broll[b.id];
        if (!source) return null;
        const track = screens[b.id];
        const inset =
          b.screen && track && !voiceOnly
            ? { config: b.screen, track, baseSrc, startFrom: frames(b.start, fps), zoom: plan.zoom?.scale ?? 1, looks: plan.looks }
            : undefined;
        return (
          <Sequence key={b.id} from={frames(b.start, fps)} durationInFrames={brollFrames(b)} layout="none">
            <Broll source={source} {...(inset ? { inset } : {})} fadeOut={!nextOf(b)} />
          </Sequence>
        );
      })}

      {plan.screens.map((s) => (
        <Sequence key={s.id} from={frames(s.start, fps)} durationInFrames={frames(s.end - s.start, fps)} layout="none">
          <ScreenSlot screen={s} {...(screenSrc[s.id] ? { src: screenSrc[s.id] } : {})} baseSrc={baseSrc} startFrom={frames(s.start, fps)} hideBubble={voiceOnly || onStage(s)} />
        </Sequence>
      ))}

      {stages.map((st, i) => (
        <Sequence key={`stage-bubble-${i}`} from={frames(st.start, fps)} durationInFrames={frames(st.end - st.start, fps)} layout="none">
          <StageBubble baseSrc={baseSrc} startFrom={frames(st.start, fps)} corner={st.corner} hide={bubbleHides(st)} />
        </Sequence>
      ))}

      {plan.looks.filter((l) => l.label).map((l, i) => (
        <Sequence key={`look-${i}`} from={frames(l.start, fps)} durationInFrames={Math.max(1, frames(l.end - l.start, fps))} layout="none">
          <SpeakerTag text={l.label!} tone={l.tone} />
        </Sequence>
      ))}

      {plan.series && kit ? (
        <Sequence from={frames(plan.series.tagFrom, fps)} layout="none">
          <DayTag from={0} />
        </Sequence>
      ) : null}

      {plan.overlays.map((o) => (
        <Sequence key={o.id} from={frames(o.start, fps)} durationInFrames={frames(o.end - o.start, fps)} layout="none">
          <OverlayView overlay={o} />
        </Sequence>
      ))}

      {plan.music && musicSrc ? (
        <Audio src={staticFile(musicSrc)} volume={(f) => musicGain(f / fps, speech, plan.music!, total)} />
      ) : null}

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
    </VoiceOnlyContext.Provider>
    </KitContext.Provider>
    </ThemeContext.Provider>
  );
};
