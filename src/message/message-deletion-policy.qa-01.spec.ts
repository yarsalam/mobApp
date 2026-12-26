import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { MessageService } from './message.service';

describe('QA-01 — Message deletion visibility policy', () => {
  let service: MessageService;
  let messageRepo: any;
  let userEventService: any;

  beforeEach(() => {
    messageRepo = {
      findOneBy: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(async (value: any) => value),
      update: jest.fn(async () => ({ affected: 1 })),
    };

    userEventService = {
      log: jest.fn(async () => undefined),
    };

    service = Object.create(MessageService.prototype);
    (service as any).messageRepo = messageRepo;
    (service as any).userEventService = userEventService;
  });

  it('recipient deletion hides an incoming message only from recipient', async () => {
    const message = {
      id: 101,
      from_id: 11,
      to_id: 22,
      deleted_from: false,
      deleted_to: false,
    };
    messageRepo.findOneBy.mockResolvedValue(message);

    await service.deleteFromInbox(101, 22);

    expect(message.deleted_to).toBe(true);
    expect(message.deleted_from).toBe(false);
    expect(messageRepo.save).toHaveBeenCalledWith(message);
  });

  it('sender deletion hides an outgoing message from both users', async () => {
    const message = {
      id: 102,
      from_id: 11,
      to_id: 22,
      deleted_from: false,
      deleted_to: false,
    };
    messageRepo.findOneBy.mockResolvedValue(message);

    await service.deleteFromSent(102, 11);

    expect(message.deleted_from).toBe(true);
    expect(message.deleted_to).toBe(true);
    expect(messageRepo.save).toHaveBeenCalledWith(message);
  });

  it('delete conversation applies recipient and sender visibility independently', async () => {
    await service.deleteConversation(22, 11);

    expect(messageRepo.update).toHaveBeenNthCalledWith(
      1,
      { to_id: 22, from_id: 11, deleted_to: false },
      { deleted_to: true },
    );
    expect(messageRepo.update).toHaveBeenNthCalledWith(
      2,
      { from_id: 22, to_id: 11, deleted_from: false },
      { deleted_from: true, deleted_to: true },
    );
  });

  it('delete all messages applies the same per-direction policy', async () => {
    await service.deleteAllMessages(22);

    expect(messageRepo.update).toHaveBeenNthCalledWith(
      1,
      { to_id: 22, deleted_to: false },
      { deleted_to: true },
    );
    expect(messageRepo.update).toHaveBeenNthCalledWith(
      2,
      { from_id: 22, deleted_from: false },
      { deleted_from: true, deleted_to: true },
    );
  });

  it('sender can delete a read message and it becomes hidden from both users', async () => {
    const message = {
      id: 103,
      from_id: 11,
      to_id: 22,
      read_at: new Date('2026-12-01T10:00:00Z'),
      deleted_from: false,
      deleted_to: false,
    };
    messageRepo.findOne.mockResolvedValue(message);

    const result = await service.deleteSingleMessage(103, 11);

    expect(messageRepo.findOne).toHaveBeenCalledWith({
      where: { id: 103, from_id: 11 },
    });
    expect(message.deleted_from).toBe(true);
    expect(message.deleted_to).toBe(true);
    expect(messageRepo.save).toHaveBeenCalledWith(message);
    expect(result).toEqual({ success: true, messageId: 103 });
  });

  it('does not physically delete message records', async () => {
    await service.deleteAllMessages(22);
    await service.deleteConversation(22, 11);

    expect(messageRepo.delete).toBeUndefined();
    expect(messageRepo.remove).toBeUndefined();
  });
});
