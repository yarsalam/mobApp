import axios from 'axios';
import { AiFeedbackProcessor } from './ai-feedback.processor';

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

describe('AiFeedbackProcessor', () => {
  const processor = new AiFeedbackProcessor();

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AI_FEEDBACK_URL = 'http://ai_feedback:8004';
    (axios.post as jest.Mock).mockResolvedValue({ status: 200, data: { status: 'ok' } });
  });

  it('sends one feedback as the top-level Python contract with provenance', async () => {
    const feedback = {
      id: 17,
      userId: 8,
      feature: 'assistant',
      feedbackType: 'user_rating',
      value: { score: 1 },
      outputId: 'advice-output-17',
      modelVersion: 'assistant-advice-v1',
      createdAt: new Date('2026-12-28T10:00:00.000Z'),
    };

    await processor.process({ name: 'new_feedback', data: feedback } as any);

    expect(axios.post).toHaveBeenCalledWith(
      'http://ai_feedback:8004/feedback/train_incremental',
      expect.objectContaining({
        feedbackId: '17',
        userId: 8,
        feature: 'assistant',
        outputId: 'advice-output-17',
        modelVersion: 'assistant-advice-v1',
      }),
      { timeout: 10000 },
    );
  });

  it('routes train_conversion jobs to the batch endpoint with the feedback array', async () => {
    const feedbacks = [
      {
        feedbackId: '17',
        userId: 8,
        feature: 'assistant',
        value: { score: 1 },
        outputId: 'advice-output-17',
        modelVersion: 'assistant-advice-v1',
      },
    ];

    await processor.process({
      name: 'train_conversion',
      data: { feedbacks, timestamp: new Date().toISOString() },
    } as any);

    expect(axios.post).toHaveBeenCalledWith(
      'http://ai_feedback:8004/feedback/train_batch',
      feedbacks,
      { timeout: 30000 },
    );
  });

  it('fails unsupported queue job names instead of misrouting them as feedback', async () => {
    await expect(
      processor.process({ name: 'unknown_job', data: {} } as any),
    ).rejects.toThrow('Unsupported AI feedback job');
    expect(axios.post).not.toHaveBeenCalled();
  });
});
