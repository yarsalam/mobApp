import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AiImageService } from './ai-image.service';

describe('AiImageService', () => {
  let service: AiImageService;
  let repository: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let queue: {
    getJob: jest.Mock;
    add: jest.Mock;
  };
  let userEventService: { log: jest.Mock };

  const dto = {
    userId: 7,
    userImageId: 21,
    path: '/private/7/800/photo.webp',
    filename: 'photo.webp',
    url: '/user-image/file/7/800/photo.webp',
  };

  beforeEach(() => {
    repository = {
      findOne: jest.fn(),
      create: jest.fn((value) => ({ id: 90, ...value })),
      save: jest.fn(async (value) => value),
    };
    queue = {
      getJob: jest.fn(async () => null),
      add: jest.fn(async () => ({ id: 'ai-image-21' })),
    };
    userEventService = { log: jest.fn(async () => true) };
    service = new AiImageService(
      repository as any,
      userEventService as any,
      queue as any,
    );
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
