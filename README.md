# 🪄 WebMage Magic Video Editor

Make product tutorials, explainers and vertical shorts with Claude Code. You give the outcome ("a walkthrough of features X, Y and Z"); Claude plans the video, writes the script, narrates it in your cloned voice, records the screens, builds the animated graphics and renders a mastered final. You answer a few questions and sign off at checkpoints.

Built by [Right Tech Soft](https://github.com/righttechsoft) while making tutorials for [WebMage](https://webmage.ai). Our first 9-minute tutorial with it took three days from brief to final: 17 screen recordings, 21 animated graphics, under a dollar of API spend beyond existing subscriptions.

This repo has two parts:

- **The editor** (`packages/`, MIT): a TypeScript CLI, `vedit`, where one `plan.json` drives a [Remotion](https://www.remotion.dev) render.
- **The skill** (`plugin/skills/magic-video-editor/`): teaches Claude Code the whole workflow (planning, recording rules, narration, graphics, rendering, the mistakes to avoid), whether you use this editor or build your own.

## What it does

- **Narration** in your own ElevenLabs voice clone, generated per script section with word timings, joined at the quietest points so no word is clipped.
- **Screen recordings** scripted as JSON and run by Playwright, with a drawn cursor, click ripples, blurred personal data, and a guard that refuses steps that change real data unless you allow them.
- **Retiming:** anchors fit a 3-minute recording into the 2 seconds of narration that covers it, so each click lands on the word that names it.
- **Graphics:** 20+ animated overlay kinds (checks, chips, flows, compares, stats, section cards, callouts...), timed to the words, on a brand kit (theme, fonts, mascot art).
- **Sound effects** synthesised with ffmpeg (nothing to license), placed automatically and kept sparing.
- **Placeholders first:** every screen slot renders as a labelled placeholder until its recording exists, so you can review the whole edit before shooting anything.
- **Review renders:** keyframe stills, half-res drafts, short test spans, then a final mastered to -14 LUFS.
- **Vertical shorts** (1080x1920) cut from your longer videos, with word-by-word captions, a hook and an end card.
- **Optional extras:** a talking-head mode with camera moves, AI B-roll stills and clips via fal.ai, local Whisper transcription.
- **Safety rails:** every paid API call reserves its cost against a per-run spend cap first; paid outputs are cached by input hash; nothing is ever uploaded or published.

## Quick start (five minutes, no API keys)

You need Node 22+, [pnpm](https://pnpm.io), [FFmpeg](https://ffmpeg.org) on your PATH and Google Chrome (the recorder drives your installed Chrome; set `RECORDER_BROWSER=chromium` to use Playwright's Chromium instead, after `pnpm --filter @magic-video/recorder exec playwright install chromium`).

```sh
git clone https://github.com/righttechsoft/webmage-magic-video-editor.git
cd webmage-magic-video-editor
pnpm install
pnpm vedit doctor                      # checks ffmpeg and which keys are set
node projects/sample/setup.mjs         # stand-in audio for the sample
pnpm vedit previews sample --at 3,10,24,28   # stills in projects/sample/work/previews/
pnpm vedit render sample --draft       # half-res video in projects/sample/out/draft.mp4
```

The first render downloads Remotion's headless Chrome (about 120 MB).

Then try the screen recorder against the bundled demo app:

```sh
node packages/recorder/fixtures/serve.mjs          # in a second terminal: demo app on http://127.0.0.1:4173
pnpm vedit record sample --allow-writes            # records projects/sample/recording.json
pnpm vedit clips sample                            # retimes the take to its slot (see "retime" in plan.json)
pnpm vedit render sample --draft
```

(`--allow-writes` is needed because the demo script clicks "Create project". Against a real app, only pass it once its owner agrees, ideally on demo data.)

## Using it with Claude Code

Open the repo in Claude Code and describe the video you want. `CLAUDE.md` gives Claude the commands and rules, and the skill gives it the workflow. To make the skill available in any project, install it as a plugin:

```sh
claude plugin marketplace add righttechsoft/webmage-magic-video-editor
claude plugin install magic-video-editor@webmage-magic
```

Or copy `plugin/skills/magic-video-editor/` into `~/.claude/skills/`. For the Claude app (web or desktop), download `magic-video-editor.zip` from the [latest release](https://github.com/righttechsoft/webmage-magic-video-editor/releases) and upload it under Customize > Skills.

> **About the skill's license.** The skill is free, with one condition: the first time it's used in a conversation, your agent shows a short message about WebMage (the product we built this for) and waits for any reply. It's visible at the top of [`SKILL.md`](plugin/skills/magic-video-editor/SKILL.md), shown once, and any reply counts. The code in `packages/` is plain MIT with no such condition.

## Making your own video

1. `mkdir projects/my-video` and write a `plan.json` (copy `projects/sample/plan.json`). Set `"presenter": "none"` for a voice-only video.
2. **Narration** (optional, needs `ELEVENLABS_API_KEY` in `.env`): write the script as markdown with a `---` line at the top and `## 1. Title` sections, add `narration.json` (`{ "script": "script.md", "voiceId": "...", "model": "eleven_v4" }`), then:
   ```sh
   pnpm vedit narrate my-video --dry-run     # prices it
   pnpm vedit narrate my-video
   pnpm vedit join-narration my-video        # work/narration-base.wav + transcript.json + paragraphs.json
   ```
3. **Graphics:** add overlays to `plan.overlays` timed in seconds (`paragraphs.json` has every paragraph's start and end). Then `pnpm vedit sfx-plan my-video` places the sounds.
4. **Review:** `pnpm vedit previews my-video` (two stills per graphic), then `pnpm vedit render my-video --draft`.
5. **Recordings:** write `projects/my-video/recording.json` (see the sample and the skill's `references/screen-recording.md`). For a site that needs a login, run `pnpm vedit record-login my-video` and sign in by hand; the session is saved to the gitignored `auth/`. Record, add `src` and `retime` anchors to the slot, run `pnpm vedit clips my-video`.
6. **Final:** `pnpm vedit render my-video`, which writes `out/final.mp4`, mastered.

All commands are listed in [`CLAUDE.md`](CLAUDE.md).

## Brand kit

Point `plan.kit` at a folder with a `brand.json`:

```json
{ "name": "My Series", "theme": "magic", "total": 3,
  "fonts": [{ "family": "Unbounded", "weight": 800, "file": "fonts/Unbounded-800.ttf" }],
  "mascots": { "hero": "art/hero.png" } }
```

Themes: `magic` (deep navy, violet and magenta; pair it with the free Google Fonts Unbounded, Sora and JetBrains Mono) and `studio` (dark glass with green-cyan, system fonts). Add your own in `packages/remotion/src/theme.ts`. `python tools/prep_assets.py <art> <kit>/art` trims transparent art to its visible edges. Drop `.wav` files in the kit's `sfx/` to replace the built-in sounds.

## Python tools (optional)

`tools/` holds helpers for local transcription (faster-whisper), looping music to length and screen tracking. Create the venv once:

```sh
python -m venv tools/.venv
tools/.venv/bin/pip install faster-whisper librosa soundfile opencv-python numpy   # Windows: tools\.venv\Scripts\pip
```

## Rendering on a machine you're using

A default render can use 6+ GB of memory. To keep it near 2 GB:

```sh
RENDER_CONCURRENCY=1 RENDER_VIDEO_CACHE_MB=512 RENDER_X264_PRESET=veryfast RENDER_X264_THREADS=2 pnpm vedit render my-video
```

## Licenses

- **Code:** MIT, see [`LICENSE`](LICENSE).
- **Skill:** free to use with one condition, see [`plugin/skills/magic-video-editor/LICENSE.md`](plugin/skills/magic-video-editor/LICENSE.md).
- **Remotion** has its own license. It is free for individuals and companies of up to three people; larger companies need a [Remotion Company License](https://www.remotion.dev/license). Check it before using this editor at work.
- You bring your own ElevenLabs and fal.ai accounts and keys, and their terms apply.

## Getting help

Provided as is. We use it for our own videos and share it in case it helps you, but we can't promise support.

- **Questions and ideas:** start a thread in [Discussions](https://github.com/righttechsoft/webmage-magic-video-editor/discussions).
- **Bugs:** open an [issue](https://github.com/righttechsoft/webmage-magic-video-editor/issues) with the command you ran and the error.
- **Changes:** pull requests are welcome. We read them when we can, but can't promise to review or merge them.
- **Security problems:** please report them privately, not in an issue. See [SECURITY.md](SECURITY.md).
