import { describe, expect, it, jest } from '@jest/globals';
import { FeatureStoreService } from './feature-store.service';

const USER_ID = 880101;
const makeSnapshot = () => ({
  userId: USER_ID,
  profileVector: Array(10).fill(0.2),
  preferenceVector: Array(10).fill(0.1),
  positivePreferenceVector: Array(10).fill(0.1),
  negativePreferenceVector: Array(10).fill(0),
  behaviorVector: Array(5).fill(0.1),
  personalityVector: [0.8, 0.7, 0.6, 0.5, 0.4],
  geoVector: [0.1, 0.2],
});

function createService() {
  const snapshot = makeSnapshot();
  const featureRepo = {
    find: jest.fn(async () => [snapshot]),
    findOne: jest.fn(async () => snapshot),
  };
  const redis = {
    get: jest.fn(async () => null),
    set: jest.fn(async () => 'OK'),
    del: jest.fn(async () => 1),
  };
  const personalityService = {
    getBatchMatchingEligibility: jest.fn(async () => {
      throw new Error('synthetic eligibility database outage');
    }),
  };
  const service = new FeatureStoreService(
    featureRepo as any,
    {} as any,
    redis as any,
    personalityService as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );
  return { service, snapshot, featureRepo, redis, personalityService };
}

describe('FeatureStoreService AI-004 personality eligibility failure', () => {
  it('keeps batch snapshots available and zeros personality when eligibility lookup fails', async () => {
    const h = createService();

    const result = await h.service.getBatchFeatures([USER_ID]);

    expect(result.get(USER_ID)?.profileVector).toEqual(h.snapshot.profileVector);
    expect(result.get(USER_ID)?.personalityVector).toEqual([0, 0, 0, 0, 0]);
    expect(h.personalityService.getBatchMatchingEligibility).toHaveBeenCalledWith([USER_ID]);
  });

  it('keeps cached single-user snapshots available and zeros personality on lookup failure', async () => {
    const h = createService();
    h.redis.get.mockResolvedValueOnce(JSON.stringify(h.snapshot) as any);

    const result = await h.service.getUserFeatures(USER_ID);

    expect(result.profileVector).toEqual(h.snapshot.profileVector);
    expect(result.personalityVector).toEqual([0, 0, 0, 0, 0]);
    expect(h.redis.del).not.toHaveBeenCalled();
  });

  it('keeps database single-user snapshots available and zeros personality on lookup failure', async () => {
    const h = createService();

    const result = await h.service.getUserFeatures(USER_ID);

    expect(result.profileVector).toEqual(h.snapshot.profileVector);
    expect(result.personalityVector).toEqual([0, 0, 0, 0, 0]);
  });
});
