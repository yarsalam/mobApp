import { describe, expect, it, jest } from '@jest/globals';
import { SafetyModerationController } from '../admin-api/controllers/safety/safety-moderation.controller';

describe('PROFILE-PRIVACY-068..071 — moderation log user ID validation', () => {
  const createController = () => {
    const modLogRepo: any = {
      find: jest.fn(async (_options?: any): Promise<any[]> => []),
    };

    const imageRepo = {};
    const messageRepo = {};

    const controller = new SafetyModerationController(
      modLogRepo as any,
      imageRepo as any,
      messageRepo as any,
    );

    return { controller, modLogRepo };
  };

  it('068 — forwards undefined userId to the repository query', async () => {
    const { controller, modLogRepo } = createController();

    await controller.getLogsForUser(undefined as any);

    expect(modLogRepo.find).toHaveBeenCalledTimes(1);
    expect(modLogRepo.find).toHaveBeenCalledWith({
      where: { userId: undefined },
    });
  });

  it('069 — forwards zero userId to the repository query', async () => {
    const { controller, modLogRepo } = createController();

    await controller.getLogsForUser(0);

    expect(modLogRepo.find).toHaveBeenCalledWith({
      where: { userId: 0 },
    });
  });

  it('070 — forwards negative userId to the repository query', async () => {
    const { controller, modLogRepo } = createController();

    await controller.getLogsForUser(-7);

    expect(modLogRepo.find).toHaveBeenCalledWith({
      where: { userId: -7 },
    });
  });

  it('071 — forwards NaN userId to the repository query', async () => {
    const { controller, modLogRepo } = createController();

    await controller.getLogsForUser(Number.NaN);

    expect(modLogRepo.find).toHaveBeenCalledTimes(1);

    const query: any = modLogRepo.find.mock.calls[0][0];

    expect(query.where.userId).toBeNaN();
  });
});
