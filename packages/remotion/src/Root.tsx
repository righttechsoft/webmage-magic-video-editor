import React from 'react';
import { Composition } from 'remotion';
import type { Plan } from '@magic-video/core';
import type { ShortProps, TalkingHeadProps } from './props';
import { Short } from './Short';
import { TalkingHead } from './TalkingHead';

const emptyPlan: Plan = {
  version: 1,
  name: 'preview',
  mode: 'talking-head',
  presenter: 'video',
  sources: [],
  segments: [],
  cuts: [],
  camera: [],
  looks: [],
  mute: [],
  stage: [],
  sfx: [],
  overlays: [],
  broll: [],
  screens: [],
};

const defaultProps: TalkingHeadProps = {
  plan: emptyPlan,
  baseSrc: 'base.mp4',
  speech: [],
  broll: {},
  screens: {},
  sfxSrc: {},
  screenSrc: {},
  fps: 25,
  durationInFrames: 25,
};

const shortDefaults: ShortProps = { ...defaultProps, plan: { ...emptyPlan, mode: 'short' }, words: [], spans: [], clipsEnd: 1 };

export const Root: React.FC = () => (
  <>
  <Composition
    id="TalkingHead"
    component={TalkingHead}
    width={1920}
    height={1080}
    fps={25}
    durationInFrames={25}
    defaultProps={defaultProps}
    calculateMetadata={({ props }) => ({ durationInFrames: props.durationInFrames, fps: props.fps })}
  />
  {/* Vertical shorts (1080 x 1920) for YouTube Shorts, Reels and TikTok. */}
  <Composition
    id="Short"
    component={Short}
    width={1080}
    height={1920}
    fps={25}
    durationInFrames={25}
    defaultProps={shortDefaults}
    calculateMetadata={({ props }) => ({ durationInFrames: props.durationInFrames, fps: props.fps })}
  />
  </>
);
