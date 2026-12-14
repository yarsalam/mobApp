import { IsBoolean, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateMessageDto {
  @IsNumber()
  to_id: number;

  @IsString()
  content: string;

  @IsOptional()
  @IsBoolean()
  acceptModerationWarning?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  operationId?: string;
}
