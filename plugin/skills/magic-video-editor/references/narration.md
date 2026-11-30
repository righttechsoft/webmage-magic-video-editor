# Narration (voice-only videos)

A voice-only video is the cloned voice over full-screen recordings and graphics (`presenter: "none"`). The editor also supports a presenter on camera (`presenter: "video"`), full frame or in a corner bubble.

## 1. Clone the voice

- Use an ElevenLabs **professional** voice clone (not instant), trained on one to two hours of the person's own clean speech. Older podcasts and course recordings work well.
- Professional clones train **per model**. Check the voice is ready on the model you call (for example `eleven_v4`). Calling it on a model it hasn't been trained on gives a worse voice.

## 2. Write the script in sections

Write the script as markdown with `## N. Title` headings, one per chapter. Generate each section as its own file, so a fix to one section never regenerates the rest.

```json
// projects/<name>/narration.json
{ "script": "script.md", "voiceId": "<from ElevenLabs>", "model": "eleven_v4", "usdPer1kChars": 0.3 }
```

## 3. Generate with timings

```ts
const res = await fetch(
  `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_192`,
  { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ text, model_id: model }) },
);
const body = await res.json(); // { audio_base64, alignment: { characters, character_start_times_seconds, character_end_times_seconds } }
```

- Turn the character timings into word timings (split on whitespace, take the first character's start and the last character's end) and save `NN-title.words.json`. Every graphic is then timed to words, with no transcription needed.
- Reserve the cost on the CostTracker before each call, and cache by input hash.
- On a subscription, the characters actually billed can differ from the script length. Read the account usage before and after.

## 4. Pace it

ElevenLabs output is quite fast (about 190-200 wpm) and runs paragraphs together. When joining, insert a pause (about 0.45-0.9 s) between paragraphs and a longer one between sections, plus extra time wherever a graphic needs to stay on screen.

## 5. Check every word

Transcribe each section file locally with faster-whisper (`large-v3-turbo` on GPU, `small.en` on CPU is fine for checks) and diff it against the script.
- Whisper often invents a few words at the very end of a file. To settle a doubtful word, re-transcribe a 4 s window around it on its own.
- Never send the person's voice to services they haven't agreed to.

## 6. Join at the quietest point

ElevenLabs' alignment can be up to about 0.2 s out. A cut at the midpoint between two paragraphs' words can clip a word, which sounds like the audio skipping. Snap each cut to the quietest 30 ms window within ±0.25 s of the gap, and add 15 ms fades:

```js
function quietest(samples, sr, from, to, near) {
  const win = Math.round(0.03 * sr), hop = Math.round(0.005 * sr);
  let best = near, bestE = Infinity;
  for (let i = Math.round(from * sr); i + win <= Math.round(to * sr); i += hop) {
    let e = 0;
    for (let k = i; k < i + win; k++) e += samples[k] * samples[k];
    const c = (i + win / 2) / sr;
    e *= 1 + Math.abs(c - near) * 0.5;      // gently prefer the middle of the gap
    if (e < bestE) { bestE = e; best = c; }
  }
  return best;
}
```

(`vedit join-narration` does all of this.) Read samples with `ffmpeg -i file -f f32le -ac 1 -ar 48000 -`. After joining, shift every word time by its piece's offset and write the combined `transcript.json`. Re-run the Whisper diff on the joined track.

## 7. Music

Music goes under the intro only. A bed under a whole tutorial distracts. Duck it about 20 dB under the voice and fade it out on a musical phrase at the end of the hook.
