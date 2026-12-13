import {
  MAX_PHOTOS_PER_LISTING,
  buildPublicUrl,
  canViewListingPhotos,
  clampSignedUrlSeconds,
  isAllowedImageMime,
  isAllowedVoiceMime,
  isPermutation,
  isVerificationKeyOf,
  isVoiceKeyOf,
  listingPhotoPrefix,
  ownedAvatarKey,
  photoObjectKeys,
  photoSizePlan,
  photoSlotsLeft,
  sniffVoiceFormat,
  uploadErrorCode,
  uploadQuotaKey,
  uploadQuotaCost,
  uploadQuotaExceeded,
  UPLOAD_QUOTAS,
  verificationKey,
  voiceKey,
} from './media.helpers.js';
import { ReorderPhotos, VoiceUploadBody } from './media.dto.js';

const LISTING = '11111111-1111-4111-8111-111111111111';
const PHOTO = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';
const OTHER = '44444444-4444-4444-8444-444444444444';

describe('photo size plan', () => {
  it('produces 1600, 960 and 400 WebP keys under the photo prefix', () => {
    const prefix = listingPhotoPrefix(LISTING, PHOTO);
    expect(prefix).toBe(`listings/${LISTING}/${PHOTO}`);
    expect(photoSizePlan(prefix)).toEqual([
      { size: 1600, maxSide: 1600, key: `${prefix}/1600.webp` },
      { size: 960, maxSide: 960, key: `${prefix}/960.webp` },
      { size: 400, maxSide: 400, key: `${prefix}/400.webp` },
    ]);
    expect(photoObjectKeys(prefix)).toEqual(photoSizePlan(prefix).map((s) => s.key));
  });

  it('counts remaining slots against the per-listing cap', () => {
    expect(photoSlotsLeft(0)).toBe(MAX_PHOTOS_PER_LISTING);
    expect(photoSlotsLeft(7)).toBe(3);
    expect(photoSlotsLeft(12)).toBe(0);
  });
});

describe('mime filters', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'IMAGE/HEIF'])('accepts image %s', (m) => {
    expect(isAllowedImageMime(m)).toBe(true);
  });
  it.each(['image/gif', 'image/svg+xml', 'application/pdf', ''])('rejects image %s', (m) => {
    expect(isAllowedImageMime(m)).toBe(false);
  });
  it.each(['audio/mp4', 'audio/aac', 'audio/m4a', 'audio/ogg', 'audio/webm', 'audio/mpeg'])('accepts audio %s', (m) => {
    expect(isAllowedVoiceMime(m)).toBe(true);
  });
  it('rejects non-audio', () => {
    expect(isAllowedVoiceMime('video/mp4')).toBe(false);
  });
});

describe('sniffVoiceFormat', () => {
  const pad = (head: number[]) => Uint8Array.from([...head, ...new Array(16).fill(0)]);
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

  it('detects containers from magic bytes', () => {
    expect(sniffVoiceFormat(pad([0, 0, 0, 0x20, ...ascii('ftypM4A ')]))?.ext).toBe('m4a');
    expect(sniffVoiceFormat(pad(ascii('OggS')))?.ext).toBe('ogg');
    expect(sniffVoiceFormat(pad([0x1a, 0x45, 0xdf, 0xa3]))?.ext).toBe('webm');
    expect(sniffVoiceFormat(pad(ascii('ID3')))?.ext).toBe('mp3');
    expect(sniffVoiceFormat(pad([0xff, 0xfb]))?.ext).toBe('mp3');
    expect(sniffVoiceFormat(pad([0xff, 0xf1]))).toEqual({ ext: 'aac', contentType: 'audio/aac' });
  });

  it('rejects unknown or too-short input', () => {
    expect(sniffVoiceFormat(pad(ascii('<htm')))).toBeNull();
    expect(sniffVoiceFormat(Uint8Array.from([0xff, 0xf1]))).toBeNull();
  });
});

describe('isPermutation', () => {
  it('accepts the same ids in any order', () => {
    expect(isPermutation(['b', 'a', 'c'], ['a', 'b', 'c'])).toBe(true);
  });
  it('rejects missing, extra, foreign or duplicated ids', () => {
    expect(isPermutation(['a', 'b'], ['a', 'b', 'c'])).toBe(false);
    expect(isPermutation(['a', 'b', 'c', 'd'], ['a', 'b', 'c'])).toBe(false);
    expect(isPermutation(['a', 'b', 'x'], ['a', 'b', 'c'])).toBe(false);
    expect(isPermutation(['a', 'a', 'b'], ['a', 'b', 'c'])).toBe(false);
  });
});

describe('public URLs', () => {
  it('joins base and key without double slashes', () => {
    expect(buildPublicUrl('/media/kendli-media/', 'avatars/x.webp')).toBe('/media/kendli-media/avatars/x.webp');
  });
  it('never exposes private keys', () => {
    expect(() => buildPublicUrl('/media/b', verificationKey(USER, PHOTO, 'front'))).toThrow();
  });
});

describe('ownedAvatarKey', () => {
  const base = 'https://kendli.az/media/kendli-media';
  it('returns the key of our own previous avatar', () => {
    expect(ownedAvatarKey(base, `${base}/avatars/${USER}/a.webp`, USER)).toBe(`avatars/${USER}/a.webp`);
  });
  it('ignores foreign URLs, other users and traversal', () => {
    expect(ownedAvatarKey(base, null, USER)).toBeNull();
    expect(ownedAvatarKey(base, 'https://cdn.example.com/a.webp', USER)).toBeNull();
    expect(ownedAvatarKey(base, `${base}/avatars/${OTHER}/a.webp`, USER)).toBeNull();
    expect(ownedAvatarKey(base, `${base}/avatars/${USER}/../../listings/x`, USER)).toBeNull();
  });
});

describe('key ownership', () => {
  it('ties voice keys to their uploader', () => {
    const key = voiceKey(USER, PHOTO, 'm4a');
    expect(isVoiceKeyOf(key, USER)).toBe(true);
    expect(isVoiceKeyOf(key, OTHER)).toBe(false);
    expect(isVoiceKeyOf(`voice/${USER}/../x.m4a`, USER)).toBe(false);
  });
  it('ties verification keys to their uploader', () => {
    const key = verificationKey(USER, PHOTO, 'selfie');
    expect(key.startsWith('private/')).toBe(true);
    expect(isVerificationKeyOf(key, USER)).toBe(true);
    expect(isVerificationKeyOf(key, OTHER)).toBe(false);
  });
});

describe('mime parameters and non-audio ISO-BMFF', () => {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  it('ignores mime parameters sent by browsers', () => {
    expect(isAllowedVoiceMime('audio/webm;codecs=opus')).toBe(true);
    expect(isAllowedVoiceMime('Audio/Ogg; codecs="opus"')).toBe(true);
    expect(isAllowedImageMime('image/jpeg; charset=binary')).toBe(true);
    expect(isAllowedImageMime('image/svg+xml;foo=bar')).toBe(false);
  });
  it('refuses HEIC/AVIF images and QuickTime disguised as voice notes', () => {
    for (const brand of ['heic', 'mif1', 'avif', 'qt  ']) {
      expect(sniffVoiceFormat(Uint8Array.from([0, 0, 0, 0x18, ...ascii(`ftyp${brand}`), 0, 0, 0, 0]))).toBeNull();
    }
    expect(sniffVoiceFormat(Uint8Array.from([0, 0, 0, 0x18, ...ascii('ftypisom'), 0, 0, 0, 0]))?.ext).toBe('m4a');
  });
});

describe('canViewListingPhotos', () => {
  const owner = { id: USER, role: 'user' as const };
  const stranger = { id: OTHER, role: 'user' as const };
  const moderator = { id: OTHER, role: 'moderator' as const };
  it('shows active and sold listings to everyone', () => {
    expect(canViewListingPhotos({ status: 'active', userId: USER }, null)).toBe(true);
    expect(canViewListingPhotos({ status: 'sold', userId: USER }, stranger)).toBe(true);
  });
  it.each(['pending', 'rejected', 'archived'])('hides %s listings from anonymous users and strangers', (status) => {
    expect(canViewListingPhotos({ status, userId: USER }, null)).toBe(false);
    expect(canViewListingPhotos({ status, userId: USER }, stranger)).toBe(false);
    expect(canViewListingPhotos({ status, userId: USER }, owner)).toBe(true);
    expect(canViewListingPhotos({ status, userId: USER }, moderator)).toBe(true);
  });
});

describe('uploadErrorCode', () => {
  it('maps multer limit errors to coded responses', () => {
    expect(uploadErrorCode({ code: 'LIMIT_FILE_SIZE' })).toEqual({ status: 413, code: 'file_too_large' });
    expect(uploadErrorCode({ code: 'LIMIT_FILE_COUNT' })).toEqual({ status: 400, code: 'too_many_files' });
    expect(uploadErrorCode({ code: 'LIMIT_UNEXPECTED_FILE' })).toEqual({ status: 400, code: 'unexpected_file_field' });
    expect(uploadErrorCode({ code: 'LIMIT_FIELD_COUNT' })).toEqual({ status: 400, code: 'upload_limit_exceeded' });
  });
  it('leaves other errors alone', () => {
    expect(uploadErrorCode(undefined)).toBeNull();
    expect(uploadErrorCode(new Error('boom'))).toBeNull();
    expect(uploadErrorCode({ code: 'ECONNRESET' })).toBeNull();
  });
});

describe('upload quotas', () => {
  it('keys quotas per kind and user', () => {
    expect(uploadQuotaKey('voice', USER)).toBe(`media:quota:voice:${USER}`);
    expect(uploadQuotaKey('voice', USER)).not.toBe(uploadQuotaKey('avatar', USER));
  });
  it('counts listing photos, not requests', () => {
    expect(uploadQuotaCost('listingPhotos', 7)).toBe(7);
    expect(uploadQuotaCost('listingPhotos', 0)).toBe(1);
    expect(uploadQuotaCost('avatar', 1)).toBe(1);
    expect(uploadQuotaCost('voice', 3)).toBe(1);
  });
  it('lets a seller fill 20 listings with 10 photos each in an hour, one photo per request', () => {
    let used = 0;
    for (let i = 0; i < 20 * MAX_PHOTOS_PER_LISTING; i++) {
      used += uploadQuotaCost('listingPhotos', 1);
      expect(uploadQuotaExceeded('listingPhotos', used)).toBe(false);
    }
    expect(uploadQuotaExceeded('listingPhotos', UPLOAD_QUOTAS.listingPhotos + 1)).toBe(true);
  });
});

describe('clampSignedUrlSeconds', () => {
  it('keeps expiry between 1 second and 1 hour', () => {
    expect(clampSignedUrlSeconds(0)).toBe(1);
    expect(clampSignedUrlSeconds(300.7)).toBe(300);
    expect(clampSignedUrlSeconds(99999)).toBe(3600);
    expect(clampSignedUrlSeconds(Number.NaN)).toBe(60);
  });
});

describe('dto validation', () => {
  it('requires uuid photo ids', () => {
    expect(ReorderPhotos.safeParse({ photoIds: [PHOTO] }).success).toBe(true);
    expect(ReorderPhotos.safeParse({ photoIds: ['nope'] }).success).toBe(false);
    expect(ReorderPhotos.safeParse({ photoIds: [] }).success).toBe(false);
  });
  it('coerces and bounds voice duration', () => {
    expect(VoiceUploadBody.parse({ durationS: '12.5' })).toEqual({ durationS: 12.5 });
    expect(VoiceUploadBody.safeParse({ durationS: '61' }).success).toBe(false);
    expect(VoiceUploadBody.safeParse({ durationS: '0' }).success).toBe(false);
    expect(VoiceUploadBody.safeParse({}).success).toBe(false);
  });
});
