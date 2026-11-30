# Architecture

## Layout

```
packages/
  core/       plan.json schema (zod), config + .env loader, CostTracker, shared timing helpers
  remotion/   the React compositions (16:9 tutorial, 9:16 short), overlays, theme, render entry points
  recorder/   Playwright screen recorder (step runner, screencast capture, drawn cursor, login)
  pipeline/   the `vedit` CLI that ties it together
projects/<name>/
  plan.json         the edit (committed)
  recording.json    the screen-recording script (committed)
  narration.json    script file, voice and model for `narrate` (committed)
  build-plan.mjs    optional per-video script that writes plan.json (committed)
  auth/             saved browser logins (gitignored: a session is a credential)
  work/             intermediate media: narration, recordings, clips, previews (gitignored)
  out/              draft.mp4, final.mp4 (gitignored)
tools/              Python helpers (transcribe, music extension, asset trimming)
```

Keep large media out of git (`*.mp4 *.wav *.mp3 *.mkv`, `projects/**/work/`, `projects/**/out/`).

## CLI (`vedit`)

| Command | Does |
|---|---|
| `doctor` | checks ffmpeg, API keys present (never prints them), spend cap |
| `transcribe <project>` | word-level transcript of the base with local faster-whisper |
| `narrate <project> [--sections 1,3] [--dry-run]` | ElevenLabs narration per script section, with word timings |
| `join-narration <project>` | joins the sections with paragraph pauses at quiet points; writes the base track, `transcript.json` and `paragraphs.json` |
| `clips <project> [slot ...]` | retimes recordings to their slots from `retime` anchors |
| `short-base <project> [--encode]` | cuts a vertical short's base from clips of other videos, snapped to quiet points |
| `sfx-plan <project>` | rewrites `plan.sfx` from the overlays |
| `record <project> [--check] [--allow-writes]` | runs a recording script; `--check` dry-runs with a screenshot per step |
| `record-login <project>` | the human logs in by hand; the session is saved to `auth/` |
| `previews <project> [--at 12.5,40]` | still frames for keyframe sheets |
| `render <project> [--draft] [--test --range 160-170]` | full render, half-res draft, or a short test span |

## The plan schema (abridged)

```ts
const seconds = z.number().min(0);
const Timed = { id: z.string(), start: seconds, end: seconds };

export const PlanSchema = z.object({
  version: z.literal(1),
  name: z.string(),
  base: z.string(),                                  // video file, or narration audio when presenter is 'none'
  presenter: z.enum(['video', 'none']).default('video'),
  kit: z.string().optional(),                        // shared brand kit folder
  overlays: z.array(OverlaySchema),                  // discriminated union on `kind`
  screens: z.array(z.object({
    ...Timed,
    label: z.string(),                               // shown on the placeholder until src exists
    src: z.string().optional(),
    trimStart: seconds.default(0),
    speed: z.number().positive().default(1),
    frame: z.enum(['browser', 'phone']).default('browser'),
    url: z.string().optional(),                      // drawn in the fake browser bar
    zoom: z.array(z.object({ start: seconds, end: seconds, x: z.number(), y: z.number(), scale: z.number() })).default([]),
  })),
  sfx: z.array(z.object({ at: seconds, sound: z.string(), volume: z.number().default(1) })).default([]),
  music: z.object({ path: z.string(), duckedVolume: z.number(), endAt: seconds.optional(), targetLufs: z.number().default(-14) }).optional(),
});
```

Overlay kinds that earned their place in a tutorial: `section` (a card per chapter, with optional brand art), `keyword` (one big word with an icon), `chips` (button names as they're said), `checks` / `crosses` (lists that tick in item by item), `steps`, `flow` (nodes joined by arrows), `compare` (two panes), `stat`, `question`, `callout` (arrow at a point on the screen), `mascot` (a character from the brand kit pops in, optionally saying something), `lowerThird`, `seriesCard` (opener/end). Every item inside an overlay has its own `at`, so lists build in time with the words.

Validate the plan with zod on every load and fail loudly. A typo in a timing should stop the render, not produce a silent glitch.

## CostTracker

```ts
export class CostTracker {
  totalUsd = 0;
  constructor(private capUsd: number, private logFile: string) {}
  reserve(e: { provider: string; operation: string; usd: number; note?: string }) {
    if (this.totalUsd + e.usd > this.capUsd) throw new Error(`Spend cap $${this.capUsd} would be exceeded by ${e.operation}`);
    this.totalUsd += e.usd;
    mkdirSync(dirname(this.logFile), { recursive: true });
    appendFileSync(this.logFile, JSON.stringify({ ...e, at: new Date().toISOString() }) + '\n');
  }
}
```

Call `reserve` *before* every paid request, with the live price where the provider exposes one. Cap from `RUN_SPEND_CAP_USD` in `.env`.

## Caching paid work

Hash the exact request inputs and write a JSON sidecar next to the output:

```ts
const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 16);
if (existsSync(out) && JSON.parse(readFileSync(out + '.json', 'utf8')).hash === hash) { /* cached, no charge */ }
```

Change one word of one section and only that section is regenerated.

## Per-video build script

Each video has a `build-plan.mjs` that assembles the plan from its inputs: it joins the narration, writes the transcript, lays out the graphics against paragraph times, and uses a slot's retimed clip once it exists. Hand edits to `plan.json` are lost on the next build, so put every change in the script.
