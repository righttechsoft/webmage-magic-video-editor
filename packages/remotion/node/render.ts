import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import type { ShortProps, TalkingHeadProps } from '../src/props.js';

export type { BrollSource, KitProps, ScreenTrack, ShortProps, TalkingHeadProps } from '../src/props.js';

const ENTRY = resolve(dirname(fileURLToPath(import.meta.url)), '../src/index.ts');
/** Either composition's props; a short carries its caption words. */
export type RenderProps = TalkingHeadProps | ShortProps;
const isShort = (props: RenderProps): props is ShortProps => 'words' in props;
const compositionFor = (props: RenderProps) => (isShort(props) ? 'Short' : 'TalkingHead');

export interface RenderContext {
  serveUrl: string;
}

/** Bundles the compositions once; `publicDir` holds the staged media the composition references. */
export async function bundleProject(publicDir: string): Promise<RenderContext> {
  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir });
  return { serveUrl };
}

/** Renders single PNG frames (the approval previews). Frames are on the output timeline. */
export async function renderStills(
  ctx: RenderContext,
  props: RenderProps,
  stills: { frame: number; output: string }[],
): Promise<void> {
  const composition = await selectComposition({ serveUrl: ctx.serveUrl, id: compositionFor(props), inputProps: props });
  for (const s of stills) {
    mkdirSync(dirname(s.output), { recursive: true });
    await withWatchdog(
      renderStill({ composition, serveUrl: ctx.serveUrl, output: s.output, frame: s.frame, imageFormat: 'png', inputProps: props }),
      STILL_TIMEOUT_MS,
      `${basename(s.output)} still not done after ${STILL_TIMEOUT_MS / 60000} min; rerun with --resume`,
    );
    dropAssetCopies();
  }
}

/** A still normally takes a few seconds. One once hung Chrome for over an hour with no error. */
const STILL_TIMEOUT_MS = 3 * 60 * 1000;

function withWatchdog<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Every renderStill leaves a `remotion-v4.*` folder in the temp dir holding a copy of the media (about 830 MB for
 * a talking-head video), and Remotion never removes it: 300 stills filled 250 GB. Once a still has finished, its
 * folder is dead weight. Only runs when the temp dir is the private per-run one (`vedit-*`, see the pipeline's
 * runTemp.ts), so another process's live folders are never touched.
 */
function dropAssetCopies(): void {
  const tmp = tmpdir();
  if (!basename(tmp).startsWith('vedit-')) return;
  for (const name of readdirSync(tmp)) {
    if (!name.startsWith('remotion-v4')) continue;
    try {
      rmSync(join(tmp, name), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {
      // still locked; removed with the private folder at exit
    }
  }
}

export interface VideoOptions {
  output: string;
  /** Optional [from, to] frame range, for short test renders. */
  frameRange?: [number, number];
  /** A quick, small render for review: half resolution and a lighter encode. */
  draft?: boolean;
  onProgress?: (fraction: number) => void;
}

/** Renders the composite to H.264/AAC. Loudness is mastered separately afterwards. */
export async function renderVideo(ctx: RenderContext, props: RenderProps, opts: VideoOptions): Promise<void> {
  const composition = await selectComposition({ serveUrl: ctx.serveUrl, id: compositionFor(props), inputProps: props });
  mkdirSync(dirname(opts.output), { recursive: true });
  await renderMedia({
    composition,
    serveUrl: ctx.serveUrl,
    codec: 'h264',
    crf: opts.draft ? 26 : 14,
    // The encoder's look-ahead buffers were the biggest single memory user on a short (~0.9 GB of ~3.3 GB).
    // RENDER_X264_PRESET (e.g. veryfast) trades a slightly bigger file for much less memory.
    ...(process.env.RENDER_X264_PRESET ? { x264Preset: process.env.RENDER_X264_PRESET as 'veryfast' } : {}),
    ...(opts.draft ? { scale: 0.5 } : {}),
    pixelFormat: 'yuv420p',
    audioCodec: 'aac',
    audioBitrate: '256k',
    outputLocation: opts.output,
    inputProps: props,
    ...(opts.frameRange ? { frameRange: opts.frameRange } : {}),
    // Each parallel tab is a browser page holding video frames. Remotion's default here is 8; 4 rendered just as fast
    // in a full-res test with ~1.5 GB less memory. RENDER_CONCURRENCY overrides it.
    // Shorts get 1 tab and a 512 MB cache: measured peak about 3.3 GB for the whole render (browser ~1.3 GB, encoder
    // ~0.9 GB, Node ~0.7 GB, frame extraction ~0.5 GB), against 3.9 GB with 2 tabs and 1 GB. Slower, gentler.
    concurrency: Number(process.env.RENDER_CONCURRENCY ?? (isShort(props) ? 1 : 4)),
    // Remotion's <OffthreadVideo> frame cache defaults to half the free RAM at start (about 6 GB here), which starved
    // the machine. Capped at 2 GB; RENDER_VIDEO_CACHE_MB overrides it.
    offthreadVideoCacheSizeInBytes: Number(process.env.RENDER_VIDEO_CACHE_MB ?? (isShort(props) ? 512 : 2048)) * 1024 * 1024,
    // x264 starts a thread per core, each buffering frames: ~0.87 GB at 1080p even on veryfast.
    // With one render tab the browser sets the pace, so RENDER_X264_THREADS (e.g. 2) saves memory at no real cost.
    ...(process.env.RENDER_X264_THREADS
      ? { ffmpegOverride: ({ args }: { args: string[] }) => [...args.slice(0, -1), '-threads', process.env.RENDER_X264_THREADS!, ...args.slice(-1)] }
      : {}),
    onProgress: (p) => opts.onProgress?.(p.progress),
  });
}
