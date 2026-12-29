import { mapPublicSuggestionReasons } from './suggestion-reason.mapper';

describe('mapPublicSuggestionReasons', () => {
  it('exposes only allowed evidence presence and personality source', () => {
    const result = mapPublicSuggestionReasons({
      mutualPreferenceFit: 0.8, profileFit: 0.7, personalityFit: 0.9,
      personalitySignalType: 'combined',
      personalitySignalSources: ['questionnaire', 'text'],
      behaviorFit: null, geoFit: 0.6, trustFit: 0.99,
      matchProbability: 0.8, responseProbability: 0.7,
      purchaseProbability: 0.6, phaseMultiplier: 1.2, businessSignal: 0.9,
    });
    expect(result).toEqual({
      mutualPreferenceIncluded: true, profileIncluded: true,
      personalityIncluded: true, personalitySignalType: 'combined',
      behaviorIncluded: false, geoIncluded: true,
    });
    expect(JSON.stringify(result)).not.toMatch(/purchaseProbability|trustFit|phaseMultiplier|businessSignal/);
  });

  it('marks unavailable personality evidence as not used', () => {
    const result = mapPublicSuggestionReasons({
      mutualPreferenceFit: null, profileFit: 0.4, personalityFit: null,
      personalitySignalType: null, personalitySignalSources: [],
      behaviorFit: null, geoFit: null, trustFit: null,
      matchProbability: null, responseProbability: null,
      purchaseProbability: null, phaseMultiplier: null, businessSignal: null,
    });
    expect(result.personalityIncluded).toBe(false);
    expect(result.personalitySignalType).toBeNull();
  });
});
