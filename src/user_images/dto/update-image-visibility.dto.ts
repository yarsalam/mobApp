import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  Min,
} from 'class-validator';
import { ImageVisibility } from '../enums/image-visibility.enum';

export class UpdateImageVisibilityDto {
  @IsEnum(ImageVisibility)
  visibility!: ImageVisibility;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  selectedUserIds?: number[];
}
