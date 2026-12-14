import { describe, expect, it, jest } from '@jest/globals';
import { SafetyModerationController } from '../admin-api/controllers/safety/safety-moderation.controller';

describe('PROFILE-PRIVACY-080..095 — moderation query behavior', () => {
  const createController = () => {
    const modLogRepo = {
      find: (jest.fn() as any).mockResolvedValue([]),
    };
    const imageRepo = {
      find: (jest.fn() as any).mockResolvedValue([]),
      count: (jest.fn() as any).mockResolvedValue(0),
    };
    const messageRepo = {
      find: (jest.fn() as any).mockResolvedValue([]),
    };

    const controller = new SafetyModerationController(
      modLogRepo as any,
      imageRepo as any,
      messageRepo as any,
    );

    return { controller, modLogRepo, imageRepo, messageRepo };
  };

  it('080 — returns moderation logs unchanged', async () => {
    const { controller, modLogRepo } = createController();
    const rows = [
      { id: 1, userId: 7, action: 'approve_image' },
      { id: 2, userId: 7, action: 'reject_message' },
    ];
    modLogRepo.find.mockResolvedValue(rows);

    await expect(controller.getLogsForUser(7)).resolves.toBe(rows);
  });

  it('081 — returns an empty moderation log list', async () => {
    const { controller, modLogRepo } = createController();
    modLogRepo.find.mockResolvedValue([]);

    await expect(controller.getLogsForUser(7)).resolves.toEqual([]);
  });

  it('082 — propagates moderation log repository errors', async () => {
    const { controller, modLogRepo } = createController();
    const error = new Error('moderation log database unavailable');
    modLogRepo.find.mockRejectedValue(error);

    await expect(controller.getLogsForUser(7)).rejects.toBe(error);
  });

  it('083 — performs exactly one log query for the requested user', async () => {
    const { controller, modLogRepo } = createController();

    await controller.getLogsForUser(19);

    expect(modLogRepo.find).toHaveBeenCalledTimes(1);
    expect(modLogRepo.find).toHaveBeenCalledWith({
      where: { userId: 19 },
    });
  });





  it('088 — returns flagged message records unchanged', async () => {
    const { controller, messageRepo } = createController();
    const rows = [
      { id: 21, moderationStatus: 'flagged', content: 'first' },
      { id: 22, moderationStatus: 'flagged', content: 'second' },
    ];
    messageRepo.find.mockResolvedValue(rows);

    await expect(controller.getFlaggedMessages()).resolves.toBe(rows);
  });

  it('089 — returns an empty flagged message list', async () => {
    const { controller, messageRepo } = createController();
    messageRepo.find.mockResolvedValue([]);

    await expect(controller.getFlaggedMessages()).resolves.toEqual([]);
  });

  it('090 — propagates flagged message repository errors', async () => {
    const { controller, messageRepo } = createController();
    const error = new Error('message query failed');
    messageRepo.find.mockRejectedValue(error);

    await expect(controller.getFlaggedMessages()).rejects.toBe(error);
  });

  it('091 — queries messages using only the flagged moderation status', async () => {
    const { controller, messageRepo } = createController();

    await controller.getFlaggedMessages();

    expect(messageRepo.find).toHaveBeenCalledTimes(1);
    expect(messageRepo.find).toHaveBeenCalledWith({
      where: { moderationStatus: 'flagged' },
    });
  });

  it('092 — returns total and flagged image counts independently', async () => {
    const { controller, imageRepo } = createController();
    imageRepo.count
      .mockResolvedValueOnce(150)
      .mockResolvedValueOnce(12);

    await expect(controller.getStats()).resolves.toEqual({
      totalImages: 150,
      flaggedImages: 12,
    });

    expect(imageRepo.count).toHaveBeenNthCalledWith(1);
    expect(imageRepo.count).toHaveBeenNthCalledWith(2, {
      where: { moderationStatus: 'flagged' },
    });
  });

  it('093 — returns zero counts when no images exist', async () => {
    const { controller, imageRepo } = createController();
    imageRepo.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(0);

    await expect(controller.getStats()).resolves.toEqual({
      totalImages: 0,
      flaggedImages: 0,
    });
  });

  it('094 — propagates failure of the total image count', async () => {
    const { controller, imageRepo } = createController();
    const error = new Error('total image count failed');
    imageRepo.count
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(0);

    await expect(controller.getStats()).rejects.toBe(error);
    expect(imageRepo.count).toHaveBeenCalledTimes(2);
  });

  it('095 — propagates failure of the flagged image count', async () => {
    const { controller, imageRepo } = createController();
    const error = new Error('flagged image count failed');
    imageRepo.count
      .mockResolvedValueOnce(10)
      .mockRejectedValueOnce(error);

    await expect(controller.getStats()).rejects.toBe(error);
    expect(imageRepo.count).toHaveBeenCalledTimes(2);
  });
});
