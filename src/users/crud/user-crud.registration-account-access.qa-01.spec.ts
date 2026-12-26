import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { IsNull } from 'typeorm';
import { UserCrudService } from './user-crud.service';

describe('UserCrudService atomic registration completion', () => {
  let service: UserCrudService;
  let repo: {
    update: jest.Mock<any>;
    findOneBy: jest.Mock<any>;
  };

  beforeEach(() => {
    repo = {
      update: jest.fn(async () => ({ affected: 1 })),
      findOneBy: jest.fn(async () => ({ id: 42, status: 'active', isCompleted: true })),
    };

    service = Object.create(UserCrudService.prototype);
    (service as any).userRepo = repo;
  });

  it('activates only a NULL and incomplete account', async () => {
    await service.completeRegistrationProfile(42, { firstName: 'Test' });

    expect(repo.update).toHaveBeenCalledTimes(1);

    const [where, update] = repo.update.mock.calls[0] as any[];

    expect(where.id).toBe(42);
    expect(where.status).toEqual(IsNull());
    expect(where.isCompleted).toBe(false);
    expect(update.status).toBe('active');
    expect(update.isCompleted).toBe(true);
  });

  it('does not persist protected fields supplied by the caller', async () => {
    await service.completeRegistrationProfile(42, {
      firstName: 'Test',
      metadata: { injected: true },
      platform: 'injected-platform',
      recaptchaToken: 'injected-token',
      status: 'admin_blocked',
      isCompleted: false,
    });

    const update = repo.update.mock.calls[0][1] as Record<string, any>;

    expect(update.metadata).toBeUndefined();
    expect(update.platform).toBeUndefined();
    expect(update.recaptchaToken).toBeUndefined();
    expect(update.status).toBe('active');
    expect(update.isCompleted).toBe(true);
  });

  it('returns null and does not read the user if the conditional update affects no row', async () => {
    repo.update.mockResolvedValueOnce({ affected: 0 });

    const result = await service.completeRegistrationProfile(42, {
      firstName: 'Test',
    });

    expect(result).toBeNull();
    expect(repo.findOneBy).not.toHaveBeenCalled();
  });

  it('reads the updated user only after exactly one row was updated', async () => {
    const result = await service.completeRegistrationProfile(42, {
      firstName: 'Test',
    });

    expect(repo.findOneBy).toHaveBeenCalledWith({ id: 42 });
    expect(result).toEqual({
      id: 42,
      status: 'active',
      isCompleted: true,
    });
  });
});
