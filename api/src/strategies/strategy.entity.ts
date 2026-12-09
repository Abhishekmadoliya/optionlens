import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { OptionType, Side } from '../engine';

const numeric = { to: (v: number) => v, from: (v: string | null) => (v === null ? v : Number(v)) };

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true }) email!: string;
  @Column({ name: 'password_hash' }) passwordHash!: string;
  @CreateDateColumn({ name: 'created_at' }) createdAt!: Date;
}

@Entity('strategies')
export class Strategy {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'user_id', type: 'uuid' }) userId!: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;
  @Column() name!: string;
  @Column({ name: 'chain_id' }) chainId!: string; // Mongo ObjectId of the chain snapshot
  @CreateDateColumn({ name: 'created_at' }) createdAt!: Date;
  @OneToMany(() => Leg, (l) => l.strategy, { cascade: true, eager: true }) legs!: Leg[];
}

@Entity('legs')
export class Leg {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'strategy_id', type: 'uuid' }) strategyId!: string;
  @ManyToOne(() => Strategy, (s) => s.legs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'strategy_id' })
  strategy?: Strategy;
  @Column({ type: 'int' }) position!: number;
  @Column({ type: 'varchar', length: 4 }) side!: Side;
  @Column({ type: 'varchar', length: 2 }) type!: OptionType;
  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: numeric }) strike!: number;
  @Column({ type: 'int' }) lots!: number;
}
