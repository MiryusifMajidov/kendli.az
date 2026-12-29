import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard.js';
import { Roles, RolesGuard } from '../common/roles.guard.js';
import { PUBLIC_READ_THROTTLE } from '../common/throttle.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  CreateVillageBody,
  DistrictIdParam,
  DistrictsQuery,
  ReverseQuery,
  VillagesQuery,
} from './geo.logic.js';
import { GeoService } from './geo.service.js';

@ApiTags('geo')
@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('districts')
  @Throttle(PUBLIC_READ_THROTTLE)
  districts(@Query(new ZodValidationPipe(DistrictsQuery)) query: DistrictsQuery) {
    return this.geo.listDistricts(query.lang);
  }

  @Get('districts/:id/villages')
  villages(
    @Param('id', new ZodValidationPipe(DistrictIdParam)) districtId: number,
    @Query(new ZodValidationPipe(VillagesQuery)) query: VillagesQuery,
  ) {
    return this.geo.searchVillages(districtId, query.q, query.lang);
  }

  @Get('reverse')
  reverse(@Query(new ZodValidationPipe(ReverseQuery)) query: ReverseQuery) {
    return this.geo.reverse(query.lat, query.lng, query.lang);
  }
}

@ApiTags('admin-geo')
@ApiBearerAuth()
@Controller('admin/geo')
@UseGuards(AuthGuard, RolesGuard)
@Roles('moderator', 'admin')
export class AdminGeoController {
  constructor(private readonly geo: GeoService) {}

  @Post('villages')
  createVillage(@Body(new ZodValidationPipe(CreateVillageBody)) body: CreateVillageBody) {
    return this.geo.createVillage(body);
  }
}
