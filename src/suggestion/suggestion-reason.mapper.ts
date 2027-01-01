import type { RevenueScore } from './scoring/revenue-scorer.service';
import type { PublicSuggestionReasonComponents } from './suggestion.service';

/** Public explanation contract; internal, trust and commercial scores stay private. */
export function mapPublicSuggestionReasons(
  components: RevenueScore['components'],
): PublicSuggestionReasonComponents {
  return {
    mutualPreferenceIncluded: components.mutualPreferenceFit !== null,
    profileIncluded: components.profileFit !== null,
    personalityIncluded: components.personalityFit !== null,
    personalitySignalType: components.personalityFit === null
      ? null
      : components.personalitySignalType,
    behaviorIncluded: components.behaviorFit !== null,
    geoIncluded: components.geoFit !== null,
  };
}
