import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class LegDto {
  @IsIn(['BUY', 'SELL']) side!: 'BUY' | 'SELL';
  @IsIn(['CE', 'PE']) type!: 'CE' | 'PE';
  @IsNumber() @IsPositive() strike!: number;
  @IsInt() @Min(1) @Max(1000) lots!: number;
}

export class AnalyseDto {
  @IsString() chainId!: string;
  @ValidateNested({ each: true })
  @Type(() => LegDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  legs!: LegDto[];
  @IsOptional() @IsNumber() @Min(-50) @Max(50) ivShift?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(365) daysForward?: number;
  /** false for slider previews so they are not stored. */
  @IsOptional() @IsBoolean() persist?: boolean;
}
