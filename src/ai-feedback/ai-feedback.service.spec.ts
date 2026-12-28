import { AiFeedbackService } from './ai-feedback.service';

describe('AiFeedbackService', () => {
  it('updates the same output feedback on retries and reuses stable queue job IDs', async () => {
    const saved = {
      id: 91,
      userId: 7,
      feature: 'assistant',
      outputId: 'advice-output-91',
      modelVersion: 'assistant-advice-v1',
      value: { score: 1 },
    };
    const repo = {
      findOne: jest.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(saved),
      create: jest.fn((value) => ({ ...value })),
      save: jest.fn().mockResolvedValue(saved),
    };
    const feedbackQueue = { add: jest.fn().mockResolvedValue({}) };
    const conversionQueue = { add: jest.fn().mockResolvedValue({}) };
    const userEventService = { log: jest.fn().mockResolvedValue(undefined) };
    const analytics = { analyzeConversion: jest.fn() };

    const service = new AiFeedbackService(
      repo as any,
      userEventService as any,
      analytics as any,
      feedbackQueue as any,
      conversionQueue as any,
    );

    const dto = {
      userId: 7,
      feature: 'assistant',
      outputId: 'advice-output-91',
      modelVersion: 'assistant-advice-v1',
      feedbackType: 'user_rating',
      value: { score: 1 },
    };

    await service.create(dto as any);
    await service.create({ ...dto, value: { score: 0 } } as any);

    expect(repo.save).toHaveBeenCalledTimes(2);
    expect(feedbackQueue.add).toHaveBeenNthCalledWith(
      1,
      'new_feedback',
      saved,
      expect.objectContaining({ jobId: 'feedback-91' }),
    );
    expect(feedbackQueue.add).toHaveBeenNthCalledWith(
      2,
      'new_feedback',
      saved,
      expect.objectContaining({ jobId: 'feedback-91' }),
    );
    expect(conversionQueue.add).toHaveBeenNthCalledWith(
      2,
      'analyze_conversion',
      { feedbackId: 91, userId: 7 },
      { jobId: 'conversion-91' },
    );
  });
});
