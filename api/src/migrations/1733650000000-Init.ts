import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1733650000000 implements MigrationInterface {
  name = 'Init1733650000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    await q.query(`CREATE TABLE users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email varchar NOT NULL UNIQUE,
      password_hash varchar NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE TABLE strategies (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name varchar NOT NULL,
      chain_id varchar NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE INDEX idx_strategies_user ON strategies(user_id)`);
    await q.query(`CREATE TABLE legs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      strategy_id uuid NOT NULL REFERENCES strategies(id) ON DELETE CASCADE,
      position int NOT NULL,
      side varchar(4) NOT NULL CHECK (side IN ('BUY','SELL')),
      type varchar(2) NOT NULL CHECK (type IN ('CE','PE')),
      strike numeric(12,2) NOT NULL CHECK (strike > 0),
      lots int NOT NULL CHECK (lots >= 1))`);
    await q.query(`CREATE INDEX idx_legs_strategy ON legs(strategy_id)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE legs`);
    await q.query(`DROP TABLE strategies`);
    await q.query(`DROP TABLE users`);
  }
}
