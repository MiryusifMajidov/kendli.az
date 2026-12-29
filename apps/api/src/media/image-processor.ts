import { HttpException, Injectable, PayloadTooLargeException, UnprocessableEntityException } from '@nestjs/common';
import sharp, { type Sharp } from 'sharp';
import {
  AVATAR_SIZE,
  MAX_PLAIN_JPEG_PIXELS,
  PHOTO_WEBP_QUALITY,
  VERIFICATION_MAX_SIDE,
  inputPixelLimit,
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
 * Photos are processed one at a time in the whole process, because decoding a large one takes hundreds of MB.
 */
@Injectable()
export class ImageProcessor {
  private queue: Promise<unknown> = Promise.resolve();

  /** The input is decoded once, to the largest size; the smaller sizes are made from that. */
  renditions(input: Buffer, plan: ResizeStep[]): Promise<Rendition[]> {
    return this.run(input, async (image) => {
      const largest = Math.max(...plan.map((step) => step.maxSide));
      const { data, info } = await fitInside(image, largest).raw().toBuffer({ resolveWithObject: true });
      const raw = { width: info.width, height: info.height, channels: info.channels };
      const out: Rendition[] = [];
      for (const step of plan) {
        const made = await fitInside(sharp(data, { raw }), step.maxSide)
          .webp({ quality: PHOTO_WEBP_QUALITY })
          .toBuffer({ resolveWithObject: true });
        out.push({ key: step.key, body: made.data, width: made.info.width, height: made.info.height });
      }
      return out;
    });
  }

  avatar(input: Buffer): Promise<Buffer> {
    return this.run(input, (image) =>
      image
        .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE, fit: 'cover', position: 'attention' })
        .webp({ quality: PHOTO_WEBP_QUALITY })
        .toBuffer(),
    );
  }

  /** Higher quality than listing photos so moderators can read the document. */
  document(input: Buffer): Promise<Buffer> {
    return this.run(input, (image) => fitInside(image, VERIFICATION_MAX_SIDE).webp({ quality: 88 }).toBuffer());
  }

  /** Waits for the photos before this one, then checks the size and runs the work. */
  private run<T>(input: Buffer, work: (image: Sharp) => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      try {
        await assertDecodable(input);
        return await work(sharp(input, { limitInputPixels: MAX_PLAIN_JPEG_PIXELS, failOn: 'error' }).rotate());
      } catch (err) {
        throw unreadable(err);
      }
    });
    this.queue = result.catch(() => undefined);
    return result;
  }
}

/** Reads only the header, so an oversized image is refused before any of it is decoded. */
async function assertDecodable(input: Buffer) {
  const { format, width, height, isProgressive } = await sharp(input, { limitInputPixels: false }).metadata();
  if (width * height > inputPixelLimit(format, isProgressive === true)) {
    throw new PayloadTooLargeException({ code: 'file_too_large' });
  }
}

function fitInside(image: Sharp, side: number): Sharp {
  return image.resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true });
}

function unreadable(err: unknown) {
  return err instanceof HttpException ? err : new UnprocessableEntityException({ code: 'image_unreadable' });
}
