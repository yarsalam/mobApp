import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import 'reflect-metadata';
import {
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';

describe('AiController access control', () => {
  const aiService = {
    recommend: jest.fn(),
    embedText: jest.fn(),
  };

  let controller: AiController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new AiController(aiService as unknown as AiService);
  });

  it('protects recommend and embed with JwtAuthGuard', () => {
    const recommendGuards = Reflect.getMetadata(
      GUARDS_METADATA,
      AiController.prototype.recommend,
    );
    const embedGuards = Reflect.getMetadata(
      GUARDS_METADATA,
      AiController.prototype.embed,
    );

    expect(recommendGuards).toContain(JwtAuthGuard);
    expect(embedGuards).toContain(JwtAuthGuard);
  });

  it('uses the authenticated JWT subject instead of a body userId', async () => {
    await controller.recommend(
      { user: { sub: 42 } },
      { candidateIds: [10, 11], userId: 999 } as any,
    );

    expect(aiService.recommend).toHaveBeenCalledWith(42, [10, 11]);
    expect(aiService.recommend).not.toHaveBeenCalledWith(
      999,
      expect.anything(),
    );
  });

  it('rejects registration-purpose tokens', async () => {
    await expect(
      controller.recommend(
        { user: { sub: 42, purpose: 'registration' } },
        { candidateIds: [10] },
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(aiService.recommend).not.toHaveBeenCalled();
  });

  it('rejects an invalid authenticated subject', async () => {
    await expect(
      controller.recommend(
        { user: { sub: 0 } },
        { candidateIds: [10] },
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(aiService.recommend).not.toHaveBeenCalled();
  });

  it('rejects invalid candidate IDs with BadRequestException', async () => {
    await expect(
      controller.recommend(
        { user: { sub: 42 } },
        { candidateIds: [10, -1] },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(aiService.recommend).not.toHaveBeenCalled();
  });

  it('rejects a non-array candidateIds value', async () => {
    await expect(
      controller.recommend(
        { user: { sub: 42 } },
        { candidateIds: '10' } as any,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(aiService.recommend).not.toHaveBeenCalled();
  });
});
