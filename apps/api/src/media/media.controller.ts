import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { FileFieldsInterceptor, FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface.js';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import type { AccessClaims } from '../auth/tokens.service.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ListingPhotosService } from './listing-photos.service.js';
import { ReorderPhotos, VoiceUploadBody, type ReorderPhotosInput, type VoiceUploadBodyInput } from './media.dto.js';
import {
  MAX_AVATAR_BYTES,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS_PER_REQUEST,
  MAX_VERIFICATION_BYTES,
  MAX_VOICE_BYTES,
  isAllowedImageMime,
  isAllowedVoiceMime,
} from './media.helpers.js';
import type { UploadedBinary } from './media.types.js';
import { UploadErrorsInterceptor } from './upload-errors.interceptor.js';
import { UploadQuotaService } from './upload-quota.service.js';
import { UserMediaService } from './user-media.service.js';

/** No `dest`/`storage` means multer keeps files in memory; the limits below bound that memory. */
function uploadOptions(maxBytes: number, maxFiles: number, accept: (mime: string) => boolean): MulterOptions {
  return {
    limits: { fileSize: maxBytes, files: maxFiles, fields: 5, fieldSize: 1024 },
    fileFilter: (_req, file, cb) => {
      if (accept(file.mimetype)) cb(null, true);
      else cb(new BadRequestException({ code: 'unsupported_media_type' }), false);
    },
  };
}

const fileSchema = { type: 'string', format: 'binary' } as const;

@ApiTags('media')
@Controller('media')
export class MediaController {
  constructor(
    private readonly photos: ListingPhotosService,
    private readonly userMedia: UserMediaService,
    private readonly quota: UploadQuotaService,
    private readonly jwt: JwtService,
  ) {}

  /** Public for active/sold listings; an optional bearer token lets owners and moderators see the rest. */
  @Get('listings/:listingId/photos')
  async listPhotos(
    @Param('listingId', new ParseUUIDPipe()) listingId: string,
    @Headers('authorization') authorization: string | undefined,
  ) {
    return this.photos.list(listingId, await this.optionalUserId(authorization));
  }

  @Post('listings/:listingId/photos')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { photos: { type: 'array', items: fileSchema } } } })
  @UseInterceptors(
    UploadErrorsInterceptor,
    FilesInterceptor('photos', MAX_PHOTOS_PER_REQUEST, uploadOptions(MAX_PHOTO_BYTES, MAX_PHOTOS_PER_REQUEST, isAllowedImageMime)),
  )
  async uploadPhotos(
    @CurrentUserId() userId: string,
    @Param('listingId', new ParseUUIDPipe()) listingId: string,
    @UploadedFiles() files: UploadedBinary[] | undefined,
  ) {
    await this.quota.take('listingPhotos', userId, files?.length ?? 0);
    return this.photos.upload(userId, listingId, files ?? []);
  }

  @Patch('listings/:listingId/photos/order')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  reorderPhotos(
    @CurrentUserId() userId: string,
    @Param('listingId', new ParseUUIDPipe()) listingId: string,
    @Body(new ZodValidationPipe(ReorderPhotos)) body: ReorderPhotosInput,
  ) {
    return this.photos.reorder(userId, listingId, body.photoIds);
  }

  @Delete('listings/:listingId/photos/:photoId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  deletePhoto(
    @CurrentUserId() userId: string,
    @Param('listingId', new ParseUUIDPipe()) listingId: string,
    @Param('photoId', new ParseUUIDPipe()) photoId: string,
  ) {
    return this.photos.remove(userId, listingId, photoId);
  }

  @Post('avatar')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { avatar: fileSchema } } })
  @UseInterceptors(UploadErrorsInterceptor, FileInterceptor('avatar', uploadOptions(MAX_AVATAR_BYTES, 1, isAllowedImageMime)))
  async uploadAvatar(@CurrentUserId() userId: string, @UploadedFile() file: UploadedBinary | undefined) {
    const upload = requireFile(file);
    await this.quota.take('avatar', userId);
    return this.userMedia.setAvatar(userId, upload);
  }

  @Post('voice')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { audio: fileSchema, durationS: { type: 'number' } } } })
  @UseInterceptors(UploadErrorsInterceptor, FileInterceptor('audio', uploadOptions(MAX_VOICE_BYTES, 1, isAllowedVoiceMime)))
  async uploadVoice(
    @CurrentUserId() userId: string,
    @UploadedFile() file: UploadedBinary | undefined,
    // Validated to reject over-long recordings early; the 2 MB cap is the hard bound.
    @Body(new ZodValidationPipe(VoiceUploadBody)) _body: VoiceUploadBodyInput,
  ) {
    const upload = requireFile(file);
    await this.quota.take('voice', userId);
    return this.userMedia.uploadVoice(userId, upload);
  }

  @Post('verification')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { front: fileSchema, selfie: fileSchema } } })
  @UseInterceptors(
    UploadErrorsInterceptor,
    FileFieldsInterceptor(
      [
        { name: 'front', maxCount: 1 },
        { name: 'selfie', maxCount: 1 },
      ],
      uploadOptions(MAX_VERIFICATION_BYTES, 2, isAllowedImageMime),
    ),
  )
  async uploadVerification(
    @CurrentUserId() userId: string,
    @UploadedFiles() files: { front?: UploadedBinary[]; selfie?: UploadedBinary[] } | undefined,
  ) {
    const front = files?.front?.[0];
    const selfie = files?.selfie?.[0];
    if (!front || !selfie) throw new BadRequestException({ code: 'verification_files_required' });
    await this.quota.take('verification', userId);
    return this.userMedia.uploadVerification(userId, front, selfie);
  }

  /** An absent or invalid token just means an anonymous viewer here. */
  private async optionalUserId(authorization: string | undefined): Promise<string | null> {
    const [scheme, token] = (authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) return null;
    try {
      return (await this.jwt.verifyAsync<AccessClaims>(token)).sub;
    } catch {
      return null;
    }
  }
}

function requireFile(file: UploadedBinary | undefined): UploadedBinary {
  if (!file) throw new BadRequestException({ code: 'no_files' });
  return file;
}
