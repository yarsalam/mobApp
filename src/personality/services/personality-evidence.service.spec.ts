import { describe, expect, it, jest } from '@jest/globals';
import { PersonalityEvidenceService } from './personality-evidence.service';
import { MessageType } from '../../ai-support/entities/ticket-message.entity';
import { TicketCategory } from '../../ai-support/entities/ticket.entity';

const builder = (rows: any[]) => {
  const query: any = {
    where: jest.fn(() => query),
    andWhere: jest.fn(() => query),
    innerJoin: jest.fn(() => query),
    orderBy: jest.fn(() => query),
    take: jest.fn(() => query),
    getMany: jest.fn(async () => rows),
  };
  return query;
};

describe('PersonalityEvidenceService source coverage and provenance', () => {
  it('collects only user-authored permitted sources and preserves source timestamps', async () => {
    const profileDate = new Date('2026-12-01T10:00:00.000Z');
    const messageDate = new Date('2026-12-02T10:00:00.000Z');
    const ticketDate = new Date('2026-12-03T10:00:00.000Z');
    const promptDate = new Date('2026-12-04T10:00:00.000Z');

    const userRepo = {
      findOne: jest.fn(async () => ({
        id: 7,
        aboutme: 'من به یادگیری، همکاری و تجربه‌های تازه علاقه دارم.',
        hobbies_self: ['مطالعه کتاب و یادگیری زبان‌های جدید'],
        values_self: ['صداقت، احترام و مسئولیت‌پذیری برای من مهم است.'],
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        updatedAt: profileDate,
      })),
    };
    const messageQuery = builder([
      {
        id: 11,
        content: 'در کار گروهی تلاش می‌کنم مسئولیت خودم را کامل انجام بدهم.',
        created_at: messageDate,
      },
      {
        id: 12,
        content: 'برای هماهنگی با من test@example.com یا https://example.com تماس بگیرید.',
        created_at: messageDate,
      },
    ]);
    const ticketQuery = builder([
      {
        id: 21,
        title: 'درخواست راهنمایی فنی',
        description: 'برای حل مسئله تلاش کردم و از همکاری تیمی استقبال می‌کنم.',
        category: TicketCategory.TECHNICAL,
        createdAt: ticketDate,
      },
    ]);
    const ticketMessageQuery = builder([
      {
        id: 22,
        content: 'من مراحل را بررسی کردم و نتیجه را مستند می‌کنم.',
        createdAt: ticketDate,
      },
    ]);
    const assistantQuery = builder([
      {
        id: 31,
        content: 'می‌خواهم درباره روش‌های بهتر حل تعارض و گفت‌وگو یاد بگیرم.',
        createdAt: promptDate,
      },
    ]);

    const service = new PersonalityEvidenceService(
      userRepo as any,
      {createQueryBuilder: jest.fn(() => messageQuery)} as any,
      {createQueryBuilder: jest.fn(() => ticketQuery)} as any,
      {createQueryBuilder: jest.fn(() => ticketMessageQuery)} as any,
      {createQueryBuilder: jest.fn(() => assistantQuery)} as any,
    );

    const result = await service.collect(7, [
      'profile',
      'messages',
      'support_tickets',
      'assistant_prompts',
    ]);

    expect(result.map((item) => item.sourceType)).toEqual(
      expect.arrayContaining([
        'self_introduction',
        'profile_hobby',
        'profile_value',
        'chat_message',
        'support_ticket_description',
        'support_ticket_message',
        'assistant_prompt',
      ]),
    );
    expect(result.find((item) => item.sourceId === 'user:7:aboutme')).toMatchObject({
      sourceTimeKind: 'updated_at',
      sourceCreatedAt: profileDate.toISOString(),
    });
    expect(result.find((item) => item.sourceId === 'message:11')).toMatchObject({
      sourceTimeKind: 'created_at',
      sourceCreatedAt: messageDate.toISOString(),
    });
    expect(result.find((item) => item.sourceId === 'support-ticket:21')).toMatchObject({
      sourceTimeKind: 'created_at',
      sourceCreatedAt: ticketDate.toISOString(),
    });
    expect(result.find((item) => item.sourceId === 'assistant-message:31')).toMatchObject({
      sourceTimeKind: 'created_at',
      sourceCreatedAt: promptDate.toISOString(),
    });
    expect(result.find((item) => item.sourceId === 'message:12')?.text).toContain(
      '[ایمیل حذف شد]',
    );
    expect(result.find((item) => item.sourceId === 'message:12')?.text).toContain(
      '[پیوند حذف شد]',
    );
    expect(result.every((item) => item.extractedAt && item.text.length >= 12)).toBe(true);
    expect(ticketQuery.andWhere).toHaveBeenCalledWith(
      'ticket.category NOT IN (:...excluded)',
      {excluded: [TicketCategory.REPORT, TicketCategory.BILLING]},
    );
    expect(ticketMessageQuery.andWhere).toHaveBeenCalledWith(
      'ticketMessage.type = :type',
      {type: MessageType.USER},
    );
    expect(ticketMessageQuery.andWhere).toHaveBeenCalledWith(
      'ticketMessage.isAIGenerated = false',
    );
    expect(assistantQuery.andWhere).toHaveBeenCalledWith(
      'assistantMessage.sender = :sender',
      {sender: 'user'},
    );
  });

  it('does not query any source that was not explicitly selected', async () => {
    const userRepo = {
      findOne: jest.fn(async () => ({
        id: 8,
        aboutme: 'متن معرفی کافی برای بررسی منبع پروفایل کاربر.',
        hobbies_self: [],
        values_self: [],
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-01T10:00:00.000Z'),
      })),
    };
    const messageRepo = {createQueryBuilder: jest.fn()};
    const ticketRepo = {createQueryBuilder: jest.fn()};
    const ticketMessageRepo = {createQueryBuilder: jest.fn()};
    const assistantRepo = {createQueryBuilder: jest.fn()};
    const service = new PersonalityEvidenceService(
      userRepo as any,
      messageRepo as any,
      ticketRepo as any,
      ticketMessageRepo as any,
      assistantRepo as any,
    );

    const result = await service.collect(8, ['profile']);

    expect(result.length).toBeGreaterThan(0);
    expect(result.every((item) => item.sourceType.startsWith('self_introduction') ||
      item.sourceType.startsWith('profile_'))).toBe(true);
    expect(messageRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(ticketRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(ticketMessageRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(assistantRepo.createQueryBuilder).not.toHaveBeenCalled();
  });
});
