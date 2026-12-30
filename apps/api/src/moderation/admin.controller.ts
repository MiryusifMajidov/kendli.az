import {
  Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Query, StreamableFile, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { Roles, RolesGuard } from '../common/roles.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  AdminUsersQuery, CreateListingType, CursorQuery, DecideReport, DecideVerification, MoveOtherGroup, OtherGroupsQuery,
  RejectListing, ReportsQuery, SetUserRole, VerificationImageSide, VerificationsQuery,
  type AdminUsersQueryInput, type CreateListingTypeInput, type CursorQueryInput, type DecideReportInput, type DecideVerificationInput,
  type MoveOtherGroupInput, type OtherGroupsQueryInput, type RejectListingInput, type ReportsQueryInput,
  type SetUserRoleInput, type VerificationImageSideInput, type VerificationsQueryInput,
} from './moderation.dto.js';
import { AdminListingsService } from './admin-listings.service.js';
import { AdminReportsService } from './admin-reports.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { VerificationsService } from './verifications.service.js';
import { VerificationImagesService } from './verification-images.service.js';

const uuid = new ParseUUIDPipe();

/** Moderator back office. Class-level roles apply to every route; admin-only routes narrow them. */
@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('moderator', 'admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly listings: AdminListingsService,
    private readonly reports: AdminReportsService,
    private readonly users: AdminUsersService,
    private readonly verifications: VerificationsService,
    private readonly verificationImages: VerificationImagesService,
  ) {}

  @Get('stats')
  stats() {
    return this.users.stats();
  }

  /** Listings that need a look: report-hidden ('pending') and, in post-moderation, flagged live ones. */
  @Get('listings/pending')
  pendingListings(@Query(new ZodValidationPipe(CursorQuery)) q: CursorQueryInput) {
    return this.listings.pending(q.cursor);
  }

  /** Every published listing, newest first, for after-the-fact review. */
  @Get('listings/recent')
  recentListings(@Query(new ZodValidationPipe(CursorQuery)) q: CursorQueryInput) {
    return this.listings.recent(q.cursor);
  }

  @Post('listings/:id/approve')
  @HttpCode(200)
  approve(@CurrentUserId() moderatorId: string, @Param('id', uuid) id: string) {
    return this.listings.approve(id, moderatorId);
  }

  @Post('listings/:id/reject')
  @HttpCode(200)
  reject(@Param('id', uuid) id: string, @Body(new ZodValidationPipe(RejectListing)) body: RejectListingInput) {
    return this.listings.reject(id, body);
  }

  @Get('reports')
  listReports(@Query(new ZodValidationPipe(ReportsQuery)) q: ReportsQueryInput) {
    return this.reports.list(q);
  }

  @Post('reports/:id/decide')
  @HttpCode(200)
  decideReport(
    @CurrentUserId() moderatorId: string,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(DecideReport)) body: DecideReportInput,
  ) {
    return this.reports.decide(id, moderatorId, body.upheld);
  }

  @Get('users')
  @Roles('admin')
  listUsers(@Query(new ZodValidationPipe(AdminUsersQuery)) q: AdminUsersQueryInput) {
    return this.users.list(q);
  }

  @Post('users/:id/role')
  @HttpCode(200)
  @Roles('admin')
  setUserRole(
    @CurrentUserId() adminId: string,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(SetUserRole)) body: SetUserRoleInput,
  ) {
    return this.users.setRole(id, adminId, body.role);
  }

  @Post('users/:id/block')
  @HttpCode(200)
  @Roles('admin')
  block(@CurrentUserId() adminId: string, @Param('id', uuid) id: string) {
    return this.reports.setBlocked(id, adminId, true);
  }

  @Post('users/:id/unblock')
  @HttpCode(200)
  @Roles('admin')
  unblock(@CurrentUserId() adminId: string, @Param('id', uuid) id: string) {
    return this.reports.setBlocked(id, adminId, false);
  }

  @Get('other-groups')
  otherGroups(@Query(new ZodValidationPipe(OtherGroupsQuery)) q: OtherGroupsQueryInput) {
    return this.listings.otherGroups(q);
  }

  @Post('other-groups/move')
  @HttpCode(200)
  moveOtherGroup(@Body(new ZodValidationPipe(MoveOtherGroup)) body: MoveOtherGroupInput) {
    return this.listings.moveOtherGroup(body);
  }

  @Post('listing-types')
  @Roles('admin')
  createListingType(@Body(new ZodValidationPipe(CreateListingType)) body: CreateListingTypeInput) {
    return this.listings.createType(body);
  }

  @Get('verifications')
  listVerifications(@Query(new ZodValidationPipe(VerificationsQuery)) q: VerificationsQueryInput) {
    return this.verifications.list(q);
  }

  @Post('verifications/:id/decide')
  @HttpCode(200)
  decideVerification(
    @CurrentUserId() moderatorId: string,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(DecideVerification)) body: DecideVerificationInput,
  ) {
    return this.verifications.decide(id, moderatorId, body);
  }

  /** Streams one private ID photo; the signed S3 URL in the list points at a host browsers cannot reach. */
  @Get('verifications/:id/images/:which')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async verificationImage(
    @Param('id', uuid) id: string,
    @Param('which', new ZodValidationPipe(VerificationImageSide)) which: VerificationImageSideInput,
  ) {
    const { stream, length } = await this.verificationImages.open(id, which);
    return new StreamableFile(stream, { type: 'image/webp', disposition: 'inline', length });
  }
}
