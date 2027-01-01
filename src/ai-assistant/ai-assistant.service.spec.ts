import { describe, expect, it, jest } from '@jest/globals';
import { AiAssistantService } from './ai-assistant.service';

function createHarness(llmResponse?: string, llmError?: Error) {
  const problems = [
    {
      category: 'profile',
      severity: 'medium',
      description: 'پروفایل نیاز به تکمیل دارد',
      reason: 'اطلاعات کافی نیست',
      solution: 'اطلاعات پروفایل را تکمیل کنید',
      impact: 'بهبود کیفیت پروفایل',
    },
  ];

  const phase = {
    phase: 'warm',
    score: 12,
    nextPhaseThreshold: 15,
  };

  const context = {
    personalityGuidance: {
      enabled: false,
      sources: [],
      note: null,
    },
  };

  const guidance = {
    message: 'پیام اولیه راهنما',
    action: {
      type: 'navigate',
      target: 'profile/edit',
    },
  };

  const plan = {
    userId: 7,
    currentPhase: 'warm',
    targetPhase: 'hot',
    estimatedTimeToNextPhase: 'نامشخص',
    steps: [
      {
        order: 1,
        action: 'اقدام اولیه',
        guidanceId: 'guidance-7-0',
        expectedImpact: 'بهبود کیفیت پروفایل',
      },
    ],
  };

  const problemDetector = {
    detectProblems: jest.fn(async () => problems),
  };

  const phaseOptimizer = {
    getPhaseMetrics: jest.fn(async () => phase),
    createOptimizationPlanWithData: jest.fn(async () => plan),
  };

  const userContextService = {
    build: jest.fn(async () => context),
    toPromptString: jest.fn(() => 'verified user context'),
  };

  const guidanceGenerator = {
    getNextGuidanceWithData: jest.fn(async () => guidance),
  };

  const openRouter = {
    askStrictWithMetadata: jest.fn(async () => {
      if (llmError) throw llmError;
      return {
        content: llmResponse ?? '',
        provider: 'Cloudflare Workers AI',
        modelVersion: 'Cloudflare Workers AI:@cf/meta/llama-3.1-8b-instruct',
      };
    }),
  };

  const service = new AiAssistantService(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    problemDetector as any,
    guidanceGenerator as any,
    phaseOptimizer as any,
    userContextService as any,
    openRouter as any,
    {} as any,
    {} as any,
    {} as any,
  );

  return {
    service,
    problems,
    guidance,
    plan,
    openRouter,
    userContextService,
  };
}

describe('AiAssistantService getAdvice', () => {
  it('returns personalized model output and preserves action target', async () => {
    const response = JSON.stringify({
      problems: [
        {
          description: 'تکمیل اطلاعات پروفایل می‌تواند به معرفی بهتر شما کمک کند.',
          impact: 'نمایش کامل‌تر اطلاعات به دیگران',
        },
      ],
      guidanceMessage: 'ابتدا بخش‌های ناقص پروفایل خود را تکمیل کنید.',
      planActions: ['اطلاعات اصلی پروفایل را بازبینی و تکمیل کنید.'],
    });

    const h = createHarness(response);
    const result = await h.service.getAdvice(7);

    expect(result.generationStatus).toBe('personalized');
    expect(result.modelVersion).toContain('Cloudflare Workers AI:');
    expect(result.topProblems[0].description).toContain('تکمیل اطلاعات');
    expect(result.nextGuidance).not.toBeNull();
    expect(result.nextGuidance?.message).toContain('ابتدا بخش‌های ناقص');
    expect(result.nextGuidance?.action.target).toBe('profile/edit');
    expect(result.optimizationPlan.steps[0].action).toContain('بازبینی');
    expect(result.optimizationPlan.estimatedTimeToNextPhase).toContain(
      'قابل پیش‌بینی نیست',
    );
    expect(h.openRouter.askStrictWithMetadata).toHaveBeenCalledTimes(1);
    expect(result.outputId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(result.modelVersion).toBe(
      'Cloudflare Workers AI:@cf/meta/llama-3.1-8b-instruct',
    );
    expect(h.userContextService.toPromptString).toHaveBeenCalled();
  });

  it('marks generation unavailable when strict model generation fails', async () => {
    const h = createHarness(undefined, new Error('all providers unavailable'));
    const result = await h.service.getAdvice(7);

    expect(result.generationStatus).toBe('unavailable');
    expect(result).not.toHaveProperty('outputId');
    expect(result).not.toHaveProperty('modelVersion');
    expect(result.topProblems).toEqual(h.problems);
    expect(result.nextGuidance).not.toBeNull();
    expect(result.nextGuidance?.message).toContain(
      'تولید مشاوره شخصی‌سازی‌شده در دسترس نیست',
    );
    expect(result.nextGuidance?.action.target).toBe('profile/edit');
    expect(result.optimizationPlan.steps[0].action).toBe('اقدام اولیه');
    expect(result.optimizationPlan.estimatedTimeToNextPhase).toContain(
      'قابل پیش‌بینی نیست',
    );
  });
});


describe('AiAssistantService retryMessage', () => {
  const createRetryHarness = (options: {
    conversation?: any;
    llmError?: Error;
    llmResponse?: string;
  } = {}) => {
    const conversation = options.conversation ?? {
      id: 12,
      user: { id: 7 },
      messages: [
        { id: 101, sender: 'user', content: 'پیام قبلی' },
        { id: 102, sender: 'assistant', content: 'پاسخ قبلی' },
        { id: 345, sender: 'user', content: 'پیام اصلی برای retry' },
      ],
    };

    const convRepo = {
      findOne: jest.fn(async () => conversation),
    };

    const msgRepo = {
      create: jest.fn((value: any) => value),
      save: jest.fn(async (value: any) => ({ ...value, id: 999 })),
    };

    const userContextService = {
      build: jest.fn(async () => ({ verified: true })),
      toPromptString: jest.fn(() => 'verified context'),
    };

    const openRouter = {
      ask: jest.fn(async () => {
        if (options.llmError) throw options.llmError;
        return options.llmResponse ?? 'پاسخ تولیدشده';
      }),
    };

    const userEventService = {
      log: jest.fn(async () => undefined),
    };

    const service = new AiAssistantService(
      convRepo as any,
      msgRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      userContextService as any,
      openRouter as any,
      userEventService as any,
      {} as any,
      {} as any,
    );

    return {
      service,
      conversation,
      convRepo,
      msgRepo,
      userContextService,
      openRouter,
      userEventService,
    };
  };

  it('reuses the latest persisted user message without creating a duplicate', async () => {
    const h = createRetryHarness({ llmResponse: 'پاسخ مجدد' });

    const result = await h.service.retryMessage(12, 7, 345);

    expect(result.message).toBe('پاسخ مجدد');
    expect(result.usedLLM).toBe(true);

    expect(h.msgRepo.create).toHaveBeenCalledTimes(1);
    expect(h.msgRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sender: 'assistant',
        content: 'پاسخ مجدد',
      }),
    );

    expect(h.openRouter.ask).toHaveBeenCalledWith(
      expect.objectContaining({
        userMessage: 'پیام اصلی برای retry',
        conversationHistory: [
          { role: 'user', content: 'پیام قبلی' },
          { role: 'assistant', content: 'پاسخ قبلی' },
        ],
      }),
    );
  });

  it('rejects retry when the requested message is not the latest unanswered user message', async () => {
    const h = createRetryHarness({
      conversation: {
        id: 12,
        user: { id: 7 },
        messages: [
          { id: 345, sender: 'user', content: 'پیام اصلی' },
          { id: 346, sender: 'assistant', content: 'پاسخ موجود' },
        ],
      },
    });

    await expect(
      h.service.retryMessage(12, 7, 345),
    ).rejects.toMatchObject({
      status: 400,
    });

    expect(h.openRouter.ask).not.toHaveBeenCalled();
    expect(h.msgRepo.create).not.toHaveBeenCalled();
  });

  it('returns structured 503 metadata while preserving the original user message', async () => {
    const { ServiceUnavailableException } = await import('@nestjs/common');
    const h = createRetryHarness({
      llmError: new ServiceUnavailableException('provider unavailable'),
    });

    let thrown: any;
    try {
      await h.service.retryMessage(12, 7, 345);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ServiceUnavailableException);
    expect(thrown.getResponse()).toMatchObject({
      code: 'ASSISTANT_GENERATION_UNAVAILABLE',
      conversationId: 12,
      userMessageId: 345,
      messagePersisted: true,
    });

    // No new user or assistant message is created on generation failure.
    expect(h.msgRepo.create).not.toHaveBeenCalled();
    expect(h.msgRepo.save).not.toHaveBeenCalled();
  });
});


describe('AiAssistantService rewriteMessage', () => {
  const createRewriteHarness = (checks: any[] = []) => {
    const userRepo = {
      findOne: jest.fn(async () => ({ id: 9, status: 'active' })),
    };
    const relationStatus = {
      getEffectiveRelation: jest.fn(async () => ({ isBlocked: false })),
    };
    const moderation = {
      moderateMessage: jest.fn(async () =>
        checks.length ? checks.shift() : {
          severity: 'low',
          action: 'allow',
          warning: undefined,
        },
      ),
    };
    const openRouter = {
      ask: jest.fn(async () => 'متن بازنویسی‌شده'),
    };
    const service = new AiAssistantService(
      {} as any,
      {} as any,
      userRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      openRouter as any,
      {} as any,
      relationStatus as any,
      moderation as any,
    );
    return { service, userRepo, relationStatus, moderation, openRouter };
  };

  it('returns a draft after both source and rewritten text pass preview moderation', async () => {
    const h = createRewriteHarness();
    const result = await h.service.rewriteMessage(7, 9, 'سلام، حالت چطوره؟');

    expect(result).toMatchObject({
      draft: 'متن بازنویسی‌شده',
      draftOnly: true,
      moderation: { severity: 'low' },
    });
    expect(h.moderation.moderateMessage).toHaveBeenCalledTimes(2);
    expect(h.openRouter.ask).toHaveBeenCalledWith(
      expect.objectContaining({
        userMessage: expect.stringContaining('سلام، حالت چطوره؟'),
        systemPrompt: null,
        contextString: '',
        maxTokens: 220,
      }),
    );
    expect(h.moderation.moderateMessage).toHaveBeenNthCalledWith(
      1, 'سلام، حالت چطوره؟', 7, 9, undefined, false, undefined, 'preview',
    );
    expect(h.moderation.moderateMessage).toHaveBeenNthCalledWith(
      2, 'متن بازنویسی‌شده', 7, 9, undefined, false, undefined, 'preview',
    );
  });

  it('does not send unsafe source text to the model', async () => {
    const h = createRewriteHarness([
      { severity: 'high', action: 'block' },
    ]);

    await expect(
      h.service.rewriteMessage(7, 9, 'متن نامناسب'),
    ).rejects.toMatchObject({ status: 403 });
    expect(h.openRouter.ask).not.toHaveBeenCalled();
  });

  it('does not return a rewritten draft when the result is high severity', async () => {
    const h = createRewriteHarness([
      { severity: 'low', action: 'allow' },
      { severity: 'critical', action: 'block' },
    ]);

    await expect(
      h.service.rewriteMessage(7, 9, 'متن اولیه'),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('rejects blocked conversations before calling the model', async () => {
    const h = createRewriteHarness();
    h.relationStatus.getEffectiveRelation.mockResolvedValue({ isBlocked: true } as any);

    await expect(
      h.service.rewriteMessage(7, 9, 'متن اولیه'),
    ).rejects.toMatchObject({ status: 403 });
    expect(h.openRouter.ask).not.toHaveBeenCalled();
  });
});
