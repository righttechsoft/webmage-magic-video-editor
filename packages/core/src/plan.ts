import { z } from 'zod';

/** Seconds from the start of a media file or of the output timeline. */
const seconds = z.number().finite().nonnegative();

export const SourceSchema = z.object({
  id: z.string().min(1),
  path: z.string().min(1),
  kind: z.enum(['screen', 'camera', 'narration', 'audio']),
  fps: z.number().positive().optional(),
  duration: seconds.optional(),
});

const SpanSchema = z
  .object({ start: seconds, end: seconds })
  .refine((s) => s.end > s.start, { message: 'end must be after start' });

/** Tutorial mode: a span of rough footage retimed to fill a slot of the clean narration. */
export const SegmentSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  source: SpanSchema.and(z.object({ sourceId: z.string().min(1) })),
  target: SpanSchema,
  /** Playback speed applied to the source span (1 = unchanged). */
  speed: z.number().positive(),
  /** Seconds of last-frame hold appended when the source is shorter than the slot. */
  hold: seconds.default(0),
  /** 0-1 match confidence from the transcript alignment. */
  confidence: z.number().min(0).max(1),
  flagged: z.boolean().default(false),
  flagReason: z.string().optional(),
});

/** Podcast mode: a removed span of the original recording. */
export const CutSchema = z.object({
  id: z.string().min(1),
  sourceId: z.string().min(1),
  span: SpanSchema,
  reason: z.enum(['filler', 'pause', 'false-start', 'manual']),
  status: z.enum(['proposed', 'approved', 'rejected']).default('proposed'),
});

const Timed = { id: z.string().min(1), start: seconds, end: seconds };
/** An item revealed at an absolute time (seconds on the output timeline). */
const TimedItem = z.object({ text: z.string().min(1), at: seconds });

/** A key into the series kit's `mascots` (see kit.ts). */
const MascotKey = z.string().min(1);

export const ICONS = ['target', 'network', 'wand', 'coin', 'scroll', 'clock', 'phone', 'search', 'shield', 'star', 'bolt', 'crown', 'book', 'sparkle', 'key', 'chat'] as const;
const IconName = z.enum(ICONS);

const Side = z.enum(['left', 'right', 'center']);
const Pane = z.object({
  label: z.string(),
  big: z.string().optional(),
  text: z.string().optional(),
  tone: z.enum(['bad', 'good', 'neutral']).default('neutral'),
});

/** Animated on-screen graphics, drawn by Remotion over the base video. */
export const OverlaySchema = z.discriminatedUnion('kind', [
  z.object({ ...Timed, kind: z.literal('browserBuild'), url: z.string(), chip: z.string(), chipAt: seconds }),
  z.object({ ...Timed, kind: z.literal('keyword'), text: z.string(), sub: z.string().optional(), icon: IconName, side: Side }),
  z.object({ ...Timed, kind: z.literal('badge'), tag: z.string(), title: z.string(), chips: z.array(TimedItem) }),
  z.object({ ...Timed, kind: z.literal('lowerThird'), name: z.string(), title: z.string() }),
  z.object({ ...Timed, kind: z.literal('steps'), items: z.array(TimedItem).min(1) }),
  z.object({ ...Timed, kind: z.literal('programBadge'), title: z.string(), subtitle: z.string() }),
  z.object({ ...Timed, kind: z.literal('checks'), items: z.array(TimedItem).min(1), title: z.string().optional(), side: Side.default('left') }),
  z.object({ ...Timed, kind: z.literal('burst'), text: z.string() }),
  z.object({ ...Timed, kind: z.literal('arrowCue'), text: z.string() }),
  /** A big number that counts up ("$500"). */
  z.object({ ...Timed, kind: z.literal('stat'), value: z.string(), label: z.string(), sub: z.string().optional(), side: Side.default('right') }),
  /** A list of things that are not true or not wanted, each marked with a cross as it appears. */
  z.object({ ...Timed, kind: z.literal('crosses'), items: z.array(TimedItem).min(1), title: z.string().optional(), side: Side.default('left') }),
  /** A claim that gets struck through at `strikeAt`; `typed` types it out first. */
  z.object({ ...Timed, kind: z.literal('strike'), text: z.string(), sub: z.string().optional(), strikeAt: seconds, typed: z.boolean().default(false), side: Side.default('left') }),
  /** A section title: a banner, or a full-frame card that dims the presenter. */
  z.object({ ...Timed, kind: z.literal('section'), title: z.string(), eyebrow: z.string().optional(), mascot: MascotKey.optional(), style: z.enum(['banner', 'full']).default('banner') }),
  /** The series opener or closing card ("Day 1 of 3"). */
  z.object({ ...Timed, kind: z.literal('seriesCard'), variant: z.enum(['opener', 'end']), headline: z.string().optional(), sub: z.string().optional() }),
  /** A cluster of pills that pop in one by one. */
  z.object({ ...Timed, kind: z.literal('chips'), items: z.array(TimedItem).min(1), title: z.string().optional(), side: Side.default('right') }),
  /** Two cards either side of the presenter, left then right. */
  z.object({ ...Timed, kind: z.literal('compare'), left: Pane, right: Pane, rightAt: seconds }),
  /** A strip of linked steps along the bottom of the frame. */
  z.object({ ...Timed, kind: z.literal('flow'), title: z.string().optional(), nodes: z.array(z.object({ text: z.string().min(1), at: seconds, icon: IconName.default('star') })).min(2) }),
  z.object({ ...Timed, kind: z.literal('question'), text: z.string(), sub: z.string().optional(), side: Side.default('right') }),
  z.object({ ...Timed, kind: z.literal('bars'), title: z.string().optional(), side: Side.default('right'), items: z.array(z.object({ label: z.string(), value: z.number().min(0).max(1), at: seconds, tone: z.enum(['one', 'repeat']).default('one') })).min(1) }),
  /** A search box that types a query and finds nothing. */
  z.object({ ...Timed, kind: z.literal('search'), text: z.string(), result: z.string().optional(), side: Side.default('right') }),
  /** A page wireframe with problem spots circled one at a time. */
  z.object({ ...Timed, kind: z.literal('wireframe'), side: Side.default('right'), notes: z.array(z.object({ text: z.string().min(1), at: seconds, part: z.enum(['contact', 'phone', 'history']) })).min(1) }),
  /** A label pointing at a spot on a screen recording; x and y are 0-1 across the frame. */
  z.object({ ...Timed, kind: z.literal('callout'), text: z.string(), x: z.number().min(0).max(1), y: z.number().min(0).max(1), dir: z.enum(['left', 'right', 'up', 'down']).default('left') }),
  /** The mascot pops in beside the presenter, optionally saying something. */
  z.object({ ...Timed, kind: z.literal('mascot'), mascot: MascotKey, side: z.enum(['left', 'right']), say: z.string().optional() }),
]);

/**
 * A screen recording (or placeholder for one) that covers the presenter, who stays in a small bubble.
 * Without `src` it shows a labelled placeholder, so the edit can be reviewed before the footage exists.
 */
export const ScreenSchema = z
  .object({
    id: z.string().min(1),
    start: seconds,
    end: seconds,
    /** What this recording shows (the placeholder text). */
    label: z.string().min(1),
    /** The recording, relative to the project folder. */
    src: z.string().optional(),
    /** Seconds into the recording where playback begins. */
    trimStart: seconds.default(0),
    /** Playback speed of the recording (2 = twice as fast), e.g. to time-lapse a generation. */
    speed: z.number().positive().default(1),
    bubble: z.enum(['bottom-right', 'bottom-left', 'none']).default('bottom-right'),
    frame: z.enum(['browser', 'phone', 'none']).default('browser'),
    /** Address shown in the browser frame of the placeholder. */
    url: z.string().optional(),
    /**
     * Fits a long recording to this slot (`vedit clips` cuts work/clips/<id>.mp4, which the render then uses instead of
     * `src`). Anchors are [recording seconds, slot seconds]: between two anchors the recording plays at whatever speed
     * joins them, and after the last one its last frame holds. Several parts join several takes (e.g. a pickup), each
     * part's slot times carrying on from the last.
     */
    retime: z
      .object({ parts: z.array(z.object({ src: z.string().min(1), anchors: z.array(z.tuple([seconds, seconds])).min(2) })).min(1) })
      .optional(),
    /** An animated stand-in drawn in place of a recording (for screens with no real data to show). */
    mock: z.enum(['analytics', 'analytics-summary', 'message', 'chat', 'ai-site']).optional(),
    /** For `mock: 'message'`: a message typed into a plain composer, each line starting at `at` (output seconds). */
    message: z.object({ to: z.string(), subject: z.string(), lines: z.array(TimedItem).min(1) }).optional(),
    /** For `mock: 'chat'`: a phone conversation, each bubble popping in at `at` (output seconds). */
    chat: z
      .object({
        title: z.string().default('New customer'),
        lines: z.array(z.object({ who: z.enum(['customer', 'you']), text: z.string().min(1), at: seconds })).min(1),
      })
      .optional(),
    /**
     * For `mock: 'ai-site'`: a generic "made by AI" landing page (purple gradient, rounded cards). `swapTo` replaces the
     * headline at `swapAt` and `strikeAt` strikes it through (output seconds).
     */
    aiSite: z.object({ brand: z.string().optional(), headline: z.string(), sub: z.string().optional(), swapTo: z.string().optional(), swapAt: seconds.optional(), strikeAt: seconds.optional() }).optional(),
    /**
     * Vertical shorts: how much of the recording's width shows in the portrait frame (0.6 = the middle 60%), centred on
     * `x` (0-1 across the recording), optionally panning to `xEnd` over the slot. When that is taller than the frame,
     * `y` picks the part that shows (0 = top, 1 = bottom).
     */
    crop: z.object({ width: z.number().min(0.2).max(1).default(0.5), x: z.number().min(0).max(1).default(0.5), xEnd: z.number().min(0).max(1).optional(), y: z.number().min(0).max(1).default(0) }).optional(),
    /**
     * A push-in on part of the recording, for small details like a counter or a menu: it eases from the whole
     * recording to `scale`, holding the point (`x`, `y`, fractions of the recording) still, starting `at` seconds
     * into the slot.
     */
    zoom: z
      .object({
        scale: z.number().min(1).max(4),
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        at: seconds.default(0),
        seconds: z.number().positive().default(0.9),
      })
      .optional(),
  })
  .refine((s) => s.end > s.start, { message: 'end must be after start' });

/** A generated cutaway that covers the presenter while the original audio keeps playing. */
export const BrollSchema = z.object({
  id: z.string().min(1),
  start: seconds,
  end: seconds,
  /** Prompt for the still image (generated first so it can be approved cheaply). */
  imagePrompt: z.string().min(1),
  /** Prompt describing the motion for image-to-video. */
  motionPrompt: z.string().min(1),
  /** Seconds of video to generate (>= end - start). */
  clipSeconds: z.number().int().min(3).max(15),
  stillPath: z.string().optional(),
  clipPath: z.string().optional(),
  status: z.enum(['proposed', 'still-ready', 'approved', 'clip-ready']).default('proposed'),
  /** Vertical shorts: which part of the 16:9 image stays in the portrait crop, 0 = left edge, 1 = right edge. */
  focus: z.number().min(0).max(1).default(0.5),
  /**
   * Pins the presenter's own footage (from the same moment) onto a screen in the clip, in perspective.
   * `track` is the corner-tracking file `vedit track-screens` writes next to the clip.
   */
  screen: z
    .object({
      track: z.string().min(1),
      /** Width / height of the screen's real shape (16:10 for a laptop). */
      aspect: z.number().positive().default(1.6),
      /** Where the presenter sits horizontally in the source frame, 0 = left, 1 = right. */
      focus: z.number().min(0).max(1).default(0.55),
      /** Crop zoom on the presenter (defaults to the plan's base zoom); higher frames them tighter. */
      scale: z.number().min(1).optional(),
      /** Corner radius of the screen glass, in pixels of the cropped presenter frame (e.g. a phone's rounded corners). */
      radius: z.number().nonnegative().default(0),
      /** Draws a phone notch over the top of the inset. */
      notch: z.boolean().default(false),
      /** Mirror and grey the inset like the presenter, following `plan.looks` (when they are playing someone). */
      followLooks: z.boolean().default(false),
      /** Status bar pinned to the top of the screen, e.g. "Incoming call", changing at `at` (output seconds). */
      banner: z.array(z.object({ text: z.string().min(1), at: seconds, tone: z.enum(['call', 'missed']).default('call') })).default([]),
    })
    .optional(),
});

export const ZoomSchema = z.object({
  /** 1.15 means crop to 1/1.15 of the frame and scale back up. */
  scale: z.number().min(1),
  /** Which edge of the frame stays pinned while cropping. */
  anchor: z.enum(['top', 'center']),
});

/**
 * A camera move on the presenter: a hard punch-in, a pan, or a slow push, applied on top of `zoom`.
 * Outside every shot the framing returns to the base `zoom`.
 */
export const ShotSchema = z
  .object({
    id: z.string().min(1),
    start: seconds,
    end: seconds,
    /** Absolute zoom at the start of the shot (not relative to `zoom`). */
    scale: z.number().min(1).max(1.6),
    /** If set, the zoom drifts linearly to this value by the end of the shot. */
    scaleEnd: z.number().min(1).max(1.6).optional(),
    /** Horizontal framing: -1 = left edge of the source, 0 = centred, 1 = right edge. */
    panX: z.number().min(-1).max(1).default(0),
    panXEnd: z.number().min(-1).max(1).optional(),
    /** "cut" jumps instantly; "ease" glides in from the previous framing. */
    enter: z.enum(['cut', 'ease']).default('cut'),
    exit: z.enum(['cut', 'ease']).default('cut'),
  })
  .refine((s) => s.end > s.start, { message: 'end must be after start' });

/** A sound effect cue. `sound` names a file in the project's sfx/ folder, or a built-in synthesised sound. */
export const SfxSchema = z.object({
  at: seconds,
  sound: z.string().min(1),
  /** Linear gain relative to the sound's normalised level. */
  volume: z.number().min(0).max(1).default(0.5),
});

export const MusicSchema = z.object({
  path: z.string().min(1),
  /** Linear gain while the presenter is speaking / in the gaps between speech. */
  duckedVolume: z.number().min(0).max(1),
  openVolume: z.number().min(0).max(1),
  fadeInSeconds: seconds,
  fadeOutSeconds: seconds,
  /** Where the fade-out finishes, for music under the intro only; unset = to the end of the video. */
  endAt: seconds.optional(),
  /**
   * A second cue near the end (e.g. a swell under a closing card): `path` plays from `from` (output seconds) with its
   * own ending, ducked under speech like the bed and faded in over `fadeInSeconds`.
   */
  outro: z.object({ path: z.string().min(1), from: seconds, fadeInSeconds: seconds.default(1.5) }).optional(),
  /** Target integrated loudness of the final mix, in LUFS. */
  targetLufs: z.number(),
});

/**
 * A vertical short (1080x1920) cut from other videos. `vedit short-base` joins the clips into `work/base.mp4` and
 * writes the matching word transcript, so everything else in the plan is timed on the short's own timeline.
 */
export const ShortSchema = z.object({
  clips: z
    .array(
      z.object({
        id: z.string().min(1),
        /** The source video, relative to the project folder. */
        source: z.string().min(1),
        /** Its word-timed transcript (same timeline as `source`), relative to the project folder. */
        transcript: z.string().min(1),
        /** Seconds in the source; snapped to the nearest quiet point between words when the base is cut. */
        start: seconds,
        end: seconds,
        /** Which day of the series this comes from, for the corner tag. */
        day: z.number().int().positive().optional(),
      }),
    )
    .min(1),
  /** The opening line on screen, until `until` seconds. */
  hook: z.object({ text: z.string().min(1), until: seconds.default(2.6) }).optional(),
  /** The corner tag, e.g. "From part {day} of the series"; `{day}` becomes the current clip's day. Empty (the default) hides it. */
  tag: z.string().default(''),
  /**
   * The closing card, added after the last clip: "Comment <keyword> <cta>". No web address by default, so the video
   * stays usable if the page moves; `url` adds one if ever wanted.
   */
  endCard: z
    .object({
      seconds: z.number().positive().default(3.2),
      headline: z.string().default('Want the full walkthrough?'),
      keyword: z.string().default('GUIDE'),
      cta: z.string().default('for the link'),
      url: z.string().optional(),
    })
    .default({ seconds: 3.2, headline: 'Want the full walkthrough?', keyword: 'GUIDE', cta: 'for the link' }),
  /** The presenter in a small round bubble; `hide` lists spans (output seconds) where it steps away. */
  bubble: z.object({ show: z.boolean().default(true), hide: z.array(z.object({ start: seconds, end: seconds })).default([]) }).default({ show: true, hide: [] }),
  captions: z.object({ show: z.boolean().default(true), maxWords: z.number().int().min(1).max(8).default(4) }).default({ show: true, maxWords: 4 }),
});

export const PlanSchema = z
  .object({
    version: z.literal(1),
    name: z.string().min(1),
    mode: z.enum(['tutorial', 'podcast', 'talking-head', 'short']),
    sources: z.array(SourceSchema),
    segments: z.array(SegmentSchema).default([]),
    cuts: z.array(CutSchema).default([]),
    /** Base video file (relative to the project folder) the overlays are drawn on. */
    base: z.string().optional(),
    /**
     * `none` = a voice-only video: `base` is the narration audio, the branded backdrop fills the frame under the screens
     * and cards, and no presenter bubble is drawn (stage spans, screen bubbles and camera moves have nothing to show).
     */
    presenter: z.enum(['video', 'none']).default('video'),
    zoom: ZoomSchema.optional(),
    camera: z.array(ShotSchema).default([]),
    music: MusicSchema.optional(),
    /**
     * Spans where the presenter plays a part, e.g. the two sides of an acted conversation. `mirror` flips the frame and
     * `grayscale` drains the colour, so a second character reads as someone else; `label` is a speaker tag in the corner.
     */
    looks: z
      .array(z.object({ start: seconds, end: seconds, mirror: z.boolean().default(false), grayscale: z.boolean().default(false), label: z.string().optional(), tone: z.enum(['muted', 'accent']).default('accent') }))
      .default([]),
    /** Spans (output seconds) where the presenter's own audio is silenced, e.g. a stray laugh or sigh. */
    mute: z.array(z.object({ start: seconds, end: seconds, note: z.string().optional() })).default([]),
    /**
     * Spans (output seconds) where the presenter steps off into a small round bubble in a corner, over a branded
     * backdrop, so B-roll, screens and cards carry the picture. Screens inside a span don't draw their own bubble.
     */
    stage: z
      .array(z.object({ start: seconds, end: seconds, corner: z.enum(['bottom-right', 'bottom-left']).default('bottom-right') }).refine((s) => s.end > s.start, { message: 'end must be after start' }))
      .default([]),
    sfx: z.array(SfxSchema).default([]),
    overlays: z.array(OverlaySchema).default([]),
    broll: z.array(BrollSchema).default([]),
    screens: z.array(ScreenSchema).default([]),
    /** Series brand kit folder (relative to the project folder): theme, fonts, mascot art, shared sounds. */
    kit: z.string().optional(),
    /** Where this video sits in a series; shows a small "Day N" tag from `tagFrom` seconds. */
    series: z.object({ day: z.number().int().positive(), tagFrom: seconds }).optional(),
    short: ShortSchema.optional(),
  })
  .superRefine((plan, ctx) => {
    if (plan.mode === 'short' && !plan.short) ctx.addIssue({ code: 'custom', message: 'a short needs `short.clips`', path: ['short'] });
    const floor = plan.zoom?.scale ?? 1;
    const shots = [...plan.camera].sort((a, b) => a.start - b.start);
    shots.forEach((s, i) => {
      // Zooming out past the base framing would bring back the bottom of the frame the base zoom crops out (e.g. a logo on a shirt).
      if (Math.min(s.scale, s.scaleEnd ?? s.scale) < floor) {
        ctx.addIssue({ code: 'custom', message: `shot ${s.id} zooms out past the base zoom (${floor})`, path: ['camera'] });
      }
      const next = shots[i + 1];
      if (next && s.end > next.start) ctx.addIssue({ code: 'custom', message: `shots ${s.id} and ${next.id} overlap`, path: ['camera'] });
    });
  });

export type Source = z.infer<typeof SourceSchema>;
export type Segment = z.infer<typeof SegmentSchema>;
export type Cut = z.infer<typeof CutSchema>;
export type Overlay = z.infer<typeof OverlaySchema>;
export type Broll = z.infer<typeof BrollSchema>;
export type Screen = z.infer<typeof ScreenSchema>;
export type Zoom = z.infer<typeof ZoomSchema>;
export type Shot = z.infer<typeof ShotSchema>;
export type Sfx = z.infer<typeof SfxSchema>;
export type Music = z.infer<typeof MusicSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type Short = z.infer<typeof ShortSchema>;

export function parsePlan(json: unknown): Plan {
  return PlanSchema.parse(json);
}
