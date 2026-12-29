import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Env } from '../config/env.js';
import { buildPublicUrl, clampSignedUrlSeconds } from './media.helpers.js';

export interface StoredObject {
  key: string;
  lastModified: Date | null;
}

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

  /** Deletes up to 1000 objects and throws unless every one is gone. Deleting a missing key is not an error. */
  async deleteManyStrict(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    const out = await this.s3.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
      }),
    );
    if (out.Errors?.length) {
      throw new Error(`${out.Errors.length} object(s) not deleted, first error: ${out.Errors[0]!.Code ?? 'unknown'}`);
    }
  }

  /** Best-effort delete; an orphaned object is preferable to failing the user's request. */
  async deleteMany(keys: string[]): Promise<void> {
    try {
      await this.deleteManyStrict(keys);
    } catch (err) {
      this.logger.warn(`Failed to delete ${keys.length} object(s): ${(err as Error).message}`);
    }
  }

  /** Every object under the prefix, one page (up to 1000 objects) at a time. */
  async *listPages(prefix: string): AsyncGenerator<StoredObject[]> {
    let token: string | undefined;
    do {
      const out = await this.s3.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, ContinuationToken: token }),
      );
      yield (out.Contents ?? []).flatMap((o) => (o.Key ? [{ key: o.Key, lastModified: o.LastModified ?? null }] : []));
      token = out.IsTruncated ? out.NextContinuationToken : undefined;
    } while (token);
  }

  /** When the object was stored, or null if it does not exist. */
  async storedAt(key: string): Promise<Date | null> {
    try {
      const out = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return out.LastModified ?? null;
    } catch (err) {
      if (err instanceof S3ServiceException && err.$metadata.httpStatusCode === 404) return null;
      throw err;
    }
  }

  /** Short-lived URL for private objects (verification photos), meant for moderators only. */
  signedGetUrl(key: string, seconds: number): Promise<string> {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: clampSignedUrlSeconds(seconds),
    });
  }
}
