import { describe, expect, it } from '@jest/globals';
import { validate } from 'class-validator';
import { PersonalityMatchingConsentDto } from './personality-matching-consent.dto';

describe('PersonalityMatchingConsentDto', () => {
  const validateDto = (value: Record<string, unknown>) =>
    validate(Object.assign(new PersonalityMatchingConsentDto(), value));

  it.each([
    'validated_questionnaire',
    'self_authored_profile_and_messages',
  ])('accepts supported source "%s"', async (source) => {
    const errors = await validateDto({ enabled: true, source });

    expect(errors).toHaveLength(0);
  });

  it('rejects unsupported source values', async () => {
    const errors = await validateDto({
      enabled: true,
      source: 'client_supplied_validation',
    });

    expect(errors.some((error) => error.property === 'source')).toBe(true);
  });

  it('rejects non-string source values', async () => {
    const errors = await validateDto({ enabled: true, source: 42 });

    expect(errors.some((error) => error.property === 'source')).toBe(true);
  });

  it('allows disabling Matching consent without a source', async () => {
    const errors = await validateDto({ enabled: false });

    expect(errors).toHaveLength(0);
  });
});
