import { IsBoolean, IsIn } from 'class-validator';

const MATCHING_CONSENT_SOURCES = [
  'validated_questionnaire',
  'self_authored_profile_and_messages',
] as const;

export class PersonalityMatchingConsentDto {
  @IsBoolean()
  enabled: boolean;

  @IsIn(MATCHING_CONSENT_SOURCES)
  source: (typeof MATCHING_CONSENT_SOURCES)[number];
}
