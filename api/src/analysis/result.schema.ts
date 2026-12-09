import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { AnalysisResult, Leg } from '../engine';

@Schema({ timestamps: true, collection: 'result_snapshots' })
export class ResultDoc {
  @Prop({ required: true, index: true }) userId!: string;
  @Prop({ required: true }) chainId!: string;
  @Prop({ type: Object, required: true }) legs!: Leg[];
  @Prop({ type: Object, required: true }) result!: AnalysisResult;
}
export type ResultHydrated = HydratedDocument<ResultDoc>;
export const ResultSchema = SchemaFactory.createForClass(ResultDoc);
