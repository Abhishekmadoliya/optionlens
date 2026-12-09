import { Module } from '@nestjs/common';
import { AnalysisModule } from '../analysis/analysis.module';
import { config } from '../config';
import { ExplainController } from './explain.controller';
import { EXPLAIN_SERVICE } from './explain.service';
import { LlmExplainService } from './llm.provider';
import { MockExplainService } from './mock.provider';

@Module({
  imports: [AnalysisModule],
  controllers: [ExplainController],
  providers: [
    {
      provide: EXPLAIN_SERVICE,
      // Real provider only when explicitly selected AND a key exists; otherwise the mock.
      useFactory: () =>
        config.explainProvider === 'llm' && config.geminiApiKey
          ? new LlmExplainService()
          : new MockExplainService(),
    },
  ],
})
export class ExplainModule {}
