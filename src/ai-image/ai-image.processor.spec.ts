import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import axios from 'axios';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { AiImageProcessor } from './ai-image.processor';

jest.mock('axios');

describe('AiImageProcessor', () => {
  let processor: AiImageProcessor;
  let imageRepository: {
    update: jest.Mock<
      (criteria: any, partial: any) => Promise<{ affected: number }>
    >;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    imageRepository = {
      update: jest.fn(
        async (_criteria: any, _partial: any): Promise<{ affected: number }> => ({
          affected: 1,
        }),
      ),
    };
    const aiImageRepository = { update: jest.fn(async () => ({ affected: 1 })) };
    processor = new AiImageProcessor(imageRepository as any, aiImageRepository as any);
    process.env.AI_IMAGE_URL = 'http://ai_image:8100';
    process.env.AI_IMAGE_INTERNAL_API_KEY = 'test-ai-image-key';
  });

  it('persists clean analysis while leaving approval to moderation', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-image-'));
    const imagePath = path.join(directory, 'profile.webp');
    fs.writeFileSync(imagePath, Buffer.from('synthetic image'));
    (axios.post as jest.MockedFunction<typeof axios.post>).mockResolvedValue({
      data: {
        status: 'completed',
        safety: {
          is_nsfw: false,
          confidence: 0,
          threshold: 0.6,
          matched_classes: [],
        },
        quality_score: 88,
        face_count: 1,
        analysis: {},
        analyzed_at: '2026-12-26T10:00:00.000Z',
        identity_verified: false,
        liveness_verified: false,
      },
    } as any);

    try {
      const result = await processor.process({
        data: {
          id: 5,
          userId: 7,
          userImageId: 21,
          path: imagePath,
          filename: 'profile.webp',
        },
      } as any);

      expect(result.status).toBe('completed');
      expect(axios.post).toHaveBeenCalledWith(
        'http://ai_image:8100/image/analyze',
        expect.anything(),
        expect.objectContaining({
          timeout: 30000,
          headers: expect.objectContaining({
            'X-Internal-API-Key': 'test-ai-image-key',
          }),
        }),
      );
      expect(imageRepository.update).toHaveBeenLastCalledWith(
        { id: 21 },
        expect.objectContaining({
          aiAnalysisStatus: 'completed',
          aiSafetyStatus: 'clear',
          aiQualityScore: 88,
          faceCount: 1,
        }),
      );
      expect(imageRepository.update).toHaveBeenLastCalledWith(
        { id: 21 },
        expect.not.objectContaining({ approved: true }),
      );
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('flags unsafe images and never approves or selects them as main', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-image-'));
    const imagePath = path.join(directory, 'unsafe.webp');
    fs.writeFileSync(imagePath, Buffer.from('synthetic image'));
    (axios.post as jest.MockedFunction<typeof axios.post>).mockResolvedValue({
      data: {
        status: 'flagged',
        safety: {
          is_nsfw: true,
          confidence: 0.98,
          threshold: 0.6,
          matched_classes: ['FEMALE_BREAST_EXPOSED'],
        },
        quality_score: null,
        face_count: null,
        analysis: null,
        analyzed_at: '2026-12-26T10:00:00.000Z',
        identity_verified: false,
        liveness_verified: false,
      },
    } as any);

    try {
      await processor.process({
        data: {
          id: 6,
          userId: 7,
          userImageId: 22,
          path: imagePath,
          filename: 'unsafe.webp',
        },
      } as any);

      expect(imageRepository.update).toHaveBeenLastCalledWith(
        { id: 22 },
        expect.objectContaining({
          aiAnalysisStatus: 'completed',
          aiSafetyStatus: 'flagged',
          approved: false,
          moderationStatus: 'flagged',
          isMain: false,
        }),
      );
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('fails closed when the internal API key is missing', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-image-'));
    const imagePath = path.join(directory, 'profile.webp');
    fs.writeFileSync(imagePath, Buffer.from('synthetic image'));
    delete process.env.AI_IMAGE_INTERNAL_API_KEY;

    try {
      await expect(
        processor.process({
          data: {
            id: 8,
            userId: 7,
            userImageId: 24,
            path: imagePath,
            filename: 'profile.webp',
          },
        } as any),
      ).rejects.toThrow('AI image internal API key is not configured');

      expect(axios.post).not.toHaveBeenCalled();
      expect(imageRepository.update).toHaveBeenLastCalledWith(
        { id: 24 },
        expect.objectContaining({
          aiAnalysisStatus: 'failed',
          aiSafetyStatus: 'unavailable',
          approved: false,
          isMain: false,
        }),
      );
    } finally {
      process.env.AI_IMAGE_INTERNAL_API_KEY = 'test-ai-image-key';
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('persists failed status when the initial processing-state update fails', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-image-'));
    const imagePath = path.join(directory, 'profile.webp');
    fs.writeFileSync(imagePath, Buffer.from('synthetic image'));
    imageRepository.update
      .mockRejectedValueOnce(new Error('processing state write failed'))
      .mockResolvedValueOnce({ affected: 1 });

    try {
      await expect(
        processor.process({
          data: {
            id: 9,
            userId: 7,
            userImageId: 25,
            path: imagePath,
            filename: 'profile.webp',
          },
        } as any),
      ).rejects.toThrow('processing state write failed');

      expect(imageRepository.update).toHaveBeenLastCalledWith(
        { id: 25 },
        expect.objectContaining({
          aiAnalysisStatus: 'failed',
          aiSafetyStatus: 'unavailable',
          approved: false,
          isMain: false,
        }),
      );
      expect(axios.post).not.toHaveBeenCalled();
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('fails closed and marks analysis unavailable when Python fails', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-image-'));
    const imagePath = path.join(directory, 'profile.webp');
    fs.writeFileSync(imagePath, Buffer.from('synthetic image'));
    (axios.post as jest.MockedFunction<typeof axios.post>).mockRejectedValue(
      new Error('python unavailable'),
    );

    try {
      await expect(
        processor.process({
          data: {
            id: 7,
            userId: 7,
            userImageId: 23,
            path: imagePath,
            filename: 'profile.webp',
          },
        } as any),
      ).rejects.toThrow('python unavailable');

      expect(imageRepository.update).toHaveBeenLastCalledWith(
        { id: 23 },
        expect.objectContaining({
          aiAnalysisStatus: 'failed',
          aiSafetyStatus: 'unavailable',
          approved: false,
          isMain: false,
        }),
      );
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
