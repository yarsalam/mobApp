import { Injectable } from '@nestjs/common';
import { AiService } from '../ai/ai.service';

import { SEMANTIC_VECTOR_DIMS } from './feature-store.constan';

export { SEMANTIC_VECTOR_DIMS };

export interface SemanticProfileTextInput {
  nickname?: string | null;
  aboutme?: string | null;
  hobbies_self?: string | string[] | null;
  values_self?: string | string[] | null;
  partner_about?: string | null;
  hobbies_partner?: string | string[] | null;
  values_partner?: string | string[] | null;
  city?: string | null;
  education?: string | string[] | null;
}

export function buildSemanticProfileText(
  user: SemanticProfileTextInput,
): string {
  return [
    user.nickname ? `نام نمایشی: ${user.nickname}` : '',
    user.aboutme ? `درباره من: ${user.aboutme}` : '',
    user.hobbies_self
      ? `علایق و سرگرمی‌ها: ${String(user.hobbies_self)}`
      : '',
    user.values_self ? `ارزش‌های شخصی: ${Array.isArray(user.values_self) ? user.values_self.join('، ') : user.values_self}` : '',
    user.partner_about ? `توضیحات درباره شریک مطلوب: ${user.partner_about}` : '',
    user.hobbies_partner
      ? `علایق و سرگرمی‌های مورد انتظار از شریک: ${Array.isArray(user.hobbies_partner) ? user.hobbies_partner.join('، ') : user.hobbies_partner}`
      : '',
    user.values_partner
      ? `ارزش‌های مورد انتظار از شریک: ${Array.isArray(user.values_partner) ? user.values_partner.join('، ') : user.values_partner}`
      : '',
    user.city ? `شهر: ${user.city}` : '',
    user.education ? `تحصیلات: ${Array.isArray(user.education) ? user.education.join('، ') : user.education}` : '',
  ]
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 6000);
}

export interface SemanticEmbeddingResult {
  embedding: number[];
  modelName: string;
  modelVersion: string;
  dimension: number;
}

@Injectable()
export class SemanticEmbeddingService {
  constructor(private readonly aiService: AiService) {}

  async embedText(text: string): Promise<number[]> {
    const result = await this.embedTextWithMetadata(text);
    return result.embedding;
  }

  async embedTextWithMetadata(
    text: string,
  ): Promise<SemanticEmbeddingResult> {
    const normalizedText = text.trim();

    if (!normalizedText) {
      throw new Error('Cannot embed empty text');
    }

    const response: unknown = await this.aiService.embedText(normalizedText);

    if (!response || typeof response !== 'object') {
      throw new Error('Embedding API returned an invalid response');
    }

    const result = response as Record<string, unknown>;
    const vector = result.embedding;
    const modelName = result.model_name;
    const modelVersion = result.model_version;
    const dimension = result.dimension;

    if (
      !Array.isArray(vector) ||
      !vector.every(
        (value): value is number =>
          typeof value === 'number' && Number.isFinite(value),
      )
    ) {
      throw new Error('Embedding API returned an invalid vector');
    }

    if (vector.length !== SEMANTIC_VECTOR_DIMS) {
      throw new Error(
        `Expected ${SEMANTIC_VECTOR_DIMS}-dim embedding, got ${vector.length}`,
      );
    }

    if (
      typeof modelName !== 'string' ||
      !modelName.trim() ||
      typeof modelVersion !== 'string' ||
      !modelVersion.trim() ||
      typeof dimension !== 'number' ||
      !Number.isInteger(dimension) ||
      dimension !== SEMANTIC_VECTOR_DIMS
    ) {
      throw new Error('Embedding API returned invalid model metadata');
    }

    const norm = Math.sqrt(
      vector.reduce((sum, value) => sum + value * value, 0),
    );

    if (!Number.isFinite(norm) || norm === 0) {
      throw new Error('Embedding has an invalid norm');
    }

    return {
      embedding: vector.map((value) => value / norm),
      modelName: modelName.trim(),
      modelVersion: modelVersion.trim(),
      dimension,
    };
  }
}
