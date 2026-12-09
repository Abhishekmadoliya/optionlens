import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ChainsModule } from '../chains/chains.module';
import { AnalysisController } from './analysis.controller';
import { AnalysisService } from './analysis.service';
import { ResultDoc, ResultSchema } from './result.schema';

@Module({
  imports: [
    ChainsModule,
    MongooseModule.forFeature([{ name: ResultDoc.name, schema: ResultSchema }]),
  ],
  controllers: [AnalysisController],
  providers: [AnalysisService],
  exports: [AnalysisService],
})
export class AnalysisModule {}
