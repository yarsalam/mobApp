import { IsInt, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class RewriteMessageDto {
  @IsInt()
  @Min(1)
  targetUserId!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message!: string;
}
