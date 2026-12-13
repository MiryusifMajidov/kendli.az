import { z } from 'zod';
import { LANGS } from './translation.logic.js';

export const TranslateRequest = z.object({
  kind: z.enum(['listing', 'comment']),
  id: z.uuid(),
  target: z.enum(LANGS),
});
export type TranslateRequestInput = z.infer<typeof TranslateRequest>;

export interface TranslateResponse {
  title?: string;
  text: string;
  target: 'az' | 'ru';
  cached: boolean;
  sameLanguage?: true;
}
