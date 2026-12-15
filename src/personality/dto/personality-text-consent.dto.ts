import { ArrayUnique, IsArray, IsBoolean, IsIn, IsOptional } from 'class-validator';

const TEXT_SOURCE_SCOPES = ['profile', 'messages', 'support_tickets', 'assistant_prompts'] as const;

export class PersonalityTextConsentDto {
  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(TEXT_SOURCE_SCOPES, { each: true })
  sources?: (typeof TEXT_SOURCE_SCOPES)[number][];
}
