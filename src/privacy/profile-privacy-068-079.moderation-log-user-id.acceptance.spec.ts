import { describe, expect, it, jest } from '@jest/globals';
import { SafetyModerationController } from '../admin-api/controllers/safety/safety-moderation.controller';

describe('PROFILE-PRIVACY-068..079 — moderation log user ID validation', () => {
  const createController = () => {
    const modLogRepo = {
      find: (jest.fn() as any).mockResolvedValue([]),
    };

    const controller = new SafetyModerationController(
      modLogRepo as any,
      {} as any,
      {} as any,
    );

    return { controller, modLogRepo };
  };

  it('068 — forwards undefined userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser(undefined as any);
    expect(modLogRepo.find).toHaveBeenCalledWith({ where: { userId: undefined } });
  });

  it('069 — forwards null userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser(null as any);
    expect(modLogRepo.find).toHaveBeenCalledWith({ where: { userId: null } });
  });

  it('070 — forwards zero userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser(0);
    expect(modLogRepo.find).toHaveBeenCalledWith({ where: { userId: 0 } });
  });

  it('071 — forwards negative userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser(-7);
    expect(modLogRepo.find).toHaveBeenCalledWith({ where: { userId: -7 } });
  });

  it('072 — forwards fractional userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser(3.5);
    expect(modLogRepo.find).toHaveBeenCalledWith({ where: { userId: 3.5 } });
  });

  it('073 — forwards NaN userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser(Number.NaN);
    const query = (modLogRepo.find as any).mock.calls[0][0];
    expect(query.where.userId).toBeNaN();
  });

  it('074 — forwards positive Infinity userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser(Number.POSITIVE_INFINITY);
    expect(modLogRepo.find).toHaveBeenCalledWith({
      where: { userId: Number.POSITIVE_INFINITY },
    });
  });

  it('075 — forwards negative Infinity userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser(Number.NEGATIVE_INFINITY);
    expect(modLogRepo.find).toHaveBeenCalledWith({
      where: { userId: Number.NEGATIVE_INFINITY },
    });
  });

  it('076 — forwards numeric string userId without conversion', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser('7' as any);
    expect(modLogRepo.find).toHaveBeenCalledWith({ where: { userId: '7' } });
  });

  it('077 — forwards empty string userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser('' as any);
    expect(modLogRepo.find).toHaveBeenCalledWith({ where: { userId: '' } });
  });

  it('078 — forwards whitespace string userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser('   ' as any);
    expect(modLogRepo.find).toHaveBeenCalledWith({ where: { userId: '   ' } });
  });

  it('079 — forwards valid positive integer userId', async () => {
    const { controller, modLogRepo } = createController();
    await controller.getLogsForUser(42);
    expect(modLogRepo.find).toHaveBeenCalledTimes(1);
    expect(modLogRepo.find).toHaveBeenCalledWith({ where: { userId: 42 } });
  });
});
