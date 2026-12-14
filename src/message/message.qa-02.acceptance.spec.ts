import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { MessageService } from './message.service';
import { IsNull } from 'typeorm';
import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

describe('QA-02 Batch 1 — Message ownership and read state', () => {
  let service: MessageService;
  let messageRepo: any;
  let userEventService: any;

  const makeQueryBuilder = () => {
    const qb: any = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => []),
    };
    return qb;
  };

  beforeEach(() => {
    messageRepo = {
      createQueryBuilder: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(),
    };

    userEventService = {
      findReportEvent: jest.fn(),
      log: jest.fn(async () => undefined),
    };

    service = Object.create(MessageService.prototype);
    (service as any).messageRepo = messageRepo;
    (service as any).userEventService = userEventService;
  });

  describe('COM-002 — Inbox ownership', () => {
    it('filters inbox by recipient and excludes recipient-deleted messages', async () => {
      const qb = makeQueryBuilder();
      messageRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getInbox(22);

      expect(qb.where).toHaveBeenCalledWith(
        'message.to_id = :userId',
        { userId: 22 },
      );
      expect(qb.andWhere).toHaveBeenCalledWith(
        'message.deleted_to = false',
      );
      expect(qb.orderBy).toHaveBeenCalledWith(
        'message.created_at',
        'DESC',
      );
    });

    it('applies is_free filter only when explicitly provided', async () => {
      const qb = makeQueryBuilder();
      messageRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getInbox(22, true);

      expect(qb.andWhere).toHaveBeenCalledWith(
        'message.is_free = :isFree',
        { isFree: true },
      );
    });
  });

  describe('COM-003 — Sent ownership', () => {
    it('filters sent messages by sender and excludes sender-deleted messages', async () => {
      const qb = makeQueryBuilder();
      messageRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getSent(11);

      expect(qb.where).toHaveBeenCalledWith(
        'message.from_id = :userId',
        { userId: 11 },
      );
      expect(qb.andWhere).toHaveBeenCalledWith(
        'message.deleted_from = false',
      );
    });

    it('applies is_free filter when requested', async () => {
      const qb = makeQueryBuilder();
      messageRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getSent(11, false);

      expect(qb.andWhere).toHaveBeenCalledWith(
        'message.is_free = :isFree',
        { isFree: false },
      );
    });
  });

  describe('COM-004 — Conversation access', () => {
    it('queries only messages exchanged between the authenticated user and target', async () => {
      const qb = makeQueryBuilder();
      messageRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getConversation(11, 22);

      const whereCall = (qb.where.mock.calls[0][0] as string)
        .replace(/\\s+/g, ' ')
        .trim();

      expect(whereCall).toContain(
        'm.from_id = :userId AND m.to_id = :targetId AND m.deleted_from = false',
      );
      expect(whereCall).toContain(
        'm.from_id = :targetId AND m.to_id = :userId AND m.deleted_to = false',
      );
      expect(qb.where).toHaveBeenCalledWith(
        expect.any(String),
        { userId: 11, targetId: 22 },
      );
    });

    it('applies requested pagination', async () => {
      const qb = makeQueryBuilder();
      messageRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getConversation(11, 22, 2, 30);

      expect(qb.skip).toHaveBeenCalledWith(60);
      expect(qb.take).toHaveBeenCalledWith(30);
    });
  });

  describe('COM-005 — Read status', () => {
    it('marks a message read only when the authenticated user is its recipient', async () => {
      messageRepo.update.mockResolvedValue({ affected: 1 });

      const result = await service.markAsRead(100, 22);

      expect(messageRepo.update).toHaveBeenCalledWith(
        { id: 100, to_id: 22 },
        { read_at: expect.any(Date) },
      );
      expect(result).toEqual({ success: true });
    });

    it('returns not found when the message is not owned by the recipient', async () => {
      messageRepo.update.mockResolvedValue({ affected: 0 });

      await expect(service.markAsRead(100, 99))
        .rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('COM-006 — Unread count', () => {
    it('counts only unread messages addressed to the user and not deleted by recipient', async () => {
      messageRepo.count.mockResolvedValue(3);

      const result = await service.getTotalUnreadCount(22);

      expect(messageRepo.count).toHaveBeenCalledWith({
        where: {
          to_id: 22,
          read_at: IsNull(),
          deleted_to: false,
        },
      });
      expect(result).toBe(3);
    });
  });

  describe('COM-007 — Edit and delete ownership', () => {
    it('rejects editing a message not owned by the authenticated sender', async () => {
      messageRepo.findOne.mockResolvedValue(null);

      await expect(
        service.editMessage(100, 99, 'edited content'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(messageRepo.findOne).toHaveBeenCalledWith({
        where: {
          id: 100,
          from_id: 99,
          read_at: IsNull(),
        },
      });
    });

    it('rejects deleting a message not owned by the authenticated sender', async () => {
      messageRepo.findOne.mockResolvedValue(null);

      await expect(
        service.deleteSingleMessage(100, 99),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(messageRepo.findOne).toHaveBeenCalledWith({
        where: {
          id: 100,
          from_id: 99,
          read_at: IsNull(),
        },
      });
      expect(messageRepo.save).not.toHaveBeenCalled();
    });

    it('does not delete a message that is already read', async () => {
      messageRepo.findOne.mockResolvedValue(null);

      await expect(
        service.deleteSingleMessage(100, 11),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(messageRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('COM-008 — Message report access and duplicate protection', () => {
    it('rejects reporting a message unrelated to the authenticated user', async () => {
      messageRepo.findOne.mockResolvedValue(null);

      await expect(
        service.reportMessage(100, 99),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(userEventService.findReportEvent).not.toHaveBeenCalled();
      expect(userEventService.log).not.toHaveBeenCalled();
    });

    it('rejects a duplicate report by the same user', async () => {
      messageRepo.findOne.mockResolvedValue({
        id: 100,
        from_id: 11,
        to_id: 22,
      });
      userEventService.findReportEvent.mockResolvedValue({ id: 500 });

      await expect(
        service.reportMessage(100, 22),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(userEventService.log).not.toHaveBeenCalled();
    });
  });
});
