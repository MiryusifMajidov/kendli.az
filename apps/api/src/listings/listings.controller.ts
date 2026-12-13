import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { CreateListing, ListQuery, type CreateListingInput, type ListQueryInput } from './listings.dto.js';
import { ListingsService } from './listings.service.js';

const TypesQuery = z.object({ category: z.enum(['land', 'machinery', 'market', 'service']).optional() });

@ApiTags('listings')
@Controller()
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get('listings')
  list(@Query(new ZodValidationPipe(ListQuery)) q: ListQueryInput) {
    return this.listings.list(q);
  }

  @Get('listings/:id')
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.listings.get(id);
  }

  @Post('listings')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  create(@CurrentUserId() userId: string, @Body(new ZodValidationPipe(CreateListing)) body: CreateListingInput) {
    return this.listings.create(userId, body);
  }

  @Get('listing-types')
  types(@Query(new ZodValidationPipe(TypesQuery)) q: z.infer<typeof TypesQuery>) {
    return this.listings.listTypes(q.category);
  }
}
