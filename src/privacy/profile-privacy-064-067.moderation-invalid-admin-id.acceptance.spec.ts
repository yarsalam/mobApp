import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { SafetyModerationController } from '../admin-api/controllers/safety/safety-moderation.controller';

describe('PROFILE-PRIVACY-066..067 — Message moderation admin IDs', () => {
  let controller: SafetyModerationController;
  let modLogRepo: any;
  let imageRepo: any;
  let messageRepo: any;

  beforeEach(() => {
    modLogRepo = {
      create: jest.fn((value: any) => value),
      save: (jest.fn() as any).mockResolvedValue({ id: 801 }),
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



  it('066 — negative adminId does not prevent message approval or audit creation', async () => {
    await controller.approveMessage(53, -7);

    expect(messageRepo.update).toHaveBeenCalledWith(
      53,
      { moderationStatus: 'approved' },
    );
    expect(modLogRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: -7,
        action: 'approve_message',
        targetId: 53,
      }),
    );
    expect(modLogRepo.save).toHaveBeenCalledTimes(1);
  });

  it('067 — NaN adminId does not prevent message rejection or audit creation', async () => {
    await controller.rejectMessage(54, Number.NaN);

    expect(messageRepo.update).toHaveBeenCalledWith(
      54,
      { moderationStatus: 'rejected' },
    );
    expect(modLogRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: Number.NaN,
        action: 'reject_message',
        targetId: 54,
      }),
    );
    expect(modLogRepo.save).toHaveBeenCalledTimes(1);
  });
});
