import { Body, Controller, Get, HttpCode, Ip, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ContactService } from './contact.service.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { CreateListing, ListQuery, type CreateListingInput, type ListQueryInput } from './listings.dto.js';
import { ListingsService } from './listings.service.js';

const ContactBody = z.object({ channel: z.enum(['phone', 'whatsapp']).default('phone') });
const TypesQuery = z.object({ category: z.enum(['land', 'machinery', 'market', 'service']).optional() });

@ApiTags('listings')
@Controller()
export class ListingsController {
  constructor(private readonly listings: ListingsService, private readonly contact: ContactService, private readonly jwt: JwtService) {}

  /** Seller phone for the Zəng / WhatsApp buttons. Guests allowed (rate-limited per IP). */
  @Post('listings/:id/contact')
  @HttpCode(200)
  async reveal(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(ContactBody)) body: z.infer<typeof ContactBody>,
    @Ip() ip: string,
    @Req() req: Request,
  ) {
    let userId: string | undefined;
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme === 'Bearer' && token) userId = await this.jwt.verifyAsync<{ sub: string }>(token).then((c) => c.sub, () => undefined);
    return this.contact.reveal(id, { userId, ip, channel: body.channel });
  }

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
