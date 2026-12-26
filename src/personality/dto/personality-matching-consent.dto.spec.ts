import {describe, expect, it} from '@jest/globals';
import {validate} from 'class-validator';
import {PersonalityMatchingConsentDto} from './personality-matching-consent.dto';

describe('PersonalityMatchingConsentDto', () => {
  const validateDto = (value: Record<string, unknown>) =>
    validate(Object.assign(new PersonalityMatchingConsentDto(), value));

  it.each([
    'validated_questionnaire',
    'self_authored_profile_and_messages',
  ])('accepts independent source "%s"', async source => {
    expect(await validateDto({enabled: true, source})).toHaveLength(0);
  });

  it('rejects Combined as a selectable consent source', async () => {
    const errors = await validateDto({
      enabled: true,
      source: 'combined_validated_sources',
    });
    expect(errors.length).toBeGreaterThan(0);
  });

  it('requires source even for revocation', async () => {
    const errors = await validateDto({enabled: false});
    expect(errors.some(error => error.property === 'source')).toBe(true);
  });
});
