import { TicketService } from './ticket.service';
import { TicketStatus } from '../entities/ticket.entity';
import { MessageType } from '../entities/ticket-message.entity';
import { TicketEventType } from '../entities/ticket-event.entity';

describe('TicketService dashboard statistics', () => {
  const createService = (avgHours: string | null) => {
    const queryBuilder = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue(
        avgHours === null ? null : { avgHours },
      ),
    };
    const ticketRepo = {
      count: jest
        .fn()
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    const service = new TicketService(
      ticketRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    return { service, queryBuilder };
  };

  it('uses MySQL TIMESTAMPDIFF and returns the average in hours', async () => {
    const { service, queryBuilder } = createService('2.56');

    await expect(service.getDashboardStats()).resolves.toEqual({
      open: 4,
      inProgress: 2,
      resolved: 3,
      slaBreached: 1,
      avgResolutionHours: '2.6',
    });

    expect(queryBuilder.select).toHaveBeenCalledWith(
      'AVG(TIMESTAMPDIFF(SECOND, t.createdAt, t.resolvedAt) / 3600)',
      'avgHours',
    );
    expect(queryBuilder.where).toHaveBeenCalledWith(
      't.resolvedAt IS NOT NULL',
    );
  });

  it('keeps the average null when there are no resolved tickets', async () => {
    const { service } = createService(null);

    await expect(service.getDashboardStats()).resolves.toMatchObject({
      avgResolutionHours: null,
    });
  });
});


describe('TicketService admin message and re-analysis', () => {
  const createAdminService = () => {
    const ticket = {
      id: 42,
      status: TicketStatus.OPEN,
      firstResponseAt: null,
      user: { id: 17 },
    };

    const savedMessage = {
      id: 91,
      ticket,
      sender: null,
      type: MessageType.SUPPORT,
      content: 'پاسخ ادمین',
      createdAt: new Date('2027-01-01T10:00:00Z'),
    };

    const ticketRepo = {
      findOne: jest.fn().mockResolvedValue(ticket),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const messageRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue(savedMessage),
      findOne: jest.fn(),
    };
    const eventRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const aiQueue = {
      add: jest.fn().mockResolvedValue({ id: 'job-1' }),
    };

    const service = new TicketService(
      ticketRepo as any,
      messageRepo as any,
      {} as any,
      eventRepo as any,
      aiQueue as any,
      {} as any,
    );

    return {
      service, ticket, savedMessage, ticketRepo,
      messageRepo, eventRepo, aiQueue,
    };
  };

  it('saves an admin reply without a fabricated sender and records the first response', async () => {
    const {
      service, savedMessage, messageRepo, ticketRepo, eventRepo,
    } = createAdminService();

    await expect(
      service.addAgentMessage(42, '  پاسخ ادمین  '),
    ).resolves.toBe(savedMessage);

    expect(messageRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sender: null,
        type: MessageType.SUPPORT,
        content: 'پاسخ ادمین',
      }),
    );
    expect(ticketRepo.update).toHaveBeenCalledWith(42, {
      firstResponseAt: savedMessage.createdAt,
    });
    expect(eventRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ticketId: 42,
        type: TicketEventType.AGENT_REPLIED,
        actorId: null,
        meta: { messageId: 91, source: 'admin_api' },
      }),
    );
  });

  it('queues re-analysis using the latest real user message', async () => {
    const {
      service, messageRepo, aiQueue,
    } = createAdminService();

    messageRepo.findOne.mockResolvedValue({
      id: 93,
      content: 'آخرین پیام واقعی کاربر',
    });

    await expect(
      service.reAnalyzeLatestUserMessage(42),
    ).resolves.toEqual({
      queued: true,
      ticketId: 42,
      messageId: 93,
    });

    expect(aiQueue.add).toHaveBeenCalledWith(
      'analyze-ticket',
      expect.objectContaining({
        ticketId: 42,
        content: 'آخرین پیام واقعی کاربر',
        userId: 17,
        messageId: 93,
        isUpdate: true,
        reAnalyze: true,
      }),
      expect.objectContaining({
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      }),
    );
    expect(messageRepo.save).not.toHaveBeenCalled();
  });

  it('rejects re-analysis for closed tickets', async () => {
    const { service, ticket, aiQueue } = createAdminService();
    ticket.status = TicketStatus.CLOSED;

    await expect(
      service.reAnalyzeLatestUserMessage(42),
    ).rejects.toThrow('Closed tickets cannot be re-analyzed');

    expect(aiQueue.add).not.toHaveBeenCalled();
  });

  it('rejects re-analysis when no user message exists', async () => {
    const { service, messageRepo, aiQueue } = createAdminService();
    messageRepo.findOne.mockResolvedValue(null);

    await expect(
      service.reAnalyzeLatestUserMessage(42),
    ).rejects.toThrow('No user message is available for analysis');

    expect(aiQueue.add).not.toHaveBeenCalled();
  });
});
