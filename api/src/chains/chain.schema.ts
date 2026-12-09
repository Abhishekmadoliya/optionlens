import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { ChainRow } from '../engine';

@Schema({ _id: false })
class RowSchemaClass implements ChainRow {
  @Prop() strike!: number;
  @Prop() type!: 'CE' | 'PE';
  @Prop() ltp!: number;
  @Prop() bid!: number;
  @Prop() ask!: number;
  @Prop() oi!: number;
}

@Schema({ timestamps: true, collection: 'chain_snapshots' })
export class ChainDoc {
  @Prop({ required: true, index: true }) userId!: string;
  @Prop({ required: true }) symbol!: string;
  @Prop({ required: true }) expiry!: string;
  @Prop({ required: true }) spot!: number;
  @Prop({ required: true }) lotSize!: number;
  @Prop({ required: true }) snapshotTime!: string;
  @Prop({ type: [SchemaFactory.createForClass(RowSchemaClass)], default: [] }) rows!: ChainRow[];
}
export type ChainHydrated = HydratedDocument<ChainDoc>;
export const ChainSchema = SchemaFactory.createForClass(ChainDoc);
