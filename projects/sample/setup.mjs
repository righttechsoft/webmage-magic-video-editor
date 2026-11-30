// Makes the sample project renderable with no API keys: a soft 30 s tone stands in for the narration, and an empty
// transcript stands in for the word timings. Replace both with real narration (`vedit narrate`) for your own video.
//
//   node projects/sample/setup.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const work = join(dirname(fileURLToPath(import.meta.url)), 'work');
mkdirSync(work, { recursive: true });

// An A-major pad with a slow swell, faded in and out.
const tone = (f) => `sine=f=${f}:d=30:sample_rate=48000`;
execFileSync(
  'ffmpeg',
  [
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', tone(220),
    '-f', 'lavfi', '-i', tone(277.18),
    '-f', 'lavfi', '-i', tone(329.63),
    '-filter_complex',
    '[0][1][2]amix=inputs=3:normalize=1,tremolo=f=0.25:d=0.4,volume=0.5,afade=t=in:d=2,afade=t=out:st=27:d=3[a]',
    '-map', '[a]', '-ac', '2', join(work, 'narration.wav'),
  ],
  { stdio: 'inherit' },
);
writeFileSync(join(work, 'transcript.json'), JSON.stringify({ segments: [] }, null, 2) + '\n');
console.log('sample ready: work/narration.wav (stand-in audio) and work/transcript.json');
