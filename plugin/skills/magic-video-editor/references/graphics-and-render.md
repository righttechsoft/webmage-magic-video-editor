# Graphics and rendering

## Composition (Remotion)

One React composition reads the plan and draws, bottom to top:
1. **Base:** the presenter video, or, for voice-only, a branded animated backdrop (gradient plus slow particles) with the narration as audio.
2. **Screens:** each slot in a drawn browser frame (traffic lights and a URL bar, so the real browser chrome can be cropped off) or a phone frame. A slot with no `src` draws a labelled placeholder. A `zoom` pushes in on a detail.
3. **Overlays:** timed graphics by `kind`. In voice-only mode, centre graphics sit mid-frame and are scaled up (about 1.4x), since there's no face to sit beside.
4. **Audio:** base, ducked music, sound effects.

Get a 3-4 s change rhythm by tying overlays to sentence ends and to the points being made, not to a metronome.

Use `<OffthreadVideo>` for recordings. Stage every media file into Remotion's public folder for the render (copy or hard-link), and pass the plan as input props.

## Brand kit

A shared folder per series, so every episode matches:

```json
{ "name": "My Series", "theme": "mytheme",
  "fonts": [{ "family": "Inter", "weight": 800, "file": "fonts/Inter-800.ttf" }],
  "art": { "logo": "assets/logo.png", "character": "assets/character.png" } }
```

plus `sfx/` overrides and the theme's colours in code. Load fonts with `@remotion/fonts` or a FontFace before rendering.

## Generated art in your style (optional)

To get new characters or illustrations that match art you already have, *edit* the existing art rather than generating from scratch:
- FLUX Kontext (`fal-ai/flux-pro/kontext`) with the existing image on white as the reference. Prompt: "Replace the character with [the new character] ... Keep exactly the same art style, rendering, lighting, line quality, proportions and colour palette as the reference image ... plain white background, no text."
- If a trait of the original keeps leaking through (its ears or face shape on the new character), name it and rule it out: "no pointed ears, no snout."
- Cut out with BiRefNet (`fal-ai/birefnet/v2`), then trim the transparent edges.
- A set of six characters cost under $0.40, including three redraws. Fix the seed per character so redraws are deliberate.

## Sound effects without a library

Synthesise them with ffmpeg so there's nothing to license: a shaped noise band for whooshes, short sine or triangle tones with fast decay for pops, ticks and dings.

```js
const band = (seconds, filter, peak, width, gain) =>
  `anoisesrc=d=${seconds}:c=white:r=48000:a=1,${filter},aeval='val(0)*${gain}*exp(-pow((t-${peak})/${width},2))'`;
// whoosh: three bands that peak one after another, so the brightness rises as it passes (rumble, mid, air)
const whoosh =
  `${band(0.9, 'lowpass=f=700', 0.3, 0.13, 1.0)}[a];` +
  `${band(0.9, 'bandpass=f=1900:width_type=h:w=2200', 0.42, 0.11, 0.8)}[b];` +
  `${band(0.9, 'highpass=f=4500', 0.55, 0.09, 0.45)}[c];` +
  `[a][b][c]amix=inputs=3:normalize=0,afade=t=in:d=0.04,afade=t=out:st=0.75:d=0.15`;
// whooshOut: the same with the peaks reversed. pop: a short upward sine chirp with a fast exponential decay.
```

Normalise every sound to the same peak (-6 dB) so plan volumes mean the same thing for all of them. `sfx-plan` places sounds from the overlays:
- **Whooshes** only on big transitions (into or out of full-screen cards and cutaways), at least 6 s apart. A whoosh on every graphic grates.
- Smaller reveals get a quiet pop, tick or ding.
- Dedupe sounds at the same time.

## Review renders

- `previews --at t1,t2,...`: one still per graphic, tiled into contact sheets in timeline order. This is the sign-off step, before any render.
- `render --draft`: half resolution, for watching.
- `render --test --range a-b`: a short span to check a fix.

## Mastering

Render the composition, then master the loudness with ffmpeg's two-pass `loudnorm` (measure, then apply):

```
loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json            # pass 1: read input_i, input_tp, input_lra, input_thresh, target_offset
loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=..:measured_TP=..:measured_LRA=..:measured_thresh=..:offset=..:linear=true
```

-14 LUFS suits YouTube and social. After each render, check: duration, `blackdetect=d=0.5:pix_th=0.1`, `silencedetect=n=-50dB:d=2.5`, `ebur128` integrated loudness. Look at the frames around any hit before calling it a fault; a planned fade to a dark card shows up as "black".

## Rendering gently (a machine someone is using)

A default Remotion render can take 6+ GB. To keep it near 2 GB:
- `concurrency: 1` (one render tab)
- `offthreadVideoCacheSizeInBytes`: 256-512 MB
- x264 preset `veryfast` and 2 threads (`-threads 2`). Otherwise x264 starts a thread per core and holds about 0.9 GB at 1080p.
- Run it at low process priority (`nice` on macOS/Linux, `start /low` on Windows), detached from the terminal that started it, with output going to a log file.

With these settings a 9-minute 1080p tutorial rendered in 21 minutes, and the half-res draft in 18.

## Temp folder leak (important)

Remotion copies the staged assets into a new OS temp folder for **every** render and every preview still, and never deletes them. One project reached 325 GB before the disk filled. Point `TEMP`/`TMP` at a private per-run folder and delete it on exit (the Magic Video Editor's `render` and `previews` do this). When rendering many stills, delete each still's `remotion-v4*` folder as soon as that still is done. Check free disk space before big runs. Give each still a watchdog timeout (one hung Chrome for 1h40m with no error).
