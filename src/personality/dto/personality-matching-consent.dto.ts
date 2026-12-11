import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class PersonalityMatchingConsentDto {
  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  @IsString()
  source?: string;
}
