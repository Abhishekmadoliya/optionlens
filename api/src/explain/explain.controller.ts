import { Body, Controller, HttpCode, Inject, Logger, Post, UseGuards } from '@nestjs/common';
import { IsString } from 'class-validator';
import { AnalysisService } from '../analysis/analysis.service';
import { AuthGuard, AuthUser, CurrentUser } from '../common/auth.guard';
import { MockExplainService } from './mock.provider';
import { EXPLAIN_SERVICE, ExplainService, findInventedNumbers, toFacts } from './explain.service';

class ExplainDto {
  @IsString() resultId!: string;
}

@Controller('explain')
@UseGuards(AuthGuard)
export class ExplainController {
  private readonly log = new Logger(ExplainController.name);
  constructor(
    @Inject(EXPLAIN_SERVICE) private readonly explainer: ExplainService,
    private readonly analysis: AnalysisService,
  ) {}

  @Post() @HttpCode(200) async explain(@CurrentUser() u: AuthUser, @Body() dto: ExplainDto) {
    const { legs, result } = await this.analysis.get(u.id, dto.resultId);
    try {
      const text = await this.explainer.explain({ legs, result });
      if (this.explainer.name === 'llm') {
        const invented = findInventedNumbers(text, toFacts({ legs, result }));
        if (invented.length > 0) {
          throw new Error(`LLM output contained numbers not in FACTS: ${invented.join(', ')}`);
        }
      }
      return { provider: this.explainer.name, text };
    } catch (e) {
      this.log.warn(`Provider ${this.explainer.name} failed, using mock: ${(e as Error).message}`);
      const text = await new MockExplainService().explain({ legs, result });
      return { provider: 'mock', fallback: true, text };
    }
  }
}
