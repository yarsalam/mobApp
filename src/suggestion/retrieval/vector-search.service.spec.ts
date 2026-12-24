import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { VectorSearchService } from './vector-search.service';
import { QDRANT_SEMANTIC_COLLECTION } from '../../feature-store/feature-store.constan';

describe('VectorSearchService recommendation candidate retrieval', () => {
  it('uses semantic embeddings and never queries the legacy merged collection', async () => {
    const vector = Array(384).fill(0.01);
    const qdrant = {
      query: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
        points: [{ id: 22 }],
      }),
    };
    const userRepo = {
      findOne: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
        id: 7,
        nickname: 'User',
        aboutme: 'A sufficiently descriptive profile about reading and learning.',
        hobbies_self: ['reading'],
        values_self: ['family'],
        partner_about: 'مهربان و اهل گفت‌وگو',
        hobbies_partner: ['کتاب‌خوانی', 'سفر'],
        values_partner: ['صداقت', 'خانواده'],
        city: 'Tehran',
        education: 'University',
      }),
      find: jest.fn<(...args: any[]) => Promise<any[]>>().mockResolvedValue([
        { id: 22 },
      ]),
    };
    const boostQueue = {
      getBoostedUsers: jest.fn<(...args: any[]) => Promise<number[]>>()
        .mockResolvedValue([]),
    };
    const semanticEmbedding = {
      embedTextWithMetadata: jest.fn<(...args: any[]) => Promise<any>>()
        .mockResolvedValue({
          embedding: vector,
          modelName: 'minilm-local',
          modelVersion: 'minilm-local-v1',
          dimension: 384,
        }),
    };

    const service = new VectorSearchService(
      userRepo as any,
      {} as any,
      qdrant as any,
      boostQueue as any,
      semanticEmbedding as any,
    );

    const ids = await service.findCandidates(7, 1, 'female');

    expect(ids).toEqual([22]);
    expect(semanticEmbedding.embedTextWithMetadata).toHaveBeenCalledTimes(1);
    const embeddedText =
      semanticEmbedding.embedTextWithMetadata.mock.calls[0][0];
    expect(embeddedText).toContain('مهربان و اهل گفت‌وگو');
    expect(embeddedText).toContain('کتاب‌خوانی، سفر');
    expect(embeddedText).toContain('صداقت، خانواده');
    expect(qdrant.query).toHaveBeenCalledTimes(1);
    expect(qdrant.query).toHaveBeenCalledWith(
      QDRANT_SEMANTIC_COLLECTION,
      expect.objectContaining({
        query: vector,
        limit: 101,
        filter: {
          must: [
            { key: 'gender', match: { value: 'female' } },
            { key: 'model_name', match: { value: 'minilm-local' } },
            { key: 'model_version', match: { value: 'minilm-local-v1' } },
            { key: 'dimension', match: { value: 384 } },
          ],
          must_not: [{ key: 'userId', match: { value: 7 } }],
        },
        with_payload: false,
      }),
    );
  });

  it('uses SQL fallback when semantic retrieval has no source profile', async () => {
    const qdrant = {
      query: jest.fn<(...args: any[]) => Promise<any>>(),
    };
    const userRepo = {
      findOne: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue(null),
      find: jest.fn<(...args: any[]) => Promise<any[]>>().mockResolvedValue([
        { id: 31 },
        { id: 7 },
        { id: 32 },
      ]),
    };
    const boostQueue = {
      getBoostedUsers: jest.fn<(...args: any[]) => Promise<number[]>>()
        .mockResolvedValue([]),
    };
    const semanticEmbedding = {
      embedTextWithMetadata: jest.fn<(...args: any[]) => Promise<any>>(),
    };

    const service = new VectorSearchService(
      userRepo as any,
      {} as any,
      qdrant as any,
      boostQueue as any,
      semanticEmbedding as any,
    );

    const ids = await service.findCandidates(7, 2);

    expect(ids).toEqual([31, 32]);
    expect(userRepo.find).toHaveBeenCalledTimes(1);
    expect(qdrant.query).not.toHaveBeenCalled();
    expect(semanticEmbedding.embedTextWithMetadata).not.toHaveBeenCalled();
  });


  it('fails closed with 503 when embedding service is unavailable', async () => {
    const failure = new Error('embedding unavailable');
    const userRepo = {
      findOne: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
        id: 7,
        aboutme: 'A sufficiently descriptive profile about reading and learning.',
        hobbies_self: ['reading'],
        values_self: ['family'],
      }),
      find: jest.fn(),
    };
    const qdrant = { query: jest.fn() };
    const boostQueue = {
      getBoostedUsers: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue([]),
    };
    const semanticEmbedding = {
      embedTextWithMetadata: jest.fn<(...args: any[]) => Promise<any>>().mockRejectedValue(failure),
    };

    const service = new VectorSearchService(
      userRepo as any,
      {} as any,
      qdrant as any,
      boostQueue as any,
      semanticEmbedding as any,
    );

    await expect(service.findCandidates(7, 2))
      .rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(userRepo.find).not.toHaveBeenCalled();
    expect(qdrant.query).not.toHaveBeenCalled();
  });

  it('fails closed with 503 when Qdrant query is unavailable', async () => {
    const userRepo = {
      findOne: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
        id: 7,
        aboutme: 'A sufficiently descriptive profile about reading and learning.',
        hobbies_self: ['reading'],
        values_self: ['family'],
      }),
      find: jest.fn(),
    };
    const qdrant = {
      query: jest.fn<(...args: any[]) => Promise<any>>().mockRejectedValue(new Error('qdrant unavailable')),
    };
    const boostQueue = {
      getBoostedUsers: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue([]),
    };
    const semanticEmbedding = {
      embedTextWithMetadata: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
        embedding: Array(384).fill(0.01),
        modelName: 'minilm-local',
        modelVersion: 'minilm-local-v1',
        dimension: 384,
      }),
    };

    const service = new VectorSearchService(
      userRepo as any,
      {} as any,
      qdrant as any,
      boostQueue as any,
      semanticEmbedding as any,
    );

    await expect(service.findCandidates(7, 2))
      .rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(userRepo.find).not.toHaveBeenCalled();
  });

  it('propagates SQL fallback errors instead of returning an empty list', async () => {
    const failure = new Error('database unavailable');
    const userRepo = {
      findOne: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue(null),
      find: jest.fn<(...args: any[]) => Promise<any>>().mockRejectedValue(failure),
    };
    const qdrant = { query: jest.fn() };
    const boostQueue = {
      getBoostedUsers: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue([]),
    };
    const semanticEmbedding = {
      embedTextWithMetadata: jest.fn(),
    };

    const service = new VectorSearchService(
      userRepo as any,
      {} as any,
      qdrant as any,
      boostQueue as any,
      semanticEmbedding as any,
    );

    await expect(service.findCandidates(7, 2))
      .rejects.toBe(failure);

    expect(qdrant.query).not.toHaveBeenCalled();
  });

});
