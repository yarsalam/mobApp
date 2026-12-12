import { describe, expect, it, jest } from '@jest/globals';
import { UserCrudService } from './user-crud.service';

describe('UserCrudService protected personality metadata', () => {
  it('strips server-controlled personality records from user creation metadata', async () => {
    const repo: any = {
      create: jest.fn((value: any) => value),
      save: jest.fn(async (value: any) => value),
    };
    const events: any = { log: jest.fn(async () => undefined) };
    const service = new UserCrudService(repo, events);

    await service.create({
      phone: 'synthetic-phone',
      gender: 'unspecified',
      metadata: {
        acquisitionMeta: { source: 'test' },
        personalityAssessment: { validation: { tier: 'C' } },
        personalityMatchingConsent: { enabled: true },
        personalityTextAnalysis: { latestAssessment: {} },
        personalityTextAnalysisConsent: { enabled: true },
      },
    } as any);

    expect(repo.create).toHaveBeenCalledWith({
      phone: 'synthetic-phone',
      gender: 'unspecified',
      metadata: { acquisitionMeta: { source: 'test' } },
    });
  });

  it('ignores client-supplied metadata on the general profile update route', async () => {
    const existing = { id: 7, nickname: 'before', metadata: { onboardingComplete: true } };
    const repo: any = {
      findOneBy: jest
        .fn<(...args: any[]) => Promise<any>>()
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce({ ...existing, nickname: 'after' }),
      update: jest.fn(async () => ({ affected: 1 })),
    };
    const events: any = { log: jest.fn(async () => undefined) };
    const service = new UserCrudService(repo, events);

    await service.update(7, {
      nickname: 'after',
      metadata: {
        personalityAssessment: { validation: { tier: 'C' } },
        personalityMatchingConsent: { enabled: true },
      },
    });

    const updatePayload = repo.update.mock.calls[0][1];
    expect(updatePayload).not.toHaveProperty('metadata');
    expect(updatePayload.nickname).toBe('after');
    expect(events.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 7,
        metadata: { fields: ['nickname'], source: 'users_update' },
      }),
    );
  });
});
