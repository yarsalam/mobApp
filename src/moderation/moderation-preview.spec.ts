import { describe, expect, it, jest } from '@jest/globals';
import { of, throwError } from 'rxjs';
import { ModerationService } from './moderation.service';

function makeService(aiRequest: any) {
  const userRepo: any = {
    findOne: jest.fn(),
    save: jest.fn(),
  };
  const messageRepo: any = {};
  const logRepo: any = {
    count: jest.fn(async () => 0),
    create: jest.fn((value: any) => value),
    save: jest.fn(async (value: any) => value),
  };
  const userEventService: any = {
    log: jest.fn(async () => undefined),
  };
  const httpService: any = {
    post: jest.fn(() => aiRequest),
  };
  const notificationService: any = {};
  const moderationQueue: any = {
    add: jest.fn(async () => undefined),
  };
  const penaltyService: any = {
    applyViolation: jest.fn(async () => ({
      applied: true,
      duplicate: false,
      activePenalty: 10,
      cycleNumber: 1,
    })),
  };

  const dataSource: any = {
    transaction: jest.fn(),
  };

  const service = new ModerationService(
    userRepo,
    messageRepo,
    logRepo,
    userEventService,
    httpService,
    notificationService,
    moderationQueue,
    penaltyService,
    dataSource,
  );

  return {
    service,
    logRepo,
    userEventService,
    moderationQueue,
    penaltyService,
    dataSource,
  };
}

describe('Moderation preview side-effect boundary', () => {
  it('returns a high-severity decision without logging or applying penalties', async () => {
    const h = makeService(
      of({
        data: {
          is_safe: false,
          severity: 'high',
          confidence: 0.98,
          flags: ['unsafe_content'],
          action: 'block',
        },
      }),
    );

    const result = await h.service.moderateMessage(
      'synthetic unsafe message',
      101,
      202,
      undefined,
      false,
      'qa-preview-operation-0001',
      'preview',
    );

    expect(result.severity).toBe('high');
    expect(result.action).toBe('block');
    expect(h.logRepo.save).not.toHaveBeenCalled();
    expect(h.penaltyService.applyViolation).not.toHaveBeenCalled();
    expect(h.userEventService.log).not.toHaveBeenCalled();
    expect(h.moderationQueue.add).not.toHaveBeenCalled();
    expect(h.dataSource.transaction).not.toHaveBeenCalled();
  });

  it('does not enqueue a retry when the AI request fails in preview mode', async () => {
    const h = makeService(throwError(() => new Error('synthetic AI outage')));

    const result = await h.service.moderateMessage(
      'ordinary synthetic message',
      101,
      202,
      undefined,
      false,
      'qa-preview-operation-0002',
      'preview',
    );

    expect(result.severity).toBeDefined();
    expect(h.moderationQueue.add).not.toHaveBeenCalled();
    expect(h.logRepo.save).not.toHaveBeenCalled();
    expect(h.penaltyService.applyViolation).not.toHaveBeenCalled();
    expect(h.dataSource.transaction).not.toHaveBeenCalled();
  });
});
