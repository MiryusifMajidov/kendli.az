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

  it('accepts a 50 MP camera photo and refuses oversized or costly files before decoding them', async () => {
    const blank = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#7a5' } });
    const camera = await blank(8160, 6144).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const [large] = await images.renditions(camera, photoSizePlan('listings/l/p'));
    expect([large.width, large.height]).toEqual([1205, 1600]);

    const tooLarge = { status: 413, response: { code: 'file_too_large' } };
    await expect(images.avatar(await blank(9000, 7000).jpeg().toBuffer())).rejects.toMatchObject(tooLarge);
    await expect(images.document(await blank(5200, 5000).jpeg({ progressive: true }).toBuffer())).rejects.toMatchObject(tooLarge);
    await expect(images.avatar(await blank(5200, 5000).png().toBuffer())).rejects.toMatchObject(tooLarge);
  }, 30_000);

  it('works on one photo at a time and goes on after a bad one', async () => {
    const photo = await jpegWithExif(900, 500, 1);
    const done: string[] = [];
    await Promise.all([
      images.document(photo).then(() => done.push('first')),
      images.document(Buffer.from('broken')).catch(() => done.push('broken')),
      images.avatar(photo).then(() => done.push('last')),
    ]);
    expect(done).toEqual(['first', 'broken', 'last']);
  });

  it('rejects bytes that are not an image with a coded error', async () => {
    await expect(images.document(Buffer.from('not an image'))).rejects.toMatchObject({
      response: { code: 'image_unreadable' },
    });
  });
});
