import { IsNotEmpty, IsObject } from 'class-validator';

export class SubmitBfi29QuestionnaireDto {
  @IsObject()
  @IsNotEmpty()
  answers: Record<string, number>;
}
