import {
  IsString,
  ValidateNested,
  IsNotEmpty,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  IsOptional,
  IsDefined,
  IsObject,
  MinLength,
  MaxLength,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';
import { Type } from 'class-transformer';
import dayjs, { Dayjs } from 'dayjs';
import jalaliday from 'jalaliday';

dayjs.extend(jalaliday);

const parseJalaliDate = dayjs as unknown as (
  date: string,
  options: { jalali: true },
) => Dayjs;

const PERSIAN_MONTHS: Record<string, number> = {
  'فروردین': 1,
  'اردیبهشت': 2,
  'خرداد': 3,
  'تیر': 4,
  'مرداد': 5,
  'شهریور': 6,
  'مهر': 7,
  'آبان': 8,
  'آذر': 9,
  'دی': 10,
  'بهمن': 11,
  'اسفند': 12,
};

@ValidatorConstraint({ name: 'isValidJalaliBirthDate', async: false })
class IsValidJalaliBirthDateConstraint
  implements ValidatorConstraintInterface
{
  validate(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;

    const birthDate = value as Record<string, unknown>;
    const { day, month, year } = birthDate;

    if (
      typeof day !== 'string' ||
      typeof month !== 'string' ||
      typeof year !== 'string' ||
      !/^\d{1,2}$/.test(day) ||
      !/^\d{4}$/.test(year)
    ) {
      return false;
    }

    const monthNumber = /^\d{1,2}$/.test(month)
      ? Number(month)
      : PERSIAN_MONTHS[month];

    const dayNumber = Number(day);
    const yearNumber = Number(year);

    if (
      !Number.isInteger(monthNumber) ||
      monthNumber < 1 ||
      monthNumber > 12 ||
      !Number.isInteger(dayNumber) ||
      dayNumber < 1 ||
      dayNumber > 31 ||
      !Number.isInteger(yearNumber) ||
      yearNumber < 1
    ) {
      return false;
    }

    const parsed = parseJalaliDate(
      `${yearNumber}/${monthNumber}/${dayNumber}`,
      { jalali: true },
    ).calendar('jalali');

    if (!parsed.isValid() || parsed.daysInMonth() < dayNumber) {
      return false;
    }

    return (
      parsed.year() === yearNumber &&
      parsed.month() + 1 === monthNumber &&
      parsed.date() === dayNumber
    );
  }

  defaultMessage(_args: ValidationArguments): string {
    return 'تاریخ تولد باید یک تاریخ معتبر شمسی باشد';
  }
}

class BirthDateDto {
  @IsString()
  @IsNotEmpty()
  day: string;

  @IsString()
  @IsNotEmpty()
  month: string;

  @IsString()
  @IsNotEmpty()
  year: string;
}

export class CompleteProfileDto {
  // Step 1
  @IsString()
  @MinLength(3, { message: 'نام کاربری حداقل 3 حرفی باشد' })
  @MaxLength(7, { message: 'نام کاربری حداکثر 7 حرفی باشد' })
  nickname: string;

  @IsDefined({ message: 'تاریخ تولد الزامی است' })
  @IsObject({ message: 'تاریخ تولد باید یک شیء معتبر باشد' })
  @ValidateNested()
  @Type(() => BirthDateDto)
  @Validate(IsValidJalaliBirthDateConstraint)
  birthDate: BirthDateDto;

  @IsString()
  marital: string;

  @IsString()
  province: string;

  @IsString()
  city: string;

  @IsString()
  nationality: string;

  // Step 2
  @IsString()
  employment: string;

  @IsString()
  education: string;

  @IsString()
  weight: string;

  @IsString()
  height: string;

  @IsString()
  religion: string;

  @IsString()
  health: string;

  // Step 3 — درباره همسر ایده‌آل
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1, { message: 'حداقل یک ارزش باید انتخاب شود' })
  @ArrayMaxSize(3, { message: 'حداکثر ۳ ارزش می‌توانید انتخاب کنید' })
  values_partner: string[];

  @IsString()
  @MaxLength(10)
  partner_about: string;

  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1, { message: 'حداقل یک سبک زندگی باید انتخاب شود' })
  @ArrayMaxSize(5, { message: 'حداکثر ۵ سبک زندگی می‌توانید انتخاب کنید' })
  hobbies_partner: string[];

  // Step 4 — درباره من
  @IsString()
  @MaxLength(10)
  aboutme: string;

  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1, { message: 'حداقل یک ارزش باید انتخاب شود' })
  @ArrayMaxSize(3, { message: 'حداکثر ۳ ارزش می‌توانید انتخاب کنید' })
  values_self: string[];

  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1, { message: 'حداقل یک سبک زندگی باید انتخاب شود' })
  @ArrayMaxSize(5, { message: 'حداکثر ۵ سبک زندگی می‌توانید انتخاب کنید' })
  hobbies_self: string[];

  @IsOptional()
  @IsString()
  acquisitionSource?: string;

  @IsOptional()
  @IsString()
  password?: string;
}
