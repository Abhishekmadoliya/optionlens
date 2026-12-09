import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, AuthUser, CurrentUser } from '../common/auth.guard';
import { UploadChainDto } from './chains.dto';
import { ChainsService } from './chains.service';

@Controller('chains')
@UseGuards(AuthGuard)
export class ChainsController {
  constructor(private readonly chains: ChainsService) {}

  @Post() upload(@CurrentUser() u: AuthUser, @Body() dto: UploadChainDto) {
    return this.chains.upload(u.id, dto);
  }
  @Get() list(@CurrentUser() u: AuthUser) {
    return this.chains.list(u.id);
  }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.chains.get(u.id, id);
  }
}
