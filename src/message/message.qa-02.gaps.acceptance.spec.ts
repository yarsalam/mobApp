import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { MessageService } from './message.service';

describe('QA-02 — Message acceptance gaps COM-001 / COM-004', () => {
  let service: MessageService;
  let messageRepo: any;
  let userRepo: any;
  let relationStatus: any;
  let moderationService: any;
  let paywallDecisionService: any;
  let chatGateway: any;
  let notificationService: any;
  let userEventService: any;
  let personalityService: any;

  const allowedModeration = {
    action: 'allow',
    severity: 'low',
    flags: [],
  };

  const makeQueryBuilder = () => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn(async () => []),
  });

  beforeEach(() => {
    messageRepo = {
      create: jest.fn((payload: any) => payload),
      save: jest.fn(async (payload: any) => ({ id: 700, ...payload })),
      find: jest.fn(async () => []),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    userRepo = {
      findOne: jest.fn(async ({ where }: any) => ({
        id: where.id,
        status: 'active',
      })),
    };

    relationStatus = {
      getEffectiveRelation: jest.fn(async () => ({ isBlocked: false })),
    };

    moderationService = {
      moderateMessage: jest.fn(async () => allowedModeration),
    };

    paywallDecisionService = {
      checkAndConsume: jest.fn(async () => ({ reason: 'vip' })),
    };

    chatGateway = {
      emitNewMessage: jest.fn(),
    };

    notificationService = {
      createNotification: jest.fn(async () => ({ id: 800 })),
    };

    userEventService = {
      log: jest.fn(async () => undefined),
    };

    personalityService = {
      updateFromMessages: jest.fn(async () => undefined),
    };

    service = Object.create(MessageService.prototype);
    Object.assign(service as any, {
      messageRepo,
      userRepo,
      relationStatus,
      moderationService,
      paywallDecisionService,
      chatGateway,
      notificationService,
      userEventService,
      personalityService,
    });
  });

  describe('COM-001 — Send message', () => {
    it('persists an allowed message and triggers recipient notification and chat delivery', async () => {
      const result = await service.sendMessage(11, {
        to_id: 22,
        content: 'hello',
        operationId: 'send-operation-1',
      } as any);

      expect(moderationService.moderateMessage).toHaveBeenCalledWith(
        'hello',
        11,
        22,
        undefined,
        false,
        'send-operation-1',
        'commit',
      );

      expect(messageRepo.save).toHaveBeenCalledTimes(1);
      expect(messageRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          from_id: 11,
          to_id: 22,
          content: 'hello',
          is_free: true,
        }),
      );

      expect(chatGateway.emitNewMessage).toHaveBeenCalledWith(
        'chat_11_22',
        expect.objectContaining({ id: 700 }),
      );

      expect(notificationService.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: 22,
          related_id: 700,
        }),
      );

      expect(userEventService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 11,
          targetUserId: 22,
        }),
      );

      expect(result.id).toBe(700);
    });

    it('forwards the same operationId to moderation when editing a message', async () => {
      messageRepo.findOne.mockResolvedValue({
        id: 700,
        from_id: 11,
        to_id: 22,
        read_at: null,
        content: 'original message',
        moderationStatus: 'approved',
      });

      await service.editMessage(
        700,
        11,
        'edited message',
        true,
        'edit-operation-1',
      );

      expect(moderationService.moderateMessage).toHaveBeenCalledWith(
        'edited message',
        11,
        22,
        undefined,
        true,
        'edit-operation-1',
        'commit',
      );

      expect(messageRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 700,
          content: 'edited message',
        }),
      );
    });

    it('derives sender identity from the authenticated service argument, not DTO data', async () => {
      await service.sendMessage(11, {
        to_id: 22,
        content: 'hello',
        from_id: 99,
      } as any);

      expect(messageRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          from_id: 11,
          to_id: 22,
        }),
      );
    });

    it('rejects sending when the effective relation is blocked', async () => {
      relationStatus.getEffectiveRelation.mockResolvedValue({
        isBlocked: true,
      });

      await expect(
        service.sendMessage(11, { to_id: 22, content: 'hello' }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(moderationService.moderateMessage).not.toHaveBeenCalled();
      expect(messageRepo.save).not.toHaveBeenCalled();
    });

    it('rejects sending when the receiver is inactive', async () => {
      userRepo.findOne.mockImplementation(async ({ where }: any) => ({
        id: where.id,
        status: where.id === 22 ? 'suspended' : 'active',
      }));

      await expect(
        service.sendMessage(11, { to_id: 22, content: 'hello' }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(messageRepo.save).not.toHaveBeenCalled();
    });

    it('fails closed when moderation is pending or unavailable', async () => {
      moderationService.moderateMessage.mockResolvedValue({
        action: 'pending',
        severity: 'unknown',
        flags: ['moderation_unavailable'],
      });

      await expect(
        service.sendMessage(11, { to_id: 22, content: 'hello' }),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);

      expect(paywallDecisionService.checkAndConsume).not.toHaveBeenCalled();
      expect(messageRepo.save).not.toHaveBeenCalled();
      expect(chatGateway.emitNewMessage).not.toHaveBeenCalled();
    });

    it('requires explicit confirmation for medium severity content', async () => {
      moderationService.moderateMessage.mockResolvedValue({
        action: 'allow',
        severity: 'medium',
        flags: [],
        warning: 'Review this message',
      });

      await expect(
        service.sendMessage(11, { to_id: 22, content: 'hello' }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(messageRepo.save).not.toHaveBeenCalled();
    });

    it('does not persist content blocked by moderation', async () => {
      moderationService.moderateMessage.mockResolvedValue({
        action: 'block',
        severity: 'high',
        flags: [],
      });

      await expect(
        service.sendMessage(11, { to_id: 22, content: 'blocked content' }),
      ).rejects.toThrow();

      expect(paywallDecisionService.checkAndConsume).not.toHaveBeenCalled();
      expect(messageRepo.save).not.toHaveBeenCalled();
    });

    it('persists the approved moderation state for an allowed message', async () => {
      await service.sendMessage(11, {
        to_id: 22,
        content: 'safe message',
      });

      expect(messageRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          moderationStatus: 'approved',
        }),
      );
    });

    it('persists medium severity as flagged after explicit user confirmation', async () => {
      moderationService.moderateMessage.mockResolvedValue({
        action: 'allow',
        severity: 'medium',
        flags: [],
        warning: 'Review this message',
      });

      await service.sendMessage(11, {
        to_id: 22,
        content: 'confirmed medium message',
        acceptModerationWarning: true,
      });

      expect(messageRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          moderationStatus: 'flagged',
        }),
      );
    });
  });

  describe('COM-004 — Conversation query assertion correction', () => {
    it('includes both participant directions and the correct deletion filters', async () => {
      const qb = makeQueryBuilder();
      messageRepo.createQueryBuilder.mockReturnValue(qb);

      await service.getConversation(11, 22);

      const rawWhere = qb.where.mock.calls[0][0] as string;
      const normalizedWhere = rawWhere.replace(/\s+/g, ' ').trim();

      expect(normalizedWhere).toContain(
        'm.from_id = :userId AND m.to_id = :targetId AND m.deleted_from = false',
      );

      expect(normalizedWhere).toContain(
        'm.from_id = :targetId AND m.to_id = :userId AND m.deleted_to = false',
      );

      expect(qb.where).toHaveBeenCalledWith(
        expect.any(String),
        { userId: 11, targetId: 22 },
      );
    });
  });
});
