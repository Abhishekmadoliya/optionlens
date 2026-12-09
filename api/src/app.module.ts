import { Controller, Get, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalysisModule } from './analysis/analysis.module';
import { AuthModule } from './auth/auth.module';
import { ChainsModule } from './chains/chains.module';
import { config } from './config';
import { ExplainModule } from './explain/explain.module';
import { Init1733650000000 } from './migrations/1733650000000-Init';
import { StrategiesModule } from './strategies/strategies.module';
import { Leg, Strategy, User } from './strategies/strategy.entity';

@Controller('health')
class HealthController {
  @Get() ok() {
    return { status: 'ok' };
  }
}

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: config.databaseUrl,
      ssl: config.databaseSsl ? { rejectUnauthorized: false } : false,
      entities: [User, Strategy, Leg],
      migrations: [Init1733650000000],
      migrationsRun: true, // migrations run automatically on start: docker compose up needs no manual step
      synchronize: false,
      retryAttempts: 15,
      retryDelay: 2000,
    }),
    MongooseModule.forRoot(config.mongoUrl),
    AuthModule,
    ChainsModule,
    AnalysisModule,
    StrategiesModule,
    ExplainModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
