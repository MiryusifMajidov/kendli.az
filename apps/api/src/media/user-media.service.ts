import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { users } from '../database/schema/index.js';
import { ImageProcessor } from './image-processor.js';
import { avatarKey, ownedAvatarKey, sniffVoiceFormat, verificationKey, voiceKey } from './media.helpers.js';
import { MediaService } from './media.service.js';
import type { UploadedBinary } from './media.types.js';

/** Uploads that belong to a user rather than a listing: avatar, chat voice notes, ID verification. */
@Injectable()
export class UserMediaService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly media: MediaService,
    private readonly images: ImageProcessor,
  ) {}

  async setAvatar(userId: string, file: UploadedBinary): Promise<{ avatarUrl: string }> {
    const key = avatarKey(userId, randomUUID());
    await this.media.put(key, await this.images.avatar(file.buffer), 'image/webp');
    const avatarUrl = this.media.publicUrl(key);

    // The previous URL is read under a row lock so two concurrent uploads cannot both treat the
    // same old avatar as "previous" and leave one of the new objects orphaned.
    let previousUrl: string | null;
    try {
      previousUrl = await this.db.transaction(async (tx) => {
        const [user] = await tx
          .select({ avatarUrl: users.avatarUrl })
          .from(users)
          .where(and(eq(users.id, userId), isNull(users.deletedAt)))
          .for('update');
        if (!user) throw new NotFoundException({ code: 'user_not_found' });
        await tx.update(users).set({ avatarUrl }).where(eq(users.id, userId));
        return user.avatarUrl;
      });
    } catch (err) {
      await this.media.deleteMany([key]);
      throw err;
    }

    const previous = ownedAvatarKey(this.media.publicBaseUrl, previousUrl, userId);
    if (previous && previous !== key) await this.media.deleteMany([previous]);
    return { avatarUrl };
  }

  async uploadVoice(userId: string, file: UploadedBinary): Promise<{ key: string; url: string }> {
    const format = sniffVoiceFormat(file.buffer);
    if (!format) throw new BadRequestException({ code: 'unsupported_media_type' });
    const key = voiceKey(userId, randomUUID(), format.ext);
    await this.media.put(key, file.buffer, format.contentType);
    return { key, url: this.media.publicUrl(key) };
  }

  async uploadVerification(
    userId: string,
    front: UploadedBinary,
    selfie: UploadedBinary,
  ): Promise<{ frontKey: string; selfieKey: string }> {
    const [frontBody, selfieBody] = await Promise.all([
      this.images.document(front.buffer),
      this.images.document(selfie.buffer),
    ]);
    const id = randomUUID();
    const frontKey = verificationKey(userId, id, 'front');
    const selfieKey = verificationKey(userId, id, 'selfie');
    try {
      await this.media.put(frontKey, frontBody, 'image/webp');
      await this.media.put(selfieKey, selfieBody, 'image/webp');
    } catch (err) {
      await this.media.deleteMany([frontKey, selfieKey]);
      throw err;
    }
    return { frontKey, selfieKey };
  }
}
