import sharp from 'sharp';
import { ImageProcessor } from './image-processor.js';
import { photoSizePlan } from './media.helpers.js';

async function jpegWithExif(width: number, height: number, orientation: number) {
  return sharp({ create: { width, height, channels: 3, background: '#7a5' } })
    .jpeg()
    .withMetadata({ orientation, exif: { IFD0: { Copyright: 'gps-test' } } })
    .toBuffer();
}

describe('ImageProcessor', () => {
  const images = new ImageProcessor();

  it('honours EXIF orientation, never upscales and strips metadata', async () => {
    // Orientation 6 = rotate 90°, so a 1200x800 stored image displays as 800x1200.
    const out = await images.renditions(await jpegWithExif(1200, 800, 6), photoSizePlan('listings/l/p'));
    expect(out.map((r) => [r.width, r.height])).toEqual([
      [800, 1200],
      [640, 960],
      [267, 400],
    ]);
    const meta = await sharp(out[0].body).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });

  it('makes a square avatar', async () => {
    const meta = await sharp(await images.avatar(await jpegWithExif(900, 500, 1))).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([400, 400, 'webp']);
  });

  it('rejects bytes that are not an image with a coded error', async () => {
    await expect(images.document(Buffer.from('not an image'))).rejects.toMatchObject({
      response: { code: 'image_unreadable' },
    });
  });
});
