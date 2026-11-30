import { z } from 'zod';

const seconds = z.number().finite().nonnegative();

/** How to find an element on the page; the first field present wins. Prefer role/text/label over css. */
export const TargetSchema = z
  .object({
    role: z.string().optional(),
    name: z.string().optional(),
    text: z.string().optional(),
    label: z.string().optional(),
    placeholder: z.string().optional(),
    css: z.string().optional(),
    /** Which match to use when several elements fit (0 = first). */
    nth: z.number().int().nonnegative().default(0),
  })
  .refine((t) => t.role || t.text || t.label || t.placeholder || t.css, { message: 'target needs role, text, label, placeholder or css' });

const StepBase = {
  /** Don't start this step before this many seconds into the recording (syncs the action to the narration). */
  at: seconds.optional(),
  /** A reminder of what this step shows; used in logs and dry-run screenshots. */
  note: z.string().optional(),
  /** Mark steps that create, change, delete or send real data. They only run with --allow-writes. */
  writes: z.boolean().default(false),
};

export const StepSchema = z.discriminatedUnion('do', [
  z.object({ ...StepBase, do: z.literal('goto'), url: z.string() }),
  z.object({ ...StepBase, do: z.literal('click'), target: TargetSchema }),
  z.object({ ...StepBase, do: z.literal('hover'), target: TargetSchema }),
  z.object({ ...StepBase, do: z.literal('type'), target: TargetSchema, text: z.string(), delayMs: z.number().int().positive().default(70) }),
  /** Clicks the target, then inserts the text in one go, as a paste would. `textFile` is relative to the project folder. */
  z.object({ ...StepBase, do: z.literal('paste'), target: TargetSchema, text: z.string().optional(), textFile: z.string().optional() }),
  z.object({ ...StepBase, do: z.literal('press'), key: z.string() }),
  z.object({ ...StepBase, do: z.literal('scroll'), by: z.number(), seconds: z.number().positive().default(0.8) }),
  z.object({
    ...StepBase,
    do: z.literal('waitFor'),
    target: TargetSchema,
    /** `enabled`/`disabled` wait on a control's state, e.g. a Send button coming back once a long job finishes. */
    state: z.enum(['visible', 'hidden', 'attached', 'detached', 'enabled', 'disabled']).default('visible'),
    timeoutMs: z.number().int().positive().default(15000),
  }),
  z.object({ ...StepBase, do: z.literal('wait'), seconds: z.number().positive() }),
]);

export const RecordingScriptSchema = z.object({
  /** The app to record. Navigation outside these origins is refused. */
  baseUrl: z.string().url(),
  allowedOrigins: z.array(z.string().url()).default([]),
  viewport: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }).default({ width: 1920, height: 1080 }),
  /** Draw the fake mouse pointer. Turn it off for phone recordings, where a pointer looks wrong. */
  cursor: z.boolean().default(true),
  /** Emulate a phone: mobile user agent, touch, and the page's mobile viewport meta tag. */
  mobile: z.boolean().default(false),
  /** Frames per second of the output video. */
  fps: z.number().int().positive().default(25),
  /** Logged-in browser state saved by `vedit record-login` (relative to the project folder). */
  storageState: z.string().optional(),
  /** Seconds to hold on the first and last frame, so the edit has room to breathe. */
  leadIn: seconds.default(0.6),
  leadOut: seconds.default(1.0),
  /**
   * Words to keep off screen (place names, phone numbers): any paragraph or line whose text contains one (case-insensitive)
   * is blurred in the page for the whole recording, so the blur scrolls with the content.
   */
  blurText: z.array(z.string().min(1)).default([]),
  steps: z.array(StepSchema).min(1),
}).superRefine((s, ctx) => {
  s.steps.forEach((step, i) => {
    if (step.do === 'paste' && (step.text === undefined) === (step.textFile === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['steps', i], message: 'paste needs exactly one of text or textFile' });
    }
  });
});

export type Target = z.infer<typeof TargetSchema>;
export type Step = z.infer<typeof StepSchema>;
export type RecordingScript = z.infer<typeof RecordingScriptSchema>;

export function parseRecordingScript(json: unknown): RecordingScript {
  return RecordingScriptSchema.parse(json);
}

/** What the recorder logs for each action, so later edits (zooms, pans) can follow the action without vision. */
export interface ActionLog {
  /** Seconds into the output video when the action happened. */
  t: number;
  kind: Step['do'];
  note?: string;
  /** Centre of the element acted on, in viewport pixels, when there is one. */
  x?: number;
  y?: number;
  /** The element's bounding box in viewport pixels. */
  box?: { x: number; y: number; width: number; height: number };
}
