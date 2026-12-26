import { describe, expect, it } from '@jest/globals';
import {
  BFI29_FA_ITEMS,
  BFI29_FA_INSTRUMENT,
  scoreBfi29Fa,
} from './bfi29-fa.config';

const neutralAnswers = () =>
  Object.fromEntries(BFI29_FA_ITEMS.map((item) => [item.id, 3])) as Record<number, number>;

describe('BFI-29 Persian product-accepted compatibility instrument', () => {
  it('contains exactly 29 unique items and exposes the owner-accepted Matching eligibility', () => {
    const ids = BFI29_FA_ITEMS.map((item) => item.id);
    expect(BFI29_FA_ITEMS).toHaveLength(29);
    expect(new Set(ids).size).toBe(29);
    expect(BFI29_FA_INSTRUMENT.itemSetStatus).toBe('source_matched_item_set');
    expect(BFI29_FA_INSTRUMENT.scoring.matchingEligible).toBe(true);
  });

  it('calculates a neutral factor mean of 3 for all five dimensions', () => {
    expect(scoreBfi29Fa(neutralAnswers())).toEqual({
      openness: 3,
      conscientiousness: 3,
      extraversion: 3,
      agreeableness: 3,
      neuroticism: 3,
    });
  });

  it('reverse-scores only the declared reverse-keyed items', () => {
    const answers = neutralAnswers();
    for (const id of [2, 9, 21, 24, 34, 37, 41]) answers[id] = 1;

    expect(scoreBfi29Fa(answers)).toEqual({
      openness: 3.25,
      conscientiousness: 3,
      extraversion: 3.4,
      agreeableness: 3.67,
      neuroticism: 4,
    });
  });

  it('rejects missing, extra, and out-of-range responses', () => {
    const missing = neutralAnswers();
    delete missing[44];
    expect(() => scoreBfi29Fa(missing)).toThrow();

    const extra = { ...neutralAnswers(), 999: 3 };
    expect(() => scoreBfi29Fa(extra)).toThrow();

    const invalid = neutralAnswers();
    invalid[21] = 6;
    expect(() => scoreBfi29Fa(invalid)).toThrow();
  });
});
