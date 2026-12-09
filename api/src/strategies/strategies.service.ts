import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SaveStrategyDto } from './strategies.dto';
import { Leg, Strategy } from './strategy.entity';

@Injectable()
export class StrategiesService {
  constructor(@InjectRepository(Strategy) private readonly repo: Repository<Strategy>) {}

  async save(userId: string, dto: SaveStrategyDto) {
    const legs = dto.legs.map((l, i) => Object.assign(new Leg(), { ...l, position: i }));
    const s = await this.repo.save(
      this.repo.create({ userId, name: dto.name, chainId: dto.chainId, legs }),
    );
    return this.out(s);
  }

  async list(userId: string) {
    const rows = await this.repo.find({ where: { userId }, order: { createdAt: 'DESC' } });
    return rows.map((s) => this.out(s));
  }

  async get(userId: string, id: string) {
    const s = await this.repo.findOne({ where: { id, userId } });
    if (!s) throw new NotFoundException('Strategy not found');
    return this.out(s);
  }

  async remove(userId: string, id: string) {
    const res = await this.repo.delete({ id, userId });
    if (!res.affected) throw new NotFoundException('Strategy not found');
    return { deleted: true };
  }

  private out(s: Strategy) {
    return {
      id: s.id,
      name: s.name,
      chainId: s.chainId,
      createdAt: s.createdAt,
      legs: [...s.legs]
        .sort((a, b) => a.position - b.position)
        .map((l) => ({ side: l.side, type: l.type, strike: l.strike, lots: l.lots })),
    };
  }
}
