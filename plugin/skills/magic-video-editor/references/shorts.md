# Vertical shorts (1080x1920)

A short is cut from moments of longer videos you've already made, so it costs nothing to produce beyond a render.

## How it works

1. **Pick the moments.** Each clip is a span of another video plus that video's word-timed transcript (`transcript.json` from `vedit transcribe` or `vedit join-narration`). Aim for one idea, 20-45 s, that makes sense without the rest of the video.
2. **Write the plan** with `mode: "short"` and a `short` block:

```json
{
  "version": 1, "name": "Short: one idea", "mode": "short", "sources": [],
  "base": "work/base.mp4", "kit": "../my-kit",
  "short": {
    "clips": [
      { "id": "a", "source": "../Episode 1/out/final.mp4", "transcript": "../Episode 1/work/transcript.json", "start": 132.4, "end": 151.0, "day": 1 }
    ],
    "hook": { "text": "Stop writing tutorial scripts", "until": 2.6 },
    "tag": "From part {day} of the series",
    "endCard": { "headline": "Want the full walkthrough?", "keyword": "GUIDE", "cta": "for the link" },
    "bubble": { "show": false },
    "captions": { "show": true, "maxWords": 4 }
  }
}
```

3. **`vedit short-base <project>`** snaps each cut to the quietest point between words (so no word is clipped) and writes `work/clips.json` plus the moved `work/transcript.json`. Add `--encode` to cut `work/base.mp4`.
4. Everything else in the plan (overlays, screens, B-roll, sfx) is timed on the short's own timeline. Then `previews`, `render --draft`, `render` as usual.

## What changes in portrait

- Visuals fill the top 1240 px (the "stage"); captions sit below, word by word, `maxWords` at a time.
- 16:9 graphics are reused, scaled up: `side: center` sits low in the stage, `left`/`right` high. `compare` and `flow` restack vertically. `callout` isn't drawn.
- Screen recordings take `crop`: how much of the recording's width shows (`width: 0.5` = the middle half), centred on `x`, optionally panning to `xEnd`.
- B-roll takes `focus` (0 = left edge, 1 = right) to choose what stays in the portrait crop.
- The presenter (if the source has one) is an optional small round bubble; `bubble.hide` lists spans where it steps away.
- `hook` opens the short (it's often the thumbnail); `endCard` closes it with "Comment <KEYWORD> <cta>" and the kit's `hero` mascot if there is one. Leave `url` off so the video survives a page move.

## Rendering

Shorts render with 1 tab and a 512 MB frame cache by default (about 3.3 GB peak); `RENDER_X264_PRESET=veryfast` saves a little more.

## House style

- The first 2 seconds decide everything: open on the hook text and the most visual moment.
- Captions on, always (most people watch muted).
- Keep text 90 px inside every edge; platforms crop and overlay their own buttons, especially at the bottom right.
