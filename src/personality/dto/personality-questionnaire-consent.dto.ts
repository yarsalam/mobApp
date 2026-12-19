import { IsBoolean } from 'class-validator';

export class PersonalityQuestionnaireConsentDto {
  @IsBoolean()
  enabled: boolean;
}
