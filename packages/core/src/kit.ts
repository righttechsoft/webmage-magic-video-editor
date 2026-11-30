import { z } from 'zod';

/**
 * A series brand kit: one folder shared by every video in a series so they look and sound alike.
 * `brand.json` names the theme, fonts and mascot art; a `sfx/` folder beside it replaces built-in sounds.
 */
export const BrandKitSchema = z.object({
  name: z.string().min(1),
  theme: z.enum(['studio', 'magic']),
  /** Number of videos in the series. */
  total: z.number().int().positive(),
  /** Font files relative to the kit folder. */
  fonts: z.array(z.object({ family: z.string().min(1), weight: z.number().int(), file: z.string().min(1) })).default([]),
  /** Mascot / character art relative to the kit folder, by any key you choose (`hero` is used by the shorts end card). */
  mascots: z.record(z.string().min(1), z.string().min(1)).default({}),
});

export type BrandKit = z.infer<typeof BrandKitSchema>;

export const parseBrandKit = (json: unknown): BrandKit => BrandKitSchema.parse(json);
