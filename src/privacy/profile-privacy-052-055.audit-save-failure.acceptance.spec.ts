import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { SafetyModerationController } from '../admin-api/controllers/safety/safety-moderation.controller';

describe('PROFILE-PRIVACY-054..055 — Message audit log save failure', () => {
  let controller: SafetyModerationController;
  let modLogRepo: any;
  let imageRepo: any;
  let messageRepo: any;

  beforeEach(() => {
    modLogRepo = {
      create: jest.fn((value: any) => value),
      save: (jest.fn() as any).mockRejectedValue(
        new Error('audit log persistence failed'),
      ),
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



  it('054 — message approval update succeeds but audit save failure propagates', async () => {
    await expect(
      controller.approveMessage(32, 9),
    ).rejects.toThrow('audit log persistence failed');

    expect(messageRepo.update).toHaveBeenCalledWith(
      32,
      { moderationStatus: 'approved' },
    );
    expect(modLogRepo.create).toHaveBeenCalledTimes(1);
    expect(modLogRepo.save).toHaveBeenCalledTimes(1);
  });

  it('055 — message rejection update succeeds but audit save failure propagates', async () => {
    await expect(
      controller.rejectMessage(33, 10),
    ).rejects.toThrow('audit log persistence failed');

    expect(messageRepo.update).toHaveBeenCalledWith(
      33,
      { moderationStatus: 'rejected' },
    );
    expect(modLogRepo.create).toHaveBeenCalledTimes(1);
    expect(modLogRepo.save).toHaveBeenCalledTimes(1);
  });
});
