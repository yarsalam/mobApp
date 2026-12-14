import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { UserCrudService } from './user-crud.service';
import { EventType } from 'src/user-event/type/event-type.enum';

const asyncMock = () =>
  jest.fn(async (..._args: any[]): Promise<any> => undefined);

describe('QA-01 Profile CRUD — UserCrudService', () => {
  let service: UserCrudService;
  let userRepo: any;
  let userEventService: any;

  beforeEach(() => {
    userRepo = {
      findOne: asyncMock(),
      findOneBy: asyncMock(),
      update: asyncMock(),
    };

    userEventService = {
      log: asyncMock().mockResolvedValue(undefined),
    };

    service = new UserCrudService(
      userRepo as any,
      userEventService as any,
    );
  });

  describe('findFullProfile', () => {
    it('loads the requested profile with userImages', async () => {
      const user = { id: 12, nickname: 'tester', userImages: [] };
      userRepo.findOne.mockResolvedValue(user);

      await expect(service.findFullProfile(12)).resolves.toBe(user);

      expect(userRepo.findOne).toHaveBeenCalledWith({
        where: { id: 12 },
        relations: ['userImages'],
      });
    });

    it('throws NotFoundException when the profile does not exist', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(service.findFullProfile(404))
        .rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('update', () => {
    it('updates the requested user, reloads the record and logs changed fields', async () => {
      const existing = { id: 12, nickname: 'old' };
      const updated = { id: 12, nickname: 'new' };

      userRepo.findOneBy
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(updated);
      userRepo.update.mockResolvedValue({ affected: 1 });

      await expect(
        service.update(12, { nickname: 'new' }),
      ).resolves.toBe(updated);

      expect(userRepo.update).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          nickname: 'new',
          updatedAt: expect.any(Date),
        }),
      );

      expect(userEventService.log).toHaveBeenCalledWith({
        userId: 12,
        type: EventType.PROFILE_UPDATE,
        metadata: {
          fields: ['nickname'],
          source: 'users_update',
        },
      });
    });

    it('does not persist or log platform and recaptchaToken fields', async () => {
      const existing = {
        id: 12,
        nickname: 'same',
        platform: undefined,
        recaptchaToken: undefined,
      };

      userRepo.findOneBy
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(existing);
      userRepo.update.mockResolvedValue({ affected: 1 });

      const dto = {
        nickname: 'same',
        platform: 'android',
        recaptchaToken: 'synthetic-token',
      };

      await service.update(12, dto);

      expect(userRepo.update).toHaveBeenCalledWith(
        12,
        expect.not.objectContaining({
          platform: expect.anything(),
          recaptchaToken: expect.anything(),
        }),
      );

      expect(userEventService.log).not.toHaveBeenCalled();
      expect(dto).toEqual({
        nickname: 'same',
        platform: 'android',
        recaptchaToken: 'synthetic-token',
      });
    });

    it('preserves NotFoundException when the user does not exist', async () => {
      userRepo.findOneBy.mockResolvedValue(null);

      await expect(service.update(404, { nickname: 'new' }))
        .rejects.toBeInstanceOf(NotFoundException);

      expect(userRepo.update).not.toHaveBeenCalled();
      expect(userEventService.log).not.toHaveBeenCalled();
    });
  });
});
