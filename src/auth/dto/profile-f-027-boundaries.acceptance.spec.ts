import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync, ValidationError } from 'class-validator';
import { describe, expect, it } from '@jest/globals';
import { CompleteProfileDto } from './complete-profile.dto';

const validProfile = {
  nickname: 'nima',
  birthDate: { day: '10', month: '05', year: '1370' },
  marital: 'single',
  province: 'test',
  city: 'test',
  nationality: 'test',
  employment: 'test',
  education: 'test',
  weight: '70',
  height: '175',
  religion: 'test',
  health: 'test',
  values_partner: ['a'],
  partner_about: 'about',
  hobbies_partner: ['a'],
  aboutme: 'about',
  values_self: ['a'],
  hobbies_self: ['a'],
};

function errorsFor(input: Record<string, any>): ValidationError[] {
  return validateSync(plainToInstance(CompleteProfileDto, input), {
    whitelist: true,
    forbidNonWhitelisted: false,
  });
}

function flatten(errors: ValidationError[]): ValidationError[] {
  return errors.flatMap(error => [error, ...flatten(error.children ?? [])]);
}

function hasConstraint(
  errors: ValidationError[],
  property: string,
  constraint: string,
): boolean {
  return flatten(errors).some(
    error =>
      error.property === property &&
      Object.prototype.hasOwnProperty.call(error.constraints ?? {}, constraint),
  );
}

describe('PROFILE-F-027: CompleteProfileDto boundary acceptance', () => {
  describe('array element types', () => {
    const fields = [
      'values_partner',
      'hobbies_partner',
      'values_self',
      'hobbies_self',
    ];

    const invalidValues = [
      { label: 'number', value: ['valid', 123] },
      { label: 'object', value: ['valid', { item: true }] },
      { label: 'null', value: ['valid', null] },
    ];

    fields.forEach(field => {
      invalidValues.forEach(({ label, value }) => {
        it(`${field} rejects ${label} elements`, () => {
          const errors = errorsFor({ ...validProfile, [field]: value });
          expect(errors.length).toBeGreaterThan(0);
        });
      });
    });
  });

  describe('nested birth date presence and fields', () => {
    it('rejects a missing birthDate object', () => {
      const input = { ...validProfile };
      delete (input as any).birthDate;

      const errors = errorsFor(input);
      expect(errors.length).toBeGreaterThan(0);
    });

    ['day', 'month', 'year'].forEach(field => {
      it(`rejects missing birthDate.${field}`, () => {
        const birthDate = { ...validProfile.birthDate } as any;
        delete birthDate[field];

        const errors = errorsFor({ ...validProfile, birthDate });
        expect(hasConstraint(errors, field, 'isString')).toBe(true);
      });

      it(`rejects empty birthDate.${field}`, () => {
        const birthDate = {
          ...validProfile.birthDate,
          [field]: '',
        };

        const errors = errorsFor({ ...validProfile, birthDate });
        expect(hasConstraint(errors, field, 'isNotEmpty')).toBe(true);
      });

      it(`rejects non-string birthDate.${field}`, () => {
        const birthDate = {
          ...validProfile.birthDate,
          [field]: 10,
        };

        const errors = errorsFor({ ...validProfile, birthDate });
        expect(hasConstraint(errors, field, 'isString')).toBe(true);
      });
    });
  });

  describe('nickname length boundaries', () => {
    it('rejects nickname shorter than 3 characters', () => {
      const errors = errorsFor({ ...validProfile, nickname: 'ab' });
      expect(hasConstraint(errors, 'nickname', 'minLength')).toBe(true);
    });

    it('accepts nickname with exactly 3 characters', () => {
      expect(errorsFor({ ...validProfile, nickname: 'abc' })).toHaveLength(0);
    });

    it('accepts nickname with exactly 7 characters', () => {
      expect(errorsFor({ ...validProfile, nickname: 'abcdefg' })).toHaveLength(0);
    });

    it('rejects nickname longer than 7 characters', () => {
      const errors = errorsFor({ ...validProfile, nickname: 'abcdefgh' });
      expect(hasConstraint(errors, 'nickname', 'maxLength')).toBe(true);
    });
  });

  describe('about text maximum lengths', () => {
    it('accepts aboutme with exactly 10 characters', () => {
      expect(errorsFor({ ...validProfile, aboutme: '1234567890' })).toHaveLength(0);
    });

    it('rejects aboutme longer than 10 characters', () => {
      const errors = errorsFor({ ...validProfile, aboutme: '12345678901' });
      expect(hasConstraint(errors, 'aboutme', 'maxLength')).toBe(true);
    });

    it('accepts partner_about with exactly 10 characters', () => {
      expect(
        errorsFor({ ...validProfile, partner_about: '1234567890' }),
      ).toHaveLength(0);
    });

    it('rejects partner_about longer than 10 characters', () => {
      const errors = errorsFor({
        ...validProfile,
        partner_about: '12345678901',
      });
      expect(hasConstraint(errors, 'partner_about', 'maxLength')).toBe(true);
    });
  });
});
