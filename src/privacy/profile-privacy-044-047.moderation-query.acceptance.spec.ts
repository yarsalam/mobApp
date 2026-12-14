import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { SafetyModerationController } from '../admin-api/controllers/safety/safety-moderation.controller';

describe('PROFILE-PRIVACY-044..047 — Moderation queries', () => {
  let controller: SafetyModerationController;
  let modLogRepo: any;
  let imageRepo: any;
  let messageRepo: any;

  beforeEach(() => {
    modLogRepo = {
      find: (jest.fn() as any).mockResolvedValue([{ id: 1, userId: 7 }]),
    };

    imageRepo = {
      find: (jest.fn() as any).mockResolvedValue([{ id: 22, moderationStatus: 'flagged' }]),
      count: (jest.fn() as any)
        .mockResolvedValueOnce(100)
        .mockResolvedValueOnce(12),
    };

    messageRepo = {
      find: (jest.fn() as any).mockResolvedValue([{ id: 32, moderationStatus: 'flagged' }]),
    };

    controller = new SafetyModerationController(
      modLogRepo,
      imageRepo,
      messageRepo,
    );
  });


  it('045 — returns only messages queried with flagged moderation status', async () => {
    const result = await controller.getFlaggedMessages();

    expect(messageRepo.find).toHaveBeenCalledTimes(1);
    expect(messageRepo.find).toHaveBeenCalledWith({
      where: { moderationStatus: 'flagged' },
    });
    expect(result).toEqual([
      { id: 32, moderationStatus: 'flagged' },
    ]);
  });

  it('046 — counts all images and flagged images separately', async () => {
    const result = await controller.getStats();

    expect(imageRepo.count).toHaveBeenNthCalledWith(1);
    expect(imageRepo.count).toHaveBeenNthCalledWith(2, {
      where: { moderationStatus: 'flagged' },
    });
    expect(result).toEqual({
      totalImages: 100,
      flaggedImages: 12,
    });
  });

  it('047 — scopes moderation logs to the requested user ID', async () => {
    const result = await controller.getLogsForUser(7);

    expect(modLogRepo.find).toHaveBeenCalledTimes(1);
    expect(modLogRepo.find).toHaveBeenCalledWith({
      where: { userId: 7 },
    });
    expect(result).toEqual([{ id: 1, userId: 7 }]);
  });
});
