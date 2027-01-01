import { describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AiProductFeaturesService } from './ai-product-features.service';

function createHarness(options: {
  profiles?: Record<number, any>;
  blocked?: boolean;
  llmResponse?: string;
  llmError?: Error;
  messages?: any[];
} = {}) {
  const profiles = options.profiles ?? {
    1: { id: 1, nickname: 'من', city: 'تهران', hobbies_self: ['کتاب'], values_self: ['صداقت'] },
    2: { id: 2, nickname: 'کاربر دوم', city: 'تهران', hobbies_self: ['کتاب', 'سفر'], values_self: ['صداقت'] },
  };
  const users = {
    findOne: jest.fn(async ({ where }: any) => {
      const user = profiles[where.id];
      return user?.status === 'inactive' || !user ? null : user;
    }),
  };
  const query = {
    where: jest.fn((_sql: string, _params?: any) => query),
    andWhere: jest.fn((_sql: string, _params?: any) => query),
    orderBy: jest.fn((_field: string, _direction: string) => query),
    take: jest.fn((_count: number) => query),
    getMany: jest.fn(async () => options.messages ?? []),
  };
  const messages = { createQueryBuilder: jest.fn(() => query) };
  const openRouter = {
    askStrict: jest.fn(async (_request: { contextString: string }) => {
      if (options.llmError) throw options.llmError;
      return options.llmResponse ?? '{}';
    }),
  };
  const relations = {
    getEffectiveRelation: jest.fn(async () => ({ isBlocked: !!options.blocked })),
  };
  const service = new AiProductFeaturesService(
    users as any,
    messages as any,
    openRouter as any,
    relations as any,
  );
  return { service, users, messages, query, openRouter, relations };
}

describe('AiProductFeaturesService — AI-024 profile explanation', () => {
  it('uses the authenticated viewer for relation checks and returns only sourced highlights', async () => {
    const h = createHarness({
      llmResponse: JSON.stringify({
        summary: 'این پروفایل اطلاعاتی درباره شهر و علایق دارد.',
        highlights: [
          { claim: 'هر دو در تهران هستند.', source: 'city' },
          { claim: 'ادعای بدون منبع', source: 'unknown' },
          { claim: '   ', source: 'city' },
        ],
        limitations: ['این خلاصه ارزیابی شخصیت نیست.'],
      }),
    });

    const result = await h.service.explainProfile(10, 2);

    expect(h.relations.getEffectiveRelation).toHaveBeenCalledWith(10, 2);
    expect(h.users.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 2, status: 'active' },
    }));
    expect(result).toMatchObject({
      status: 'ready',
      summary: 'این پروفایل اطلاعاتی درباره شهر و علایق دارد.',
      evidence: [{ claim: 'هر دو در تهران هستند.', source: 'city' }],
    });
    expect(result.evidence).toHaveLength(1);
  });

  it('does not call the model when the profile contains no usable evidence', async () => {
    const h = createHarness({ profiles: { 2: { id: 2, status: 'active' } } });

    const result = await h.service.explainProfile(10, 2);

    expect(result.status).toBe('insufficient_data');
    expect(result.evidence).toEqual([]);
    expect(h.openRouter.askStrict).not.toHaveBeenCalled();
  });

  it('rejects invalid and self profile targets', async () => {
    const h = createHarness();

    await expect(h.service.explainProfile(10, 10)).rejects.toBeInstanceOf(BadRequestException);
    await expect(h.service.explainProfile(10, 0)).rejects.toBeInstanceOf(BadRequestException);
    expect(h.users.findOne).not.toHaveBeenCalled();
  });

  it('denies a blocked profile and does not invoke the model', async () => {
    const h = createHarness({ blocked: true });

    await expect(h.service.explainProfile(10, 2)).rejects.toBeInstanceOf(ForbiddenException);
    expect(h.openRouter.askStrict).not.toHaveBeenCalled();
  });

  it('returns not found for a non-active or missing profile', async () => {
    const h = createHarness({ profiles: {} });

    await expect(h.service.explainProfile(10, 2)).rejects.toBeInstanceOf(NotFoundException);
    expect(h.openRouter.askStrict).not.toHaveBeenCalled();
  });

  it('maps malformed or unavailable model output to a service-unavailable error', async () => {
    const h = createHarness({ llmResponse: 'not-json' });

    await expect(h.service.explainProfile(10, 2)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('AiProductFeaturesService — AI-026 compatibility explanation', () => {
  it('compares only fields present on both profiles and requires field-grounded evidence', async () => {
    const h = createHarness({
      llmResponse: JSON.stringify({
        similarities: [
          { claim: 'هر دو در تهران هستند.', source: 'city' },
          { claim: 'ادعای بدون منبع', source: 'religion' },
        ],
        differences: [],
        explanation: 'اطلاعات مشترک محدود است.',
        limitations: [],
      }),
    });

    const result = await h.service.explainCompatibility(1, 2);

    expect(result.status).toBe('ready');
    expect(result.similarities).toEqual([{ claim: 'هر دو در تهران هستند.', source: 'city' }]);
    expect(result).not.toHaveProperty('score');
    const promptData = JSON.parse(h.openRouter.askStrict.mock.calls[0][0].contextString);
    expect(promptData).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'city', mine: ['تهران'], theirs: ['تهران'] }),
      expect.objectContaining({ field: 'hobbies_self', mine: ['کتاب'], theirs: ['کتاب', 'سفر'] }),
    ]));
  });

  it('returns insufficient data and skips the model when there are no shared populated fields', async () => {
    const h = createHarness({
      profiles: {
        1: { id: 1, status: 'active' },
        2: { id: 2, status: 'active' },
      },
    });

    const result = await h.service.explainCompatibility(1, 2);

    expect(result.status).toBe('insufficient_data');
    expect(result.similarities).toEqual([]);
    expect(h.openRouter.askStrict).not.toHaveBeenCalled();
  });

  it('rejects compatibility analysis when either direction is blocked', async () => {
    const h = createHarness({ blocked: true });

    await expect(h.service.explainCompatibility(1, 2)).rejects.toBeInstanceOf(ForbiddenException);
    expect(h.openRouter.askStrict).not.toHaveBeenCalled();
  });

  it('does not return model-generated claims without an allowed source field', async () => {
    const h = createHarness({
      llmResponse: JSON.stringify({
        similarities: [{ claim: 'ادعای بی‌منبع', source: 'personality' }],
        differences: [],
        explanation: 'توضیح',
      }),
    });

    const result = await h.service.explainCompatibility(1, 2);

    expect(result.status).toBe('insufficient_data');
    expect(result.similarities).toEqual([]);
  });
});

describe('AiProductFeaturesService — AI-025 conversation summary', () => {
  it('queries only approved messages visible to the viewer, limits to 20, and restores chronological order', async () => {
    const recent = [
      { from_id: 2, content: 'جدیدترین پیام' },
      { from_id: 1, content: 'پیام قبلی' },
    ];
    const h = createHarness({
      messages: recent,
      llmResponse: JSON.stringify({
        summary: 'گفتگو درباره سفر بوده است.',
        openQuestion: 'چه زمانی سفر می‌کنید؟',
        nextTopics: ['برنامه سفر'],
        limitations: [],
      }),
    });

    const result = await h.service.summarizeConversation(1, 2);

    expect(h.relations.getEffectiveRelation).toHaveBeenCalledWith(1, 2);
    expect(h.messages.createQueryBuilder).toHaveBeenCalledWith('m');
    expect(h.query.where).toHaveBeenCalledWith(
      expect.stringContaining('m.deleted_from = false'),
      { viewerId: 1, targetId: 2 },
    );
    expect(h.query.where.mock.calls[0][0]).toContain('m.deleted_to = false');
    expect(h.query.andWhere).toHaveBeenCalledWith('m.moderationStatus = :status', { status: 'approved' });
    expect(h.query.orderBy).toHaveBeenCalledWith('m.created_at', 'DESC');
    expect(h.query.take).toHaveBeenCalledWith(20);
    expect(result.status).toBe('ready');
    const sentMessages = JSON.parse(h.openRouter.askStrict.mock.calls[0][0].contextString);
    expect(sentMessages).toEqual([
      { from: 'me', text: 'پیام قبلی' },
      { from: 'other', text: 'جدیدترین پیام' },
    ]);
  });

  it('does not call the model when there are no approved visible messages', async () => {
    const h = createHarness({ messages: [] });

    const result = await h.service.summarizeConversation(1, 2);

    expect(result.status).toBe('insufficient_data');
    expect(result.summary).toBeNull();
    expect(h.openRouter.askStrict).not.toHaveBeenCalled();
  });

  it('rejects invalid targets and blocked conversations before querying messages', async () => {
    const invalid = createHarness();
    await expect(invalid.service.summarizeConversation(1, 1)).rejects.toBeInstanceOf(BadRequestException);
    expect(invalid.messages.createQueryBuilder).not.toHaveBeenCalled();

    const blocked = createHarness({ blocked: true });
    await expect(blocked.service.summarizeConversation(1, 2)).rejects.toBeInstanceOf(ForbiddenException);
    expect(blocked.messages.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('maps model failures to service-unavailable without fabricating a summary', async () => {
    const h = createHarness({ llmError: new Error('provider unavailable'), messages: [{ from_id: 1, content: 'سلام' }] });

    await expect(h.service.summarizeConversation(1, 2)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('AiProductFeaturesService — AI-023 self profile analysis', () => {
  it('returns only evidence-grounded observations and optional suggestions for the authenticated profile', async () => {
    const h = createHarness({
      llmResponse: JSON.stringify({
        summary: 'معرفی شما درباره علایق و ارزش‌ها اطلاعات دارد.',
        evidence: [{ observation: 'به کتاب علاقه‌مند هستید.', source: 'hobbies_self' }, { observation: 'صداقت برای شما مهم است.', source: 'values_self' }, { observation: 'ادعای بدون منبع', source: 'religion' }],
        suggestions: [{ suggestion: 'یک نمونه واقعی از علاقه خود اضافه کنید.', source: 'hobbies_self' }, { suggestion: 'ادعای بی‌منبع', source: 'unknown' }],
        limitations: ['این تحلیل ارزیابی شخصیت نیست.'],
      }),
    });
    const result = await h.service.analyzeOwnProfile(1);
    expect(result.status).toBe('ready');
    expect(result.uncertainty).toBe('qualitative_not_calibrated');
    expect(result.evidence).toHaveLength(2);
    expect(result.suggestions).toEqual([{ suggestion: 'یک نمونه واقعی از علاقه خود اضافه کنید.', source: 'hobbies_self' }]);
    expect(h.openRouter.askStrict).toHaveBeenCalledTimes(1);
  });

  it('does not call the model when own-profile evidence is insufficient', async () => {
    const h = createHarness({ profiles: { 1: { id: 1, status: 'active', nickname: 'من' } } });
    const result = await h.service.analyzeOwnProfile(1);
    expect(result.status).toBe('insufficient_data');
    expect(h.openRouter.askStrict).not.toHaveBeenCalled();
  });

  it('does not invent a result when the provider fails', async () => {
    const h = createHarness({ llmError: new Error('provider unavailable') });
    await expect(h.service.analyzeOwnProfile(1)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
describe('AiProductFeaturesService — AI-027 profile completeness guidance', () => {
  it('returns optional guidance using only non-sensitive profile sections', async () => {
    const h = createHarness({
      profiles: { 1: { id: 1, status: 'active', aboutme: 'معرفی من', hobbies_self: [], values_self: ['صداقت'], partner_about: '' } },
    });
    const result = await h.service.getProfileCompletenessGuidance(1);
    expect(result.status).toBe('optional_gaps');
    expect(result.completedSections).toEqual(['معرفی کوتاه', 'ارزش‌ها']);
    expect(result.optionalSuggestions.map((item: any) => item.field)).toEqual(['hobbies_self', 'partner_about']);
    expect(result.note).toContain('هیچ بخش خصوصی یا حساس');
    expect(h.openRouter.askStrict).not.toHaveBeenCalled();
  });

  it('does not penalize empty private or sensitive fields because they are outside the rubric', async () => {
    const h = createHarness({ profiles: { 1: { id: 1, status: 'active', aboutme: 'معرفی', hobbies_self: ['کتاب'], values_self: ['صداقت'], partner_about: 'رابطه محترمانه' } } });
    const result = await h.service.getProfileCompletenessGuidance(1);
    expect(result.status).toBe('complete');
    expect(result.optionalSuggestions).toEqual([]);
  });
});