import React from 'react';
import { AbsoluteFill, Img, interpolate, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Broll as BrollPlan, Plan } from '@magic-video/core';
import { rectToQuad, toMatrix3d, type Point } from '@magic-video/core/homography';
import type { BrollSource, ScreenTrack } from './props';

/** The presenter's own footage, to be pinned onto a screen that appears in the clip. */
export interface ScreenInset {
  config: NonNullable<BrollPlan['screen']>;
  track: ScreenTrack;
  /** The presenter's original video (public folder path) and how far into it this cutaway starts. */
  baseSrc: string;
  startFrom: number;
  /** The base zoom, so the inset is framed like the presenter normally appears. */
  zoom: number;
  /** The plan's speaker looks, for insets that follow them (`config.followLooks`). */
  looks?: Plan['looks'];
}

/** A phone-style status bar: a pulsing green "Incoming call", or a red "Missed call". */
const CallBanner: React.FC<{ text: string; tone: 'call' | 'missed'; width: number }> = ({ text, tone, width }) => {
  const frame = useCurrentFrame();
  const pulse = 0.55 + 0.45 * Math.sin(frame / 3);
  const color = tone === 'call' ? '#22c55e' : '#ef4444';
  return (
    <div style={{ position: 'absolute', left: width * 0.07, right: width * 0.07, top: width * 0.17, padding: `${width * 0.035}px ${width * 0.05}px`, borderRadius: width * 0.06, background: 'rgba(16,18,28,0.82)', display: 'flex', alignItems: 'center', gap: width * 0.04, fontFamily: 'Inter, "Segoe UI", sans-serif', color: '#fff', boxShadow: '0 8px 24px rgba(0,0,0,0.35)' }}>
      <div style={{ width: width * 0.11, height: width * 0.11, borderRadius: '50%', flex: 'none', background: color, opacity: tone === 'call' ? pulse : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: width * 0.065 }}>
        {tone === 'call' ? '✆' : '✕'}
      </div>
      <div style={{ lineHeight: 1.15 }}>
        <div style={{ fontSize: width * 0.075, fontWeight: 700 }}>{text}</div>
        <div style={{ fontSize: width * 0.05, opacity: 0.7 }}>{tone === 'call' ? 'New customer' : 'New customer · just now'}</div>
      </div>
    </div>
  );
};

/** Corners of the tracked screen at `seconds` into the clip, interpolated between tracked frames. */
function cornersAt(track: ScreenTrack, seconds: number): Point[] {
  const pos = Math.min(track.frames.length - 1, Math.max(0, seconds * track.fps));
  const i = Math.floor(pos);
  const j = Math.min(track.frames.length - 1, i + 1);
  const k = pos - i;
  return track.frames[i]!.map((p, n) => [p[0] + (track.frames[j]![n]![0] - p[0]) * k, p[1] + (track.frames[j]![n]![1] - p[1]) * k] as Point);
}

/** The presenter video warped onto the tracked screen quad, in the same coordinate space as the clip. */
const ScreenVideo: React.FC<{ inset: ScreenInset }> = ({ inset }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const { config, track } = inset;

  // The clip is drawn with object-fit: cover, so map clip pixels to stage pixels the same way.
  const s = Math.max(width / track.width, height / track.height);
  const offX = (track.width * s - width) / 2;
  const offY = (track.height * s - height) / 2;
  const quad = cornersAt(track, frame / fps).map(([x, y]) => [x * s - offX, y * s - offY] as Point);

  // Crop the presenter's frame to the screen's shape, centred on where they sit.
  const cropH = height / (config.scale ?? inset.zoom);
  const cropW = Math.min(width, cropH * config.aspect);
  const cropX = Math.min(width - cropW, Math.max(0, config.focus * width - cropW / 2));
  const matrix = toMatrix3d(rectToQuad(cropW, cropH, quad as [Point, Point, Point, Point]));
  // Seconds on the output timeline, for the looks and the status bar.
  const t = (inset.startFrom + frame) / fps;
  const look = config.followLooks ? inset.looks?.find((l) => t >= l.start && t < l.end) : undefined;
  const banner = [...config.banner].reverse().find((b) => t >= b.at);

  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: cropW, height: cropH, overflow: 'hidden', borderRadius: config.radius, transformOrigin: '0 0', transform: matrix }}>
      <div style={{ position: 'absolute', inset: 0, transform: look?.mirror ? 'scaleX(-1)' : undefined, filter: look?.grayscale ? 'grayscale(1) contrast(1.06) brightness(0.96)' : undefined }}>
        <OffthreadVideo
          src={staticFile(inset.baseSrc)}
          startFrom={inset.startFrom}
          muted
          style={{ position: 'absolute', left: -cropX, top: 0, width, height, maxWidth: 'none', filter: 'brightness(0.94) contrast(1.04)' }}
        />
      </div>
      {config.notch ? <div style={{ position: 'absolute', left: cropW * 0.27, width: cropW * 0.46, top: 0, height: cropW * 0.09, borderRadius: `0 0 ${cropW * 0.06}px ${cropW * 0.06}px`, background: '#0b0d12' }} /> : null}
      {banner ? <CallBanner text={banner.text} tone={banner.tone} width={cropW} /> : null}
      {/* A faint diagonal glare so it reads as glass rather than a sticker. */}
      <AbsoluteFill style={{ background: 'linear-gradient(115deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0) 38%)' }} />
    </div>
  );
};

/** Full-screen cutaway: fades in and out, with a slow push-in so even a still feels alive. */
export const Broll: React.FC<{ source: BrollSource; inset?: ScreenInset; fadeOut?: boolean }> = ({ source, inset, fadeOut = true }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const fade = interpolate(frame, [0, 7, durationInFrames - 7, durationInFrames], [0, 1, 1, fadeOut ? 0 : 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const push = interpolate(frame, [0, durationInFrames], [1, source.kind === 'image' ? 1.1 : 1.04]);
  const style: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  };
  return (
    <AbsoluteFill style={{ opacity: fade, background: '#000', overflow: 'hidden' }}>
      {/* The push applies to the clip and the pinned screen together, so they never slide apart. */}
      <AbsoluteFill style={{ transform: `scale(${push})` }}>
        {source.kind === 'video' ? (
          <OffthreadVideo src={staticFile(source.src)} muted style={style} />
        ) : (
          <Img src={staticFile(source.src)} style={style} />
        )}
        {inset ? <ScreenVideo inset={inset} /> : null}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.45) 100%)' }} />
    </AbsoluteFill>
  );
};
