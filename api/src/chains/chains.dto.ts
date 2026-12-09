import { IsInt, IsNumber, IsPositive, IsString, MaxLength, Min } from 'class-validator';

export class UploadChainDto {
  @IsString() @MaxLength(2_000_000) csv!: string;
  @IsNumber() @IsPositive() spot!: number;
  @IsInt() @Min(1) lotSize!: number;
  @IsString() snapshotTime!: string; // ISO; no offset means IST
}
