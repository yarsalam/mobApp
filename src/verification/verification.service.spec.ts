import { describe, expect, it, jest } from '@jest/globals';
import { VerificationService } from './verification.service';
import { EventType } from '../user-event/type/event-type.enum';

describe('VerificationService consent history', () => {
  const createService = (matchingEvent: { id: number } | null) => {
    const queryBuilder = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn<() => Promise<{ id: number } | null>>().mockResolvedValue(matchingEvent),
    };
    const userEventService = {
      getUserEvents: jest.fn(),
      log: jest.fn(),
      logWithManager: jest.fn(),
    };
    const eventRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };

    const service = new VerificationService(
      {} as any,
      {} as any,
      {} as any,
      userEventService as any,
      eventRepo as any,
    );

    return { service, queryBuilder, userEventService, eventRepo };
  };

  it('finds a valid consent event directly in the database', async () => {
    const { service, queryBuilder, userEventService, eventRepo } =
      createService({ id: 501 });

    await expect(service.hasConsent(42)).resolves.toBe(true);

    expect(eventRepo.createQueryBuilder).toHaveBeenCalledWith('event');
    expect(queryBuilder.where).toHaveBeenCalledWith(
      'event.userId = :userId',
      { userId: 42 },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'event.type = :type',
      { type: EventType.FACE_VERIFICATION_CONSENT },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      "JSON_UNQUOTE(JSON_EXTRACT(event.metadata, '$.consent')) = :consent",
      { consent: 'true' },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      "JSON_UNQUOTE(JSON_EXTRACT(event.metadata, '$.version')) = :version",
      { version: 'face-verification-v1' },
    );
    expect(userEventService.getUserEvents).not.toHaveBeenCalled();
  });

  it('returns false when no event matches the exact consent contract', async () => {
    const { service, userEventService } = createService(null);

    await expect(service.hasConsent(42)).resolves.toBe(false);
    expect(userEventService.getUserEvents).not.toHaveBeenCalled();
  });

  it('requires a completed clear AI analysis for the approved main reference photo', async () => {
    const userRepo = {
      findOne: jest.fn<() => Promise<any>>().mockResolvedValue({
        id: 42,
        isFaceVerified: false,
        userImages: [
          {
            id: 501,
            isMain: true,
            approved: true,
            moderationStatus: 'approved',
            aiAnalysisStatus: 'pending',
            aiSafetyStatus: 'unknown',
            path: '/private/42/800/photo.webp',
          },
        ],
      }),
    };
    const redis = {
      setIfAbsent: jest.fn(),
      incr: jest.fn(),
      expire: jest.fn(),
    };
    const httpService = { post: jest.fn() };
    const userEventService = { log: jest.fn() };
    const service = new VerificationService(
      userRepo as any,
      httpService as any,
      redis as any,
      userEventService as any,
      {} as any,
    );

    const result = await service.requestVerification(
      42,
      {
        buffer: Buffer.from('synthetic-selfie'),
        mimetype: 'image/jpeg',
      } as Express.Multer.File,
      true,
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain('عکس اصلی تأییدشده');
    expect(redis.setIfAbsent).not.toHaveBeenCalled();
    expect(httpService.post).not.toHaveBeenCalled();
  });

  it('does not impose a latest-100-events limit on historical consent', async () => {
    const { service, queryBuilder, userEventService } = createService({
      id: 1,
    });

    await expect(service.hasConsent(42)).resolves.toBe(true);

    // A targeted existence lookup is used; no bounded event list is loaded.
    expect(queryBuilder.getOne).toHaveBeenCalledTimes(1);
    expect(userEventService.getUserEvents).not.toHaveBeenCalled();
  });
});
