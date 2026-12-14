import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { SafetyModerationController } from '../admin-api/controllers/safety/safety-moderation.controller';

describe('PROFILE-PRIVACY-050..051 — Message moderation failure and audit log', () => {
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



  it('050 — does not save audit log when message approval update fails', async () => {
    messageRepo.update.mockRejectedValue(new Error('message approval update failed'));

    await expect(
      controller.approveMessage(32, 9),
    ).rejects.toThrow('message approval update failed');

    expect(modLogRepo.create).not.toHaveBeenCalled();
    expect(modLogRepo.save).not.toHaveBeenCalled();
  });

  it('051 — does not save audit log when message rejection update fails', async () => {
    messageRepo.update.mockRejectedValue(new Error('message rejection update failed'));

    await expect(
      controller.rejectMessage(33, 10),
    ).rejects.toThrow('message rejection update failed');

    expect(modLogRepo.create).not.toHaveBeenCalled();
    expect(modLogRepo.save).not.toHaveBeenCalled();
  });
});
