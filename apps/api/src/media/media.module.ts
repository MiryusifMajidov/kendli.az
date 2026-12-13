import { Module } from '@nestjs/common';
import { ImageProcessor } from './image-processor.js';
import { ListingPhotosService } from './listing-photos.service.js';
import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';
import { UploadErrorsInterceptor } from './upload-errors.interceptor.js';
import { UploadQuotaService } from './upload-quota.service.js';
import { UserMediaService } from './user-media.service.js';

@Module({
  controllers: [MediaController],
  providers: [
    MediaService,
    ImageProcessor,
    ListingPhotosService,
    UserMediaService,
    UploadQuotaService,
    UploadErrorsInterceptor,
  ],
  exports: [MediaService, ListingPhotosService],
})
export class MediaModule {}
