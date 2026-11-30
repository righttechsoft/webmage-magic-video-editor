# Making a video, start to finish

## 0. The brief

The human gives the outcome in a sentence or two: who it's for and what it should cover. They don't write the script or list the screens.

## 1. Research and plan

- Read the product's code, or ask an agent that knows it, for: feature names as they appear in the UI, what each does, what costs money or usage, what changes real data, and anything still in testing.
- Write `plan.md`: the sections, the recordings (page, steps, off-camera notes), the look (kit, graphics per section, push-ins), and a numbered list of questions for the human.
- Write the script as `## N. Title` sections. Model it on training videos the human likes: a hook that names the outcome, one section per feature, each with what it is, why it matters and a demo, and a short wrap-up with the next step.

**Checkpoint:** the human answers the questions and reads the script.

## 2. Narration

`narrate`, Whisper check, then `join-narration` (paragraph pauses at quiet points). See `narration.md`. Ask before generating: it uses the human's voice and their character quota.

## 3. Placeholder edit and keyframes

Write `plan.json` (or a `build-plan.mjs` that writes it from `paragraphs.json`), with every screen slot a labelled placeholder. Run `sfx-plan`. Then make contact sheets of one still per graphic, in order.

**Checkpoint:** the human signs off look, wording and timing on the sheets. A half-res placeholder draft is optional at this point.

## 4. Recordings

Record each one (Playwright, or the human clicking while the screen is filmed), normalise it, retime it to its slot with anchors, and drop it in. Check the credit or usage balance before and after, and stay under the agreed cap. Switch back anything that was switched on for a take.

## 5. Paid generation (only after approval)

Stills first. Clips only for the stills the human approves, and ask outright which cutaways get one and how long, so nothing meant to move is left still.

## 6. Draft, then final

- Half-res draft to the review folder, then send the human the link plus the checks (duration, loudness, no black frames or gaps).
- Apply numbered feedback as one pass. Back up the plan first, and reply point by point.
- Final at full res, gentle settings, mastered to -14 LUFS, copied to the review folder. **Never upload.**

## House style that held up with real viewers

- Something changes on screen every 3-4 s, tied to sentences, not on a fixed beat.
- Keep text and cards about 90 px from every edge. Instagram and Facebook zoom in after posting and clip the edges.
- Music under the intro only.
- Whooshes sparing (6 s or more apart, big transitions only).
- Section cards per chapter, in the brand's colours and art, give a series its identity.
- No dead moments and no flash cuts: never cut back to a presenter for a fraction of a second between visuals.
