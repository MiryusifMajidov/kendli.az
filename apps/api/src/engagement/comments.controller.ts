import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { PUBLIC_READ_THROTTLE } from '../common/throttle.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CommentsService } from './comments.service.js';
import { CreateComment, PageQuery, type CreateCommentInput, type PageQueryInput } from './engagement.dto.js';

@ApiTags('engagement')
@Controller()
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get('listings/:id/comments')
  @Throttle(PUBLIC_READ_THROTTLE)
  list(@Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(PageQuery)) page: PageQueryInput) {
    return this.comments.list(id, page);
  }

  @Post('listings/:id/comments')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  create(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(CreateComment)) body: CreateCommentInput,
  ) {
    return this.comments.create(userId, id, body);
  }

  @Delete('comments/:id')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  async remove(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    await this.comments.remove(userId, id);
  }
}
