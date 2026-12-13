import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { MyListingsService } from './my-listings.service.js';
import { ProfileService } from './profile.service.js';
import {
  EditListing, MyListingsQuery, PageQuery, SubmitVerification, UpdateProfile,
  type EditListingInput, type MyListingsQueryInput, type PageQueryInput, type SubmitVerificationInput, type UpdateProfileInput,
} from './users.dto.js';
import { VerificationService } from './verification.service.js';

@ApiTags('me')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('me')
export class MeController {
  constructor(
    private readonly profile: ProfileService,
    private readonly myListings: MyListingsService,
    private readonly verification: VerificationService,
  ) {}

  @Get()
  me(@CurrentUserId() userId: string) {
    return this.profile.me(userId);
  }

  @Patch()
  update(@CurrentUserId() userId: string, @Body(new ZodValidationPipe(UpdateProfile)) body: UpdateProfileInput) {
    return this.profile.update(userId, body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUserId() userId: string) {
    await this.profile.remove(userId);
  }

  @Get('listings')
  listings(@CurrentUserId() userId: string, @Query(new ZodValidationPipe(MyListingsQuery)) q: MyListingsQueryInput) {
    return this.myListings.listMine(userId, q);
  }

  @Get('verification')
  verificationStatus(@CurrentUserId() userId: string) {
    return this.verification.status(userId);
  }

  @Post('verification')
  submitVerification(
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(SubmitVerification)) body: SubmitVerificationInput,
  ) {
    return this.verification.submit(userId, body);
  }
}

/** Owner actions on a single listing. Ownership is checked in the service against the token's user id. */
@ApiTags('listings')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('listings')
export class OwnerListingsController {
  constructor(private readonly myListings: MyListingsService) {}

  @Patch(':id')
  edit(
    @CurrentUserId() userId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(EditListing)) body: EditListingInput,
  ) {
    return this.myListings.edit(userId, id, body);
  }

  @Post(':id/sold')
  @HttpCode(HttpStatus.OK)
  markSold(@CurrentUserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.myListings.markSold(userId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async archive(@CurrentUserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    await this.myListings.archive(userId, id);
  }
}

@ApiTags('users')
@Controller('users')
export class PublicUsersController {
  constructor(
    private readonly profile: ProfileService,
    private readonly myListings: MyListingsService,
  ) {}

  @Get(':id')
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.profile.publicProfile(id);
  }

  @Get(':id/listings')
  listings(@Param('id', new ParseUUIDPipe()) id: string, @Query(new ZodValidationPipe(PageQuery)) q: PageQueryInput) {
    return this.myListings.listPublic(id, q);
  }
}
