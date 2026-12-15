import { describe, expect, it } from '@jest/globals';
import { DiversityOptimizerService } from './diversity-optimizer.service';

describe('DiversityOptimizerService personality isolation', () => {
  it('does not let personality values affect MMR representations', () => {
    const service = Object.create(
      DiversityOptimizerService.prototype,
    ) as DiversityOptimizerService;
    const base = {
      profileVector: new Array(10).fill(0.2),
      preferenceVector: new Array(10).fill(0.3),
      behaviorVector: new Array(5).fill(0.4),
      geoVector: [0.1, 0.2],
    };

    const withoutPersonality = (service as any).buildRepresentation({
      ...base,
      personalityVector: [0, 0, 0, 0, 0],
    });
    const withPersonality = (service as any).buildRepresentation({
      ...base,
      personalityVector: [1, 0.8, 0.6, 0.4, 0.2],
    });

    expect(withPersonality).toEqual(withoutPersonality);
    expect(withPersonality).toHaveLength(27);
  });
});
