import { describe, expect, it, jest } from '@jest/globals';
import { FeatureStoreService } from './feature-store.service';
import {
  QDRANT_SEMANTIC_COLLECTION,
  SEMANTIC_VECTOR_DIMS,
} from './feature-store.constan';

function harness(options?: {
  exists?: boolean;
  size?: number;
  distance?: string;
}) {
  const qdrant = {
    collectionExists: jest.fn(async () => ({
      exists: options?.exists ?? true,
    })),
    getCollection: jest.fn(async () => ({
      config: {
        params: {
          vectors: {
            size: options?.size ?? 384,
            distance: options?.distance ?? 'Cosine',
          },
        },
      },
    })),
    createCollection: jest.fn(async () => true),
    upsert: jest.fn(async () => ({ status: 'completed' })),
  };

  const semanticEmbedding = {
    embedTextWithMetadata: jest.fn(async () => ({
      embedding: Array(384).fill(0.01),
      modelName: 'minilm-local',
      modelVersion: 'minilm-local-v1',
      dimension: 384,
    })),
  };

  const service = new FeatureStoreService(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    qdrant as any,
    semanticEmbedding as any,
  );

  return { service, qdrant, semanticEmbedding };
}

describe('FeatureStoreService AI-002 Qdrant contract', () => {
  it('creates a missing semantic collection with 384D Cosine vectors', async () => {
    const h = harness({ exists: false });

    await (h.service as any).ensureSemanticCollection();

    expect(h.qdrant.createCollection).toHaveBeenCalledWith(
      QDRANT_SEMANTIC_COLLECTION,
      {
        vectors: {
          size: SEMANTIC_VECTOR_DIMS,
          distance: 'Cosine',
        },
      },
    );
    expect(h.qdrant.getCollection).not.toHaveBeenCalled();
  });

  it('accepts an existing compatible collection without recreating it', async () => {
    const h = harness({
      exists: true,
      size: 384,
      distance: 'Cosine',
    });

    await (h.service as any).ensureSemanticCollection();

    expect(h.qdrant.createCollection).not.toHaveBeenCalled();
  });

  it('does not delete or recreate a collection with incompatible dimensions', async () => {
    const h = harness({
      exists: true,
      size: 768,
      distance: 'Cosine',
    });
    const errorSpy = jest.spyOn((h.service as any).logger, 'error');

    await (h.service as any).ensureSemanticCollection();

    expect(errorSpy).toHaveBeenCalled();
    expect(h.qdrant.createCollection).not.toHaveBeenCalled();
    expect((h.qdrant as any).deleteCollection).toBeUndefined();
  });

  it('rejects an existing collection with a non-Cosine distance', async () => {
    const h = harness({
      exists: true,
      size: 384,
      distance: 'Dot',
    });
    const errorSpy = jest.spyOn((h.service as any).logger, 'error');

    await (h.service as any).ensureSemanticCollection();

    expect(errorSpy).toHaveBeenCalled();
    expect(h.qdrant.createCollection).not.toHaveBeenCalled();
    expect((h.qdrant as any).deleteCollection).toBeUndefined();
  });

  it('upserts the vector with exact model and dimension metadata', async () => {
    const h = harness();

    await (h.service as any).upsertSemanticVector(123456, {
      gender: 'male',
      city: 'Tehran',
      nickname: 'Synthetic QA',
      aboutme: 'Synthetic profile for embedding contract test',
      hobbies_self: 'Reading',
      values_self: 'Family',
      education: 'University',
    });

    expect(h.semanticEmbedding.embedTextWithMetadata).toHaveBeenCalled();

    expect(h.qdrant.upsert).toHaveBeenCalledWith(
      QDRANT_SEMANTIC_COLLECTION,
      expect.objectContaining({
        wait: true,
        points: [
          expect.objectContaining({
            id: 123456,
            vector: expect.any(Array),
            payload: expect.objectContaining({
              userId: 123456,
              model_name: 'minilm-local',
              model_version: 'minilm-local-v1',
              dimension: 384,
            }),
          }),
        ],
      }),
    );
  });
});
