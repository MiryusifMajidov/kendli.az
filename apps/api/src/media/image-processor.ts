import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import sharp from 'sharp';
import {
  AVATAR_SIZE,
  MAX_INPUT_PIXELS,
  PHOTO_WEBP_QUALITY,
  VERIFICATION_MAX_SIDE,
  type ResizeStep,
} from './media.helpers.js';

export interface Rendition {
  key: string;
  body: Buffer;
  width: number;
  height: number;
}

/**
 * All outputs are re-encoded WebP. sharp drops EXIF/XMP/ICC (including GPS) unless
 * withMetadata() is called, which we never do; rotate() bakes the EXIF orientation in first.
 */
@Injectable()
export class ImageProcessor {
  async renditions(input: Buffer, plan: ResizeStep[]): Promise<Rendition[]> {
    const base = this.open(input);
    try {
      return await Promise.all(
        plan.map(async (step) => {
          const { data, info } = await base
            .clone()
            .resize({ width: step.maxSide, height: step.maxSide, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: PHOTO_WEBP_QUALITY })
            .toBuffer({ resolveWithObject: true });
          return { key: step.key, body: data, width: info.width, height: info.height };
        }),
      );
    } catch (err) {
      throw unreadable(err);
    }
  }

  async avatar(input: Buffer): Promise<Buffer> {
    try {
      return await this.open(input)
        .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE, fit: 'cover', position: 'attention' })
        .webp({ quality: PHOTO_WEBP_QUALITY })
        .toBuffer();
    } catch (err) {
      throw unreadable(err);
    }
  }

  /** Higher quality than listing photos so moderators can read the document. */
  async document(input: Buffer): Promise<Buffer> {
    try {
      return await this.open(input)
        .resize({ width: VERIFICATION_MAX_SIDE, height: VERIFICATION_MAX_SIDE, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer();
    } catch (err) {
      throw unreadable(err);
    }
  }

  private open(input: Buffer) {
    return sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).rotate();
  }
}

function unreadable(err: unknown) {
  if (err instanceof UnprocessableEntityException) return err;
  return new UnprocessableEntityException({ code: 'image_unreadable' });
}
