import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AiImageService } from './ai-image.service';

describe('AiImageService', () => {
  let service: AiImageService;
  let repository: {
    findOne: jest.Mock<() => Promise<any>>;
    create: jest.Mock<(value: any) => any>;
    save: jest.Mock<(value: any) => Promise<any>>;
    find: jest.Mock<(options: any) => Promise<any[]>>;
  };
  let queue: {
    getJob: jest.Mock<(jobId: string) => Promise<any>>;
    add: jest.Mock<(name: string, data: any, options: any) => Promise<any>>;
  };
  let userEventService: {
    log: jest.Mock<(event: any) => Promise<boolean>>;
  };

  const dto = {
    userId: 7,
    userImageId: 21,
    path: '/private/7/800/photo.webp',
    filename: 'photo.webp',
    url: '/user-image/file/7/800/photo.webp',
  };

  beforeEach(() => {
    repository = {
      findOne: jest.fn<() => Promise<any>>(),
      create: jest.fn((value: any) => ({ id: 90, ...value })),
      save: jest.fn(async (value: any) => value),
      find: jest.fn(async () => []),
    };
    queue = {
      getJob: jest.fn<(jobId: string) => Promise<any>>(async () => null),
      add: jest.fn(async () => ({ id: 'ai-image-21' })),
    };
    userEventService = {
      log: jest.fn<(event: any) => Promise<boolean>>(async () => true),
    };
    service = new AiImageService(
      repository as any,
      userEventService as any,
      queue as any,
    );
  });

  it('returns only assistant-required image fields, never private paths', async () => {
    repository.find.mockResolvedValue([
      {
        id: 21,
        url: '/user-image/file/7/800/photo.webp',
        qualityScore: 0.88,
        path: '/private/7/800/photo.webp',
        filename: 'photo.webp',
      },
    ]);

    const result = await service.findByUser(7);

    expect(repository.find).toHaveBeenCalledWith({
      where: { userId: 7 },
      order: { createdAt: 'DESC' },
      select: { id: true, url: true, qualityScore: true },
    });
    expect(result).toHaveLength(1);
    expect(result[0]).not.toHaveProperty('path');
    expect(result[0]).not.toHaveProperty('filename');
  });

  it('creates one record and queues a stable job ID', async () => {
    repository.findOne.mockResolvedValue(null);

    await service.upload(dto as any);

    expect(repository.create).toHaveBeenCalledWith(dto);
    expect(queue.add).toHaveBeenCalledWith(
      'analyze_image',
      expect.objectContaining({ userImageId: 21 }),
      expect.objectContaining({
        jobId: 'ai-image-21',
        attempts: 3,
        removeOnComplete: true,
        removeOnFail: true,
      }),
    );
    expect(userEventService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: 'ai-image-upload:21',
      }),
    );
  });

  it('reuses an existing image record and does not duplicate an active job', async () => {
    const existing = { id: 90, ...dto };
    repository.findOne.mockResolvedValue(existing);
    queue.getJob.mockResolvedValue({
      getState: jest.fn(async () => 'active'),
      remove: jest.fn(),
    });

    await service.upload(dto as any);

    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.save).toHaveBeenCalledWith(existing);
    expect(queue.add).not.toHaveBeenCalled();
    expect(userEventService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: 'ai-image-upload:21',
      }),
    );
  });
});
