import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GetObjectCommand, NoSuchKey, S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import { eq } from 'drizzle-orm';
import type { Readable } from 'node:stream';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../database/database.module.js';
import { verificationRequests } from '../database/schema/index.js';
import { verificationImageKey, type VerificationImageSide } from './moderation.rules.js';

/**
 * Streams private ID photos to moderators through the API. Signed URLs point at the internal object
 * store, which browsers cannot reach, so the bytes are proxied here instead. MediaService keeps its S3
 * client private, so this service holds its own client built from the same settings.
 */
@Injectable()
export class VerificationImagesService {
  private readonly s3: S3Client;
  private readonly bucket: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    config: ConfigService<Env, true>,
  ) {
    this.bucket = config.get('S3_BUCKET', { infer: true });
    this.s3 = new S3Client({
      endpoint: config.get('S3_ENDPOINT', { infer: true }),
      region: 'us-east-1',
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.get('S3_ACCESS_KEY', { infer: true }),
        secretAccessKey: config.get('S3_SECRET_KEY', { infer: true }),
      },
    });
  }

  async open(requestId: string, side: VerificationImageSide): Promise<{ stream: Readable; length?: number }> {
    const [row] = await this.db
      .select({ frontKey: verificationRequests.frontKey, selfieKey: verificationRequests.selfieKey })
      .from(verificationRequests)
      .where(eq(verificationRequests.id, requestId));
    if (!row) throw new NotFoundException({ code: 'verification_not_found' });
    const key = verificationImageKey(row, side);
    if (!key) throw new NotFoundException({ code: 'image_not_found' });

    try {
      const out = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      if (!out.Body) throw new NotFoundException({ code: 'image_not_found' });
      return { stream: out.Body as Readable, length: out.ContentLength };
    } catch (err) {
      // Images are purged some days after the decision; a missing object is a normal outcome.
      if (err instanceof NoSuchKey || (err instanceof S3ServiceException && err.$metadata.httpStatusCode === 404)) {
        throw new NotFoundException({ code: 'image_not_found' });
      }
      throw err;
    }
  }
}
