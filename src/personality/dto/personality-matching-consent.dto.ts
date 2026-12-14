import { IsBoolean } from 'class-validator';

export class PersonalityMatchingConsentDto {
  @IsBoolean()
  enabled: boolean;
}
