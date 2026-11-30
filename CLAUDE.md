# WebMage Magic Video Editor

AI-assisted video editing: one `projects/<name>/plan.json` drives a Remotion render. For the full workflow (planning, checkpoints, recording rules, house style), use the `magic-video-editor` skill in `plugin/skills/magic-video-editor/` and read its `references/` before making a video.

## Commands
- `pnpm install`, `pnpm test` (Vitest), `pnpm typecheck` (tsc across packages)
- `pnpm vedit doctor`: check ffmpeg, which API keys are set, spend cap
- `pnpm vedit narrate <project> [--sections 1,3] [--dry-run]`: ElevenLabs narration from `projects/<name>/narration.json` (script, voiceId, model, optional usdPer1kChars and `pauses`), one file per `## N. Title` section plus word timings, cached by input hash
- `pnpm vedit join-narration <project>`: join the sections with paragraph pauses at quiet points (pause lengths via `pauses` in narration.json); writes `work/narration-base.wav`, `work/transcript.json`, `work/paragraphs.json`
- `pnpm vedit transcribe <project>`: word transcript of `plan.base` with local faster-whisper (Python venv in `tools/.venv`)
- `pnpm vedit record <project> [--check] [--headed] [--allow-writes]`: run `projects/<name>/recording.json` in Chrome (Playwright) to `work/recording/screen.mp4` + `actions.json`; `--check` dry-runs with a screenshot per step
- `pnpm vedit record-login <project>`: the human logs in by hand; session saved to `projects/<name>/auth/` (gitignored)
- `pnpm vedit clips <project> [slot ...]`: cut each screen slot with `retime` anchors into `work/clips/<slot>.mp4`; the render uses it instead of `src`
- `pnpm vedit sfx-plan <project> [--scale 0.7]`: rewrite `plan.sfx` from the overlays (overwrites hand edits)
- `pnpm vedit previews <project> [--at 12.5,40] [--kinds stat,flow] [--resume]`: stills to `work/previews/`
- `pnpm vedit render <project> [--draft] [--test [--range 160-170]]`: final (`out/final.mp4`), half-res draft or a short test span, mastered to `plan.music.targetLufs` (default -14). Memory: `RENDER_CONCURRENCY`, `RENDER_VIDEO_CACHE_MB`, `RENDER_X264_PRESET=veryfast`, `RENDER_X264_THREADS=2`
- `pnpm vedit short-base <project> [--encode]`: vertical shorts; snap clip cuts to quiet points, write `work/clips.json` + moved transcript (`--encode` cuts `work/base.mp4`)
- `pnpm vedit camera-plan <project>`: talking-head mode; rewrite `plan.camera` with a framing change every ~4-5 s
- `pnpm vedit broll-stills|broll-clips <project> [--dry-run]`: fal.ai B-roll; clips only for stills with status `approved`
- `pnpm vedit track-screens <project>`: track screen corners in B-roll clips (Python venv with opencv)
- Demo app for the recorder: `node packages/recorder/fixtures/serve.mjs` (http://127.0.0.1:4173)

## Plan essentials
- `presenter: "none"` = voice-only: `base` is the narration audio, a branded backdrop fills the frame, centre graphics sit mid-frame, enlarged.
- `plan.screens` = screen-recording slots. With no `src` (or a missing file) they render a labelled placeholder. `zoom` pushes in on a detail; `retime: { parts: [{ src, anchors: [[recSec, slotSec], ...] }] }` fits a long take to the slot.
- `plan.overlays` = timed graphics by `kind` (see `OverlaySchema` in `packages/core/src/plan.ts`). Items inside take their own `at`.
- `plan.kit` = brand kit folder with `brand.json` (theme `magic` or `studio`, fonts, mascots by key) and optional `sfx/` overrides.
- `plan.music` = bed under the intro (`endAt`), ducked under speech.
- `mode: "short"` + `plan.short` = 1080x1920 short cut from other videos (see the skill's `references/shorts.md`).

## Layout
- `packages/core`: plan schema (zod), config/.env loader, CostTracker, timing helpers
- `packages/pipeline`: the `vedit` CLI
- `packages/recorder`: Playwright recorder
- `packages/remotion`: compositions, overlays, themes, render entry points
- `projects/<name>/`: `plan.json`, `recording.json`, `narration.json`, script; `work/` and `out/` are gitignored
- `plugin/`: the Claude Code plugin with the skill

## Rules
- `plan.json` is the single source of truth; rendering from it must be free and repeatable. If a project has a `build-plan.mjs`, put changes there, not in plan.json.
- Every paid API call reserves its estimate on a `CostTracker` first (per-run cap `RUN_SPEND_CAP_USD`).
- Secrets live only in `.env` (gitignored). Never print, log or commit keys. Never put credentials in a recording script or plan; use `record-login`.
- Recorder steps marked `writes: true` (create/change/delete/send real data) refuse to run without `--allow-writes`; only pass it once the human approves recording against that app.
- Top-level navigation outside `baseUrl`/`allowedOrigins` is blocked.
- Never upload or publish a video; the output stops at a file.
- Ask before spending (narration, B-roll) and before long final renders; send keyframe stills and a draft first.
