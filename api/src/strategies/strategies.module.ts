import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StrategiesController } from './strategies.controller';
import { StrategiesService } from './strategies.service';
import { Leg, Strategy } from './strategy.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Strategy, Leg])],
  controllers: [StrategiesController],
  providers: [StrategiesService],
})
export class StrategiesModule {}
