import { describe, expect, it, jest } from '@jest/globals';
import {
  buildSemanticProfileText,
  SemanticEmbeddingService,
} from './semantic-embedding.service';

const validResponse = () => ({
  embedding: Array(384).fill(0.01),
  model_name: 'minilm-local',
  model_version: 'minilm-local-v1',
  dimension: 384,
});

function harness(response: unknown) {
  const aiService = {
    embedText: jest.fn(async (_text: string): Promise<unknown> => response),
  };

  return {
    service: new SemanticEmbeddingService(aiService as any),
    aiService,
  };
}

describe('SemanticEmbeddingService AI-002', () => {
  it('includes partner preferences in semantic profile text', () => {
    const text = buildSemanticProfileText({
      partner_about: 'مهربان و اهل گفت‌وگو',
      hobbies_partner: ['کتاب‌خوانی', 'سفر'],
      values_partner: ['صداقت', 'خانواده'],
    });

    expect(text).toContain('مهربان و اهل گفت‌وگو');
    expect(text).toContain('کتاب‌خوانی، سفر');
    expect(text).toContain('صداقت، خانواده');
    expect(text).toContain('توضیحات درباره شریک مطلوب');
    expect(text).toContain('علایق و سرگرمی‌های مورد انتظار از شریک');
    expect(text).toContain('ارزش‌های مورد انتظار از شریک');
  });

  it('trims input, validates metadata and returns a normalized vector', async () => {
    const h = harness(validResponse());

    const result = await h.service.embedTextWithMetadata('  semantic test  ');

    expect(h.aiService.embedText).toHaveBeenCalledWith('semantic test');
    expect(result.embedding).toHaveLength(384);
    expect(result.modelName).toBe('minilm-local');
    expect(result.modelVersion).toBe('minilm-local-v1');
    expect(result.dimension).toBe(384);

    const norm = Math.sqrt(
      result.embedding.reduce((sum, value) => sum + value * value, 0),
    );
    expect(norm).toBeCloseTo(1, 10);
  });

  it('preserves the legacy vector-only method contract', async () => {
    const h = harness(validResponse());

    const result = await h.service.embedText('legacy caller');

    expect(result).toHaveLength(384);
    expect(result.every(Number.isFinite)).toBe(true);
  });

  it('rejects empty input without calling the AI service', async () => {
    const h = harness(validResponse());

    await expect(h.service.embedText('   ')).rejects.toThrow(
      'Cannot embed empty text',
    );
    expect(h.aiService.embedText).not.toHaveBeenCalled();
  });

  it('rejects vectors with an incorrect dimension count', async () => {
    const h = harness({
      ...validResponse(),
      embedding: Array(383).fill(1),
    });

    await expect(h.service.embedTextWithMetadata('wrong dimensions')).rejects.toThrow(
      'Expected 384-dim embedding, got 383',
    );
  });

  it('rejects non-finite vector values', async () => {
    const vector = Array(384).fill(1);
    vector[10] = Number.NaN;
    const h = harness({ ...validResponse(), embedding: vector });

    await expect(h.service.embedTextWithMetadata('invalid values')).rejects.toThrow(
      'Embedding API returned an invalid vector',
    );
  });

  it('rejects a zero vector', async () => {
    const h = harness({
      ...validResponse(),
      embedding: Array(384).fill(0),
    });

    await expect(h.service.embedTextWithMetadata('zero vector')).rejects.toThrow(
      'Embedding has an invalid norm',
    );
  });

  it('rejects legacy responses without model metadata', async () => {
    const h = harness({
      embedding: Array(384).fill(1),
      model: 'embedded_ai',
      version: 'v3',
    });

    await expect(h.service.embedTextWithMetadata('legacy response')).rejects.toThrow(
      'Embedding API returned invalid model metadata',
    );
  });

  it('rejects a mismatched declared dimension', async () => {
    const h = harness({ ...validResponse(), dimension: 768 });

    await expect(h.service.embedTextWithMetadata('wrong metadata')).rejects.toThrow(
      'Embedding API returned invalid model metadata',
    );
  });
});
