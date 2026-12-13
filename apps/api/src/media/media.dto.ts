import { z } from 'zod';
import { MAX_PHOTOS_PER_LISTING, MAX_VOICE_SECONDS } from './media.helpers.js';

export const ReorderPhotos = z.object({
  photoIds: z.array(z.uuid()).min(1).max(MAX_PHOTOS_PER_LISTING),
});
export type ReorderPhotosInput = z.infer<typeof ReorderPhotos>;

/** Multipart fields arrive as strings. */
export const VoiceUploadBody = z.object({
  durationS: z.coerce.number().positive().max(MAX_VOICE_SECONDS),
});
export type VoiceUploadBodyInput = z.infer<typeof VoiceUploadBody>;
