import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, AuthUser, CurrentUser } from '../common/auth.guard';
import { AnalyseDto } from './analysis.dto';
import { AnalysisService } from './analysis.service';

@Controller('analysis')
@UseGuards(AuthGuard)
export class AnalysisController {
  constructor(private readonly analysis: AnalysisService) {}

  @Post() @HttpCode(200) run(@CurrentUser() u: AuthUser, @Body() dto: AnalyseDto) {
    return this.analysis.run(u.id, dto);
  }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.analysis.get(u.id, id);
  }
}
