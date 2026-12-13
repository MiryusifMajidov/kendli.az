import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Env } from '../config/env.js';
import { buildPublicUrl, clampSignedUrlSeconds } from './media.helpers.js';

/** Thin wrapper around the S3-compatible object store (SeaweedFS). */
@Injectable()
export class MediaService implements OnModuleInit {
  private readonly logger = new Logger(MediaService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly publicBase: string;

  constructor(config: ConfigService<Env, true>) {
    this.bucket = config.get('S3_BUCKET', { infer: true });
    this.publicBase = config.get('S3_PUBLIC_BASE', { infer: true });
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

  async onModuleInit() {
    try {
      await this.ensureBucket();
    } catch (err) {
      // Storage being briefly unavailable at boot must not take the whole API down; uploads will fail loudly instead.
      this.logger.error(`Could not ensure bucket "${this.bucket}": ${(err as Error).message}`);
    }
  }

  private async ensureBucket() {
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return;
    } catch (err) {
      if (!(err instanceof S3ServiceException) || err.$metadata.httpStatusCode !== 404) throw err;
    }
    try {
      await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
      this.logger.log(`Created bucket "${this.bucket}"`);
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name !== 'BucketAlreadyOwnedByYou' && name !== 'BucketAlreadyExists') throw err;
    }
  }

  /** Public URL served by Caddy. Throws for keys under private/. */
  publicUrl(key: string): string {
    return buildPublicUrl(this.publicBase, key);
  }

  get publicBaseUrl(): string {
    return this.publicBase;
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: key.startsWith('private/') ? 'private, no-store' : 'public, max-age=31536000, immutable',
      }),
    );
  }

  /** Best-effort delete; an orphaned object is preferable to failing the user's request. */
  async deleteMany(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    try {
      await this.s3.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
        }),
      );
    } catch (err) {
      this.logger.warn(`Failed to delete ${keys.length} object(s): ${(err as Error).message}`);
    }
  }

  /** Short-lived URL for private objects (verification photos), meant for moderators only. */
  signedGetUrl(key: string, seconds: number): Promise<string> {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: clampSignedUrlSeconds(seconds),
    });
  }
}
