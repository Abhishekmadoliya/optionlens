import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { ChainSnapshot, yearsToExpiry } from '../engine';
import { ChainDoc, ChainHydrated } from './chain.schema';
import { UploadChainDto } from './chains.dto';
import { parseChainCsv } from './csv';

@Injectable()
export class ChainsService {
  constructor(@InjectModel(ChainDoc.name) private readonly model: Model<ChainDoc>) {}

  async upload(userId: string, dto: UploadChainDto) {
    const parsed = parseChainCsv(dto.csv);
    if (parsed.errors.length) {
      throw new BadRequestException({ message: 'CSV validation failed', errors: parsed.errors });
    }
    // Fail at upload time, not at analysis time, if the snapshot is already past expiry.
    yearsToExpiry(dto.snapshotTime, parsed.expiry as string);

    const doc = await this.model.create({
      userId,
      symbol: parsed.symbol,
      expiry: parsed.expiry,
      spot: dto.spot,
      lotSize: dto.lotSize,
      snapshotTime: dto.snapshotTime,
      rows: parsed.rows,
    });
    return this.summary(doc);
  }

  async list(userId: string) {
    const docs = await this.model.find({ userId }).sort({ createdAt: -1 }).limit(50);
    return docs.map((d) => this.summary(d));
  }

  async get(userId: string, id: string) {
    const doc = await this.find(userId, id);
    return { ...this.summary(doc), rows: doc.rows };
  }

  /** Engine-ready snapshot; also used by the analysis module. */
  async snapshot(userId: string, id: string): Promise<ChainSnapshot> {
    const d = await this.find(userId, id);
    return {
      symbol: d.symbol,
      expiry: d.expiry,
      spot: d.spot,
      lotSize: d.lotSize,
      snapshotTime: d.snapshotTime,
      rows: d.rows.map((r) => ({
        strike: r.strike,
        type: r.type,
        ltp: r.ltp,
        bid: r.bid,
        ask: r.ask,
        oi: r.oi,
      })),
    };
  }

  private async find(userId: string, id: string): Promise<ChainHydrated> {
    if (!isValidObjectId(id)) throw new NotFoundException('Chain not found');
    const d = await this.model.findOne({ _id: id, userId });
    if (!d) throw new NotFoundException('Chain not found');
    return d;
  }

  private summary(d: ChainHydrated) {
    return {
      id: d.id as string,
      symbol: d.symbol,
      expiry: d.expiry,
      spot: d.spot,
      lotSize: d.lotSize,
      snapshotTime: d.snapshotTime,
      rowCount: d.rows.length,
    };
  }
}
