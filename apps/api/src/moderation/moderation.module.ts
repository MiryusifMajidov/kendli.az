import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { RolesGuard } from '../common/roles.guard.js';
import { AdminController } from './admin.controller.js';
import { AdminListingsService } from './admin-listings.service.js';
import { AdminReportsService } from './admin-reports.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AutoChecksListener } from './auto-checks.listener.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
import { VerificationsService } from './verifications.service.js';
import { VerificationImagesService } from './verification-images.service.js';

@Module({
  imports: [MediaModule],
  controllers: [ReportsController, AdminController],
  providers: [
    RolesGuard,
    ReportsService,
    AdminListingsService,
    AdminReportsService,
    AdminUsersService,
    VerificationsService,
    VerificationImagesService,
    AutoChecksListener,
  ],
  exports: [ReportsService],
})
export class ModerationModule {}
