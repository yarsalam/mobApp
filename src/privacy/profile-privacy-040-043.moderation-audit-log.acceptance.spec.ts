import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { SafetyModerationController } from '../admin-api/controllers/safety/safety-moderation.controller';

describe('PROFILE-PRIVACY-042..043 — Message moderation audit log', () => {
  let controller: SafetyModerationController;
  let modLogRepo: any;
  let imageRepo: any;
  let messageRepo: any;

  beforeEach(() => {
    modLogRepo = {
      create: jest.fn((value: any) => value),
      save: (jest.fn() as any).mockResolvedValue({ id: 501 }),
    };

    imageRepo = {
      update: (jest.fn() as any).mockResolvedValue({ affected: 1 }),
    };

    messageRepo = {
      update: (jest.fn() as any).mockResolvedValue({ affected: 1 }),
    };

    controller = new SafetyModerationController(
      modLogRepo,
      imageRepo,
      messageRepo,
    );
  });



  it('042 — records the correct audit log when approving a message', async () => {
    const result = await controller.approveMessage(32, 9);

    expect(messageRepo.update).toHaveBeenCalledWith(
      32,
      { moderationStatus: 'approved' },
    );
    expect(modLogRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 9,
        action: 'approve_message',
        targetId: 32,
        targetType: 'message',
        createdAt: expect.any(Date),
      }),
    );
    expect(modLogRepo.save).toHaveBeenCalledTimes(1);
    expect(messageRepo.update.mock.invocationCallOrder[0])
      .toBeLessThan(modLogRepo.save.mock.invocationCallOrder[0]);
    expect(result).toEqual({ success: true });
  });

  it('043 — records the correct audit log when rejecting a message', async () => {
    const result = await controller.rejectMessage(33, 10);

    expect(messageRepo.update).toHaveBeenCalledWith(
      33,
      { moderationStatus: 'rejected' },
    );
    expect(modLogRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 10,
        action: 'reject_message',
        targetId: 33,
        targetType: 'message',
        createdAt: expect.any(Date),
      }),
    );
    expect(modLogRepo.save).toHaveBeenCalledTimes(1);
    expect(messageRepo.update.mock.invocationCallOrder[0])
      .toBeLessThan(modLogRepo.save.mock.invocationCallOrder[0]);
    expect(result).toEqual({ success: true });
  });
});
