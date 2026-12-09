import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, AuthUser, CurrentUser } from '../common/auth.guard';
import { SaveStrategyDto } from './strategies.dto';
import { StrategiesService } from './strategies.service';

@Controller('strategies')
@UseGuards(AuthGuard)
export class StrategiesController {
  constructor(private readonly strategies: StrategiesService) {}

  @Post() save(@CurrentUser() u: AuthUser, @Body() dto: SaveStrategyDto) {
    return this.strategies.save(u.id, dto);
  }
  @Get() list(@CurrentUser() u: AuthUser) {
    return this.strategies.list(u.id);
  }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.strategies.get(u.id, id);
  }
  @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.strategies.remove(u.id, id);
  }
}
