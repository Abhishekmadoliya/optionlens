import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { ChainsService } from '../chains/chains.service';
import { config } from '../config';
import { analyse } from '../engine';
import { AnalyseDto } from './analysis.dto';
import { ResultDoc } from './result.schema';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly chains: ChainsService,
    @InjectModel(ResultDoc.name) private readonly results: Model<ResultDoc>,
  ) {}

  async run(userId: string, dto: AnalyseDto) {
    const chain = await this.chains.snapshot(userId, dto.chainId);
    const result = analyse({
      chain,
      legs: dto.legs,
      rate: config.riskFreeRate,
      ivShift: dto.ivShift,
      daysForward: dto.daysForward,
    });
    if (dto.persist === false) return { id: null, chainId: dto.chainId, legs: dto.legs, result };
    const doc = await this.results.create({ userId, chainId: dto.chainId, legs: dto.legs, result });
    return { id: doc.id as string, chainId: dto.chainId, legs: dto.legs, result };
  }

  async get(userId: string, id: string) {
    if (!isValidObjectId(id)) throw new NotFoundException('Result not found');
    const d = await this.results.findOne({ _id: id, userId });
    if (!d) throw new NotFoundException('Result not found');
    return { id: d.id as string, chainId: d.chainId, legs: d.legs, result: d.result };
  }
}
