import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { MyListingsService } from './my-listings.service.js';
import { ProfileService } from './profile.service.js';
import { MeController, OwnerListingsController, PublicUsersController } from './users.controller.js';
import { VerificationService } from './verification.service.js';

@Module({
  imports: [MediaModule],
  controllers: [MeController, OwnerListingsController, PublicUsersController],
  providers: [ProfileService, MyListingsService, VerificationService],
  exports: [ProfileService, VerificationService],
})
export class UsersModule {}
