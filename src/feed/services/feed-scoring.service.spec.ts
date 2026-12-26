import { describe, expect, it } from '@jest/globals';
import { FeedScoringService } from './feed-scoring.service';

describe('FeedScoringService moderation penalty', () => {
  const scoring = new FeedScoringService();

  it('does not reduce priority when there is no active penalty', () => {
    expect(
      scoring.assignPriority('boost', {
        trustScore: 100,
        phase: 'warm',
        activePenalty: 0,
      }),
    ).toBe(43);
  });

  it('reduces priority by one percent per penalty point', () => {
    expect(
      scoring.assignPriority('boost', {
        trustScore: 100,
        phase: 'warm',
        activePenalty: 5,
      }),
    ).toBe(41);
  });

  it('caps the feed-priority reduction at thirty percent', () => {
    const atCap = scoring.assignPriority('boost', {
      trustScore: 100,
      phase: 'warm',
      activePenalty: 30,
    });
    const aboveCap = scoring.assignPriority('boost', {
      trustScore: 100,
      phase: 'warm',
      activePenalty: 90,
    });

    expect(atCap).toBe(30);
    expect(aboveCap).toBe(atCap);
  });

  it('applies the same penalty to AI suggestions', () => {
    const withoutPenalty = scoring.assignPriority(
      'suggestion',
      { trustScore: 100, phase: 'warm', activePenalty: 0 },
      1,
    );
    const withPenalty = scoring.assignPriority(
      'suggestion',
      { trustScore: 100, phase: 'warm', activePenalty: 10 },
      1,
    );

    expect(withPenalty).toBe(Math.round(withoutPenalty * 0.9));
  });
});
