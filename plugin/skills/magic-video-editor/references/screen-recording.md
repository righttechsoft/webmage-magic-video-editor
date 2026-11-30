# Screen recordings

## Planning the recordings (the part that saves the human the most time)

The human shouldn't have to work out what to demo. Claude does it:
1. **Research the product from its source.** Read the code, or ask an agent that works on the codebase: what each feature is called in the UI, what each button does, what costs money or usage, what changes real data, what's still in testing.
2. **Write a recording plan.** One entry per recording: the page, the steps, the narration line each step lands on, and what must stay **off camera** (other customers' names in dropdowns, account warnings, personal emails).
3. **Ask only what's the human's call** in a short numbered list: a spend cap, whether a real data-changing action may be shown or only a hover, whether a setting may be switched on for the take (and back off after).
4. Write the script to match the recordings, then generate the narration.

Use a demo/staging site with sample data wherever possible.

## Recorder (Playwright)

Each recording is a JSON script:

```json
{
  "baseUrl": "https://demo.example.com/app",
  "allowedOrigins": [],
  "storageState": "auth/state.json",
  "viewport": { "width": 1600, "height": 900 },
  "fps": 25, "leadIn": 0.5, "leadOut": 1.0,
  "blurText": ["someone@example.com"],
  "steps": [
    { "do": "wait", "seconds": 3.5, "note": "tab settles" },
    { "do": "click", "target": { "role": "button", "name": "Run report" }, "at": 4.2, "note": "'press Run report'" },
    { "do": "hover", "target": { "css": "text=Fix it >> visible=true" }, "note": "'one click on Fix it' (hover only)" },
    { "do": "click", "target": { "role": "button", "name": "Save" }, "writes": true }
  ]
}
```

- Step kinds: `goto`, `click`, `hover`, `type` (with a per-key delay), `paste`, `press`, `scroll` (by pixels over seconds), `waitFor`, `wait`.
- `at` is when the action *lands* (the click itself, not the glide before it), in seconds of the recording. Time it from the narration: recording time = narration time − slot start + `leadIn`.
- `writes: true` steps refuse to run without `--allow-writes`, and `--check` skips them.
- `note` holds the narration line, so the script reads against the script.
- Block top-level navigation outside `baseUrl` and `allowedOrigins`.
- Logins: `record-login` opens a headed browser, the human signs in, and the storage state is saved to the gitignored `auth/`. Never script a password.

**Capture:** use Chrome's CDP screencast (`Page.startScreencast`), which delivers JPEG frames with exact timestamps only when the page changes. Encode them with ffmpeg using each frame's real duration, so a still page costs nothing. Delete the JPEG frames after encoding, or they fill the disk (20+ GB over a few videos).

**Cursor:** browser video doesn't capture the mouse pointer. Inject a script into every page that draws a pointer following mouse events, with a ripple on each click. Make the recorder glide the mouse to each target (eased, about 0.5-0.8 s) before acting. Same-origin iframes should post their mouse events up to the top frame, offset by the iframe's position, so there is one pointer.

**Log every action** (`actions.json`: kind, target box, output time). Later edits like push-ins can then follow the action without looking at the video.

**Blur:** any block whose text contains a `blurText` entry is blurred on the page before capture. Form fields with personal data are blurred too.

## When a site blocks automated browsers

Some sites (behind Cloudflare and similar) block Playwright. Don't try to disguise the automation. Film the human's real, signed-in browser instead:
- The human clicks; Claude briefs each step first, waits for "ready", says "rolling, go", and says "cut" at the end.
- Film the screen with ffmpeg (`-f gdigrab -draw_mouse 1` on Windows, `avfoundation` on macOS, `x11grab` on Linux) cropped to the page area, at 30 fps, `-preset ultrafast -crf 16`.
- Check the crop on the first take: browser info bars appear and disappear and shift the page.
- A missed step is cheaper as a short pickup take, joined in the edit, than as a full retake.
- Keep anything that leaks other customers out of frame. Set dropdowns without opening the list, and switch accounts off camera.

## Fitting recordings to the narration (anchors)

A raw take is never the right length. A scan might take three minutes while the narration covers it in two seconds. For each slot, list anchors `[recording seconds, slot seconds]` (in the Magic Video Editor: `retime: { parts: [{ src, anchors }] }` on the screen slot, then `vedit clips`). Between two anchors the recording plays at whatever speed joins them; after the last anchor it holds its last frame until the slot ends.

```js
// anchors: [[6.0, 0], [13.0, 5.6], [33.8, 12.6], [36.0, 14.3]]  -> click at 33.8 s in the take lands at 12.6 s in the slot
for (let i = 0; i + 1 < anchors.length; i++) {
  const [a, oa] = anchors[i], [b, ob] = anchors[i + 1];
  const speed = (b - a) / (ob - oa);
  segs.push(`[0:v]trim=start=${a}:end=${b},setpts=(PTS-STARTPTS)/${speed},fps=25[s${i}]`);
}
graph = segs.join(';') + ';' + segs.map((_, i) => `[s${i}]`).join('') +
  `concat=n=${segs.length}:v=1:a=0,tpad=stop_mode=clone:stop_duration=${hold},trim=duration=${slotDur}[v]`;
```

- Put anchors on every click, every page change, and the start and end of every scroll. A slow stretch over a still page is invisible; a big speed-up across a scan reads as a cut, which is fine.
- Let a slot join several takes (`parts: [{src, anchors}, ...]`, one ffmpeg input each) for pickups.
- Find event times by tiling frames with their frame numbers drawn on (`drawtext=text='%{n}'`), not by guessing.
- Normalise every take to the same size first (crop and scale to 1600x900).

## On-screen honesty

- Show what really happens. If a real result contradicts the narration, change the words, don't hunt for a result that fits.
- Where a demo needs another company's product, consider a plain, unbranded local mock-up instead of its real UI.
- Keep offers and prices generic on screen, so a price change never forces a reshoot.
