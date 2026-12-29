/** Pure helpers for the media module: key layout, size plans, format detection and checks. */

export const MB = 1024 * 1024;

export const PHOTO_SIZES = [1600, 960, 400] as const;
export type PhotoSize = (typeof PHOTO_SIZES)[number];
/** The size whose dimensions are stored on listing_photos. */
export const PRIMARY_PHOTO_SIZE: PhotoSize = 1600;
export const PHOTO_WEBP_QUALITY = 80;

export const MAX_PHOTOS_PER_LISTING = 10;
/** Uploads are buffered in memory (15 MB each), and every client sends one photo per request. */
export const MAX_PHOTOS_PER_REQUEST = 1;
export const MAX_PHOTO_BYTES = 15 * MB;
export const MAX_AVATAR_BYTES = 10 * MB;
export const MAX_VERIFICATION_BYTES = 10 * MB;
export const MAX_VOICE_BYTES = 2 * MB;
export const MAX_VOICE_SECONDS = 60;
export const AVATAR_SIZE = 400;
export const VERIFICATION_MAX_SIDE = 2000;
/**
 * Pixel limits against decompression bombs. The site and the apps shrink photos to at most 2000 px first; the
 * account pages of the site send the original when the browser cannot shrink it, so camera files up to 60 MP
 * must work. Those are plain JPEG, which is decoded in strips and at a reduced scale. Every other kind of file
 * (progressive JPEG, PNG, WebP...) may have to be held in memory whole and gets the lower limit.
 */
export const MAX_PLAIN_JPEG_PIXELS = 60_000_000;
export const MAX_INPUT_PIXELS = 25_000_000;

export function inputPixelLimit(format: string, progressive: boolean): number {
  return format === 'jpeg' && !progressive ? MAX_PLAIN_JPEG_PIXELS : MAX_INPUT_PIXELS;
}
export const MAX_SIGNED_URL_SECONDS = 3600;

export const PRIVATE_PREFIX = 'private/';
/** ID photos; the nightly purge never looks outside this prefix. */
export const VERIFICATION_PREFIX = `${PRIVATE_PREFIX}verification/`;

export const IMAGE_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export const VOICE_MIME_TYPES: ReadonlySet<string> = new Set([
  'audio/mp4',
  'audio/aac',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/webm',
  'audio/mpeg',
]);

/** Browsers send parameters such as `audio/webm;codecs=opus`; only the bare type is compared. */
export function normalizeMime(mime: string): string {
  return mime.split(';')[0]!.trim().toLowerCase();
}

export function isAllowedImageMime(mime: string): boolean {
  return IMAGE_MIME_TYPES.has(normalizeMime(mime));
}

export function isAllowedVoiceMime(mime: string): boolean {
  return VOICE_MIME_TYPES.has(normalizeMime(mime));
}

export interface ResizeStep {
  size: PhotoSize;
  /** Bounding box: the longest side is at most `size`, never upscaled. */
  maxSide: number;
  key: string;
}

/*
 * Public keys: infra/Caddyfile serves only the shapes built below, so a new prefix, photo size or voice
 * extension must be added to its @public pattern too.
 */

/** listings/{listingId}/{photoId} — stored as listing_photos.object_key. */
export function listingPhotoPrefix(listingId: string, photoId: string): string {
  return `listings/${listingId}/${photoId}`;
}

export function photoSizeKey(prefix: string, size: PhotoSize): string {
  return `${prefix}/${size}.webp`;
}

/** The ordered list of renditions to produce for one listing photo. */
export function photoSizePlan(prefix: string): ResizeStep[] {
  return PHOTO_SIZES.map((size) => ({ size, maxSide: size, key: photoSizeKey(prefix, size) }));
}

export function photoObjectKeys(prefix: string): string[] {
  return PHOTO_SIZES.map((size) => photoSizeKey(prefix, size));
}

export function avatarKey(userId: string, id: string): string {
  return `avatars/${userId}/${id}.webp`;
}

export function voiceKey(userId: string, id: string, ext: VoiceFormat['ext']): string {
  return `voice/${userId}/${id}.${ext}`;
}

export function verificationKey(userId: string, id: string, side: 'front' | 'selfie'): string {
  return `${VERIFICATION_PREFIX}${userId}/${id}-${side}.webp`;
}

/** Lets other modules (chat) accept a voice key only if this user uploaded it. */
export function isVoiceKeyOf(key: string, userId: string): boolean {
  return new RegExp(`^voice/${escapeRegExp(userId)}/[0-9a-f-]{36}\\.(m4a|aac|ogg|webm|mp3)$`).test(key);
}

/** Lets other modules (users) accept verification keys only if this user uploaded them. */
export function isVerificationKeyOf(key: string, userId: string): boolean {
  return new RegExp(
    `^${VERIFICATION_PREFIX}${escapeRegExp(userId)}/[0-9a-f-]{36}-(front|selfie)\\.webp$`,
  ).test(key);
}

export function isPrivateKey(key: string): boolean {
  return key.startsWith(PRIVATE_PREFIX);
}

/** Public URL of an object; refuses private keys so they can never leak into a response. */
export function buildPublicUrl(publicBase: string, key: string): string {
  if (isPrivateKey(key)) throw new Error(`Refusing to build a public URL for private key "${key}"`);
  return `${publicBase.replace(/\/+$/, '')}/${key}`;
}

/** Returns the storage key of a user's previous avatar if the URL points at our own bucket, else null. */
export function ownedAvatarKey(publicBase: string, url: string | null, userId: string): string | null {
  if (!url) return null;
  const prefix = `${publicBase.replace(/\/+$/, '')}/`;
  if (!url.startsWith(prefix)) return null;
  const key = url.slice(prefix.length);
  return key.startsWith(`avatars/${userId}/`) && !key.includes('..') ? key : null;
}

/** True when `ids` contains exactly the elements of `existing`, each once. */
export function isPermutation(ids: readonly string[], existing: readonly string[]): boolean {
  if (ids.length !== existing.length) return false;
  const pending = new Set(existing);
  if (pending.size !== existing.length) return false;
  for (const id of ids) {
    if (!pending.delete(id)) return false;
  }
  return pending.size === 0;
}

export function photoSlotsLeft(currentCount: number): number {
  return Math.max(0, MAX_PHOTOS_PER_LISTING - currentCount);
}

export interface VoiceFormat {
  ext: 'm4a' | 'aac' | 'ogg' | 'webm' | 'mp3';
  contentType: string;
}

/** ISO-BMFF brands of still images and QuickTime video: they share the `ftyp` box with M4A but are not voice notes. */
const NON_AUDIO_FTYP_BRANDS: ReadonlySet<string> = new Set([
  'heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1', 'avif', 'avis', 'qt  ',
]);

/**
 * Detects the audio container from its leading bytes. The client-declared mime type is
 * only a first filter; the stored extension and Content-Type come from the actual bytes.
 */
export function sniffVoiceFormat(buf: Uint8Array): VoiceFormat | null {
  if (buf.length < 12) return null;
  const ascii = (start: number, end: number) => String.fromCharCode(...buf.subarray(start, end));
  if (ascii(4, 8) === 'ftyp') {
    return NON_AUDIO_FTYP_BRANDS.has(ascii(8, 12)) ? null : { ext: 'm4a', contentType: 'audio/mp4' };
  }
  if (ascii(0, 4) === 'OggS') return { ext: 'ogg', contentType: 'audio/ogg' };
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: 'webm', contentType: 'audio/webm' };
  }
  if (ascii(0, 3) === 'ID3') return { ext: 'mp3', contentType: 'audio/mpeg' };
  if (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) return { ext: 'aac', contentType: 'audio/aac' };
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return { ext: 'mp3', contentType: 'audio/mpeg' };
  return null;
}

export function clampSignedUrlSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return 60;
  return Math.min(MAX_SIGNED_URL_SECONDS, Math.max(1, Math.floor(seconds)));
}

/** Statuses whose photos anyone may see; pending/rejected/archived listings are visible to the owner and moderators only. */
const PUBLIC_LISTING_STATUSES: ReadonlySet<string> = new Set(['active', 'sold']);

export interface PhotoViewer {
  id: string;
  role: 'user' | 'moderator' | 'admin';
}

export function canViewListingPhotos(
  listing: { status: string; userId: string },
  viewer: PhotoViewer | null,
): boolean {
  if (PUBLIC_LISTING_STATUSES.has(listing.status)) return true;
  if (!viewer) return false;
  return viewer.id === listing.userId || viewer.role === 'moderator' || viewer.role === 'admin';
}

/**
 * Per-user upload quotas per hour; they bound storage growth from objects nothing references yet.
 * listingPhotos counts photos: a seller can post 10 photos on each of 25 listings an hour. The other kinds
 * count requests.
 */
export const UPLOAD_QUOTAS = {
  listingPhotos: 250,
  avatar: 10,
  voice: 120,
  verification: 5,
} as const;
export type UploadKind = keyof typeof UPLOAD_QUOTAS;
export const UPLOAD_QUOTA_WINDOW_S = 3600;

/** Units a request consumes: one per photo for listing photos (at least 1, so empty requests still count). */
export function uploadQuotaCost(kind: UploadKind, fileCount: number): number {
  if (kind !== 'listingPhotos') return 1;
  return Math.max(1, Math.floor(fileCount));
}

/** True when the window total after this request is over the kind's quota. */
export function uploadQuotaExceeded(kind: UploadKind, usedAfter: number): boolean {
  return usedAfter > UPLOAD_QUOTAS[kind];
}

export function uploadQuotaKey(kind: UploadKind, userId: string): string {
  return `media:quota:${kind}:${userId}`;
}

/**
 * Maps a multer limit error (Nest keeps it as the exception's `cause`) to this API's
 * `{ code }` convention so clients can show a localized message. Returns null for anything else.
 */
export function uploadErrorCode(cause: unknown): { status: 400 | 413; code: string } | null {
  const code = (cause as { code?: unknown } | null | undefined)?.code;
  if (typeof code !== 'string' || !code.startsWith('LIMIT_')) return null;
  if (code === 'LIMIT_FILE_SIZE') return { status: 413, code: 'file_too_large' };
  if (code === 'LIMIT_FILE_COUNT') return { status: 400, code: 'too_many_files' };
  if (code === 'LIMIT_UNEXPECTED_FILE') return { status: 400, code: 'unexpected_file_field' };
  return { status: 400, code: 'upload_limit_exceeded' };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
