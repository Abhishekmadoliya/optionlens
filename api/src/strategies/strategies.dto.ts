import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { LegDto } from '../analysis/analysis.dto';

export class SaveStrategyDto {
  @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @IsString() chainId!: string;
  @ValidateNested({ each: true })
  @Type(() => LegDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  legs!: LegDto[];
}
