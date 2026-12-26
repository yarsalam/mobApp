import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from '@jest/globals';
import { CompleteProfileDto } from './complete-profile.dto';

const validProfile = {
  nickname: 'Test User',
  birthDate: { day: '10', month: '05', year: '1370' },
  marital: 'single',
  province: 'test-province',
  city: 'test-city',
  nationality: 'Iranian',
  employment: 'test-employment',
  education: 'test-education',
  weight: '70',
  height: '175',
  religion: 'test-religion',
  health: 'test-health',
  values_partner: ['v1'],
  partner_about: 'test-partner-about',
  hobbies_partner: ['h1'],
  aboutme: 'test-about-me',
  values_self: ['v1'],
  hobbies_self: ['h1'],
};

describe('AUTH-015: CompleteProfileDto array maximum limits', () => {
  const cases = [
    {
      field: 'values_partner',
      values: ['v1', 'v2', 'v3', 'v4'],
      expectedMessage: 'حداکثر ۳ ارزش می‌توانید انتخاب کنید',
    },
    {
      field: 'hobbies_partner',
      values: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
      expectedMessage: 'حداکثر ۵ سبک زندگی می‌توانید انتخاب کنید',
    },
    {
      field: 'values_self',
      values: ['v1', 'v2', 'v3', 'v4'],
      expectedMessage: 'حداکثر ۳ ارزش می‌توانید انتخاب کنید',
    },
    {
      field: 'hobbies_self',
      values: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
      expectedMessage: 'حداکثر ۵ سبک زندگی می‌توانید انتخاب کنید',
    },
  ] as const;

  it.each(cases)(
    'rejects overflow in $field only',
    ({ field, values, expectedMessage }) => {
      const payload = {
        ...validProfile,
        [field]: [...values],
      };

      const dto = plainToInstance(CompleteProfileDto, payload);
      const errors = validateSync(dto);
      const fieldError = errors.find((error) => error.property === field);

      expect(fieldError).toBeDefined();
      expect(fieldError?.constraints?.arrayMaxSize).toBe(expectedMessage);
    },
  );
});


describe('CompleteProfileDto Jalali birth-date validation', () => {
  const validateBirthDate = (birthDate: {
    day: string;
    month: string;
    year: string;
  }) => {
    const dto = plainToInstance(CompleteProfileDto, {
      ...validProfile,
      birthDate,
    });
    return validateSync(dto).find((error) => error.property === 'birthDate');
  };

  it('accepts a valid numeric month for backward compatibility', () => {
    expect(
      validateBirthDate({ day: '10', month: '05', year: '1370' }),
    ).toBeUndefined();
  });

  it('accepts a Persian month name from the mobile dropdown', () => {
    expect(
      validateBirthDate({ day: '10', month: 'اردیبهشت', year: '1370' }),
    ).toBeUndefined();
  });

  it('accepts Esfand 30 in a Jalali leap year', () => {
    expect(
      validateBirthDate({ day: '30', month: 'اسفند', year: '1399' }),
    ).toBeUndefined();
  });

  it.each([
    ['Esfand 30 in a non-leap year', { day: '30', month: 'اسفند', year: '1400' }],
    ['day above the month length', { day: '31', month: 'مهر', year: '1402' }],
    ['day 32', { day: '32', month: '05', year: '1370' }],
    ['numeric month 13', { day: '10', month: '13', year: '1370' }],
    ['unknown Persian month', { day: '10', month: 'ماه‌نامعتبر', year: '1370' }],
    ['non-numeric day', { day: 'روز', month: '05', year: '1370' }],
  ])('rejects %s', (_description, birthDate) => {
    expect(validateBirthDate(birthDate)).toBeDefined();
  });
});
