import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SuggestionDto {
  @ApiProperty() id: number;
  @ApiProperty() nickname: string;
  @ApiProperty() age: number;
  @ApiPropertyOptional() gender?: string;

  @ApiPropertyOptional() city?: string;
  @ApiPropertyOptional() province?: string;
  @ApiPropertyOptional() avatar?: string;
  @ApiPropertyOptional() aboutme?: string;
  @ApiPropertyOptional() partner_about?: string;
  @ApiPropertyOptional({ type: [String] }) hobbies?: string[];
  @ApiPropertyOptional({ type: [String] }) values?: string[];
  @ApiPropertyOptional() compatibilityScore?: number;
  @ApiPropertyOptional() isOnline?: boolean;
  @ApiPropertyOptional({
    type: 'object',
    properties: {
      mutualPreferenceIncluded: { type: 'boolean' },
      profileIncluded: { type: 'boolean' },
      personalityIncluded: { type: 'boolean' },
      personalitySignalType: { type: 'string', nullable: true },
      behaviorIncluded: { type: 'boolean' },
      geoIncluded: { type: 'boolean' },
    },
  })
  scoreComponents?: {
    mutualPreferenceIncluded: boolean;
    profileIncluded: boolean;
    personalityIncluded: boolean;
    personalitySignalType: 'tier_c' | 'text_estimate_uncalibrated' | 'combined' | null;
    behaviorIncluded: boolean;
    geoIncluded: boolean;
  };
}
