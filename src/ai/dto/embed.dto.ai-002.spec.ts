import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { EmbedDto } from './embed.dto';

describe('AI-002 EmbedDto — global ValidationPipe contract', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
  });

  const metadata = {
    type: 'body' as const,
    metatype: EmbedDto,
    data: '',
  };

  it('trims surrounding whitespace and returns a transformed DTO', async () => {
    const result = await pipe.transform(
      { text: '  hello embedding  ' },
      metadata,
    );

    expect(result).toBeInstanceOf(EmbedDto);
    expect(result.text).toBe('hello embedding');
  });

  it('rejects an empty or whitespace-only text', async () => {
    await expect(
      pipe.transform({ text: '   ' }, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects non-string text values', async () => {
    for (const text of [null, 123, true, {}, ['hello']]) {
      await expect(
        pipe.transform({ text }, metadata),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('accepts text at the 10000-character boundary', async () => {
    const result = await pipe.transform(
      { text: 'a'.repeat(10000) },
      metadata,
    );

    expect(result.text).toHaveLength(10000);
  });

  it('rejects text exceeding 10000 characters', async () => {
    await expect(
      pipe.transform({ text: 'a'.repeat(10001) }, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects unknown body properties', async () => {
    await expect(
      pipe.transform(
        { text: 'hello', unexpected: true },
        metadata,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
