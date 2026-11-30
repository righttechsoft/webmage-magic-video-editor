# Gotchas (each one cost a re-record or a re-render)

## Recording
- **`text=Foo` matches the first element containing that text anywhere,** and a hover's scrollIntoView then jumps the page to it. Target buttons by role and name. If a hidden copy matches first, use `text=Foo >> visible=true`.
- **CSS `zoom` on `<html>` also scales the injected cursor,** so it misses its targets. Zoom a content wrapper instead.
- **Tabs that refetch after opening** snap the scroll a few seconds later. Open the tab before the slot starts and let it settle.
- **A scroll's `at` is when it starts; the log time is when it ends.**
- **Responsive navs collapse** at narrower widths. Record at 1600x900 or wider.
- **`--check` skips write steps,** so it can't switch a setting back off. Use a real run with `--allow-writes`.
- **When filming a real browser,** info bars ("being debugged", "being controlled") appear and disappear and shift the page down. Check the first take's crop.
- **Say "cut" out loud** when filming a human. They don't know the take has ended otherwise.
- **Personal data:** blur emails and other customers' names. Never open a dropdown that lists other customers.

## Audio
- **Whisper word times drift after pauses** (0.8 s late seen). Before cutting or muting on transcript times, check the audio level around the spot and re-check the result by ear or with the recogniser.
- **TTS alignment is up to about 0.2 s out.** Join at the quietest point, not the midpoint (see `narration.md`).

## Editing
- **Cut video on whole frames.** Unsnapped cut times drop whole video frames but exact audio, so a camera change on the audio time lands one frame off ("a frame fast-forwarded").
- **After cutting a base video, check every join:** camera moves and sounds that land just beside a join, and picture changes a fraction of a second apart.
- **Re-check the whole video, not only the spot the reviewer named.** Keep every fix in the build script so a rebuild keeps it.

## Rendering
- **Remotion's temp folders leak** (hundreds of GB). Use a private TEMP per run and clean it up (the Magic Video Editor does this for you).
- **Long renders die with their terminal.** Run them detached from the session that started them (a closed terminal, or an agent cleaning up its background processes, kills them), and log to a file.
- **ffmpeg drawtext on Windows** needs an explicit `fontfile='C\:/Windows/Fonts/arial.ttf'`.

## Process
- **Send keyframes before starting a draft,** even though rendering is free. The reviewer expects to sign off the look first.
- **Ask about B-roll clips explicitly** before the final, or long stills meant to move ship as stills.
- **Read usage or credit balances before and after** any run that spends them, and report the difference.
