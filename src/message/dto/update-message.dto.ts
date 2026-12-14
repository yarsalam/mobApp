import {IsBoolean, IsOptional, IsString, MinLength, MaxLength} from 'class-validator';

export class UpdateMessageDto {
  @IsString()
  @MinLength(1)
  content: string;

  @IsOptional()
  @IsBoolean()
  acceptModerationWarning?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  operationId?: string;
}
